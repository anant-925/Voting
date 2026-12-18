package storage

import (
	"context"
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

// QueryCache provides multi-layer caching (L1 memory, L2 Redis, L3 materialized views)
type QueryCache struct {
	l1Cache    *sync.Map              // In-process cache
	l2Cache    RedisCache     // Redis distributed cache
	cacheHits  int64
	cacheMisses int64
	maxL1Entries int
}

// CacheEntry contains cached data with TTL
type CacheEntry struct {
	Value     interface{}
	Timestamp time.Time
	TTL       time.Duration
}

// NewQueryCache creates a multi-layer cache instance
func NewQueryCache(redisCache RedisCache, maxL1Entries int) *QueryCache {
	if maxL1Entries == 0 {
		maxL1Entries = 10000
	}

	return &QueryCache{
		l1Cache:       &sync.Map{},
		l2Cache:       redisCache,
		maxL1Entries:  maxL1Entries,
	}
}

// Get retrieves a value from cache (L1 → L2 → miss)
func (qc *QueryCache) Get(ctx context.Context, key string) (interface{}, error) {
	// L1: Check in-process memory cache
	if val, ok := qc.l1Cache.Load(key); ok {
		entry := val.(CacheEntry)
		if time.Since(entry.Timestamp) < entry.TTL {
			atomic.AddInt64(&qc.cacheHits, 1)
			return entry.Value, nil
		}
		// Entry expired, remove from L1
		qc.l1Cache.Delete(key)
	}

	// L2: Check Redis cache
	if qc.l2Cache != nil {
		val, err := qc.l2Cache.Get(ctx, key)
		if err == nil && val != "" {
			// Populate L1 from L2
			qc.l1Cache.Store(key, CacheEntry{
				Value:     val,
				Timestamp: time.Now(),
				TTL:       24 * time.Hour, // Assume reasonable TTL for L1
			})
			atomic.AddInt64(&qc.cacheHits, 1)
			return val, nil
		}
	}

	// Cache miss
	atomic.AddInt64(&qc.cacheMisses, 1)
	return nil, fmt.Errorf("cache miss: %s", key)
}

// Set stores a value in cache (L1 + L2)
func (qc *QueryCache) Set(ctx context.Context, key string, value interface{}, ttl time.Duration) error {
	// L1: Store in memory
	qc.l1Cache.Store(key, CacheEntry{
		Value:     value,
		Timestamp: time.Now(),
		TTL:       ttl,
	})

	// L2: Asynchronously store in Redis (non-blocking)
	if qc.l2Cache != nil {
		go func() {
			// Convert to string for Redis storage
			if strVal, ok := value.(string); ok {
				_ = qc.l2Cache.Set(ctx, key, strVal, ttl)
			}
		}()
	}

	return nil
}

// Invalidate removes entries matching a pattern
func (qc *QueryCache) Invalidate(ctx context.Context, pattern string) error {
	// L1: Remove by pattern (iterate and delete)
	qc.l1Cache.Range(func(key, value interface{}) bool {
		if matchPattern(key.(string), pattern) {
			qc.l1Cache.Delete(key)
		}
		return true
	})

	// L2: Invalidate in Redis (if pattern matching supported)
	if qc.l2Cache != nil {
		_ = qc.l2Cache.Delete(ctx, pattern)
	}

	return nil
}

// CacheStats provides cache performance metrics
type CacheStats struct {
	L1HitRate       float64
	L1Size          int
	L2HitRate       float64
	CacheHits       int64
	CacheMisses     int64
	EvictionCount   int64
}

// GetCacheStats returns current cache statistics
func (qc *QueryCache) GetCacheStats() CacheStats {
	hits := atomic.LoadInt64(&qc.cacheHits)
	misses := atomic.LoadInt64(&qc.cacheMisses)

	l1Size := 0
	qc.l1Cache.Range(func(key, value interface{}) bool {
		l1Size++
		return true
	})

	hitRate := 0.0
	if hits+misses > 0 {
		hitRate = float64(hits) / float64(hits+misses)
	}

	return CacheStats{
		L1HitRate:   hitRate,
		L1Size:      l1Size,
		CacheHits:   hits,
		CacheMisses: misses,
	}
}

// WarmCache pre-loads frequently-accessed data into cache during startup
func WarmCache(ctx context.Context, pool *ConnectionPool, cache *QueryCache) error {
	ctx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	conn, err := pool.Acquire(ctx)
	if err != nil {
		return fmt.Errorf("failed to acquire connection for cache warming: %w", err)
	}
	defer pool.Release(conn)

	// 1. Load active voters into cache
	query := `SELECT voter_id, epic_number, aadhaar_vid_token, status FROM voter_roll WHERE status = 'ACTIVE' LIMIT 100000`
	rows, err := conn.QueryContext(ctx, query)
	if err != nil {
		return fmt.Errorf("failed to load voters: %w", err)
	}
	defer rows.Close()

	voterCount := 0
	for rows.Next() && voterCount < 100000 {
		var voterID, epicNumber, aadhaarVID, status string
		if err := rows.Scan(&voterID, &epicNumber, &aadhaarVID, &status); err != nil {
			continue
		}

		// Cache with voter ID as key
		cacheKey := fmt.Sprintf("voter:id:%s", voterID)
		cache.Set(ctx, cacheKey, fmt.Sprintf("%s:%s:%s", epicNumber, aadhaarVID, status), 24*time.Hour)

		// Also cache by EPIC number for quick lookups
		epicKey := fmt.Sprintf("voter:epic:%s", epicNumber)
		cache.Set(ctx, epicKey, voterID, 24*time.Hour)

		voterCount++
	}

	// 2. Load recent nullification entries
	query = `SELECT signature_hash, action FROM nullification_ledger WHERE timestamp_utc > NOW() - INTERVAL '24 hours' LIMIT 50000`
	rows, err = conn.QueryContext(ctx, query)
	if err != nil {
		return fmt.Errorf("failed to load nullification entries: %w", err)
	}
	defer rows.Close()

	nullCount := 0
	for rows.Next() && nullCount < 50000 {
		var sigHash, action string
		if err := rows.Scan(&sigHash, &action); err != nil {
			continue
		}

		cacheKey := fmt.Sprintf("nullification:%s", sigHash)
		cache.Set(ctx, cacheKey, action, 7*24*time.Hour)
		nullCount++
	}

	return nil
}

// MaterializedViewCache handles pre-computed aggregate views
type MaterializedViewCache struct {
	viewRefreshSchedules map[string]time.Duration
	lastRefreshTime      map[string]time.Time
	viewData             map[string]interface{}
	mu                   sync.RWMutex
	pool                 *ConnectionPool
	stopRefresh          chan struct{}
}

// NewMaterializedViewCache creates a materialized view cache
func NewMaterializedViewCache(pool *ConnectionPool) *MaterializedViewCache {
	return &MaterializedViewCache{
		viewRefreshSchedules: make(map[string]time.Duration),
		lastRefreshTime:      make(map[string]time.Time),
		viewData:             make(map[string]interface{}),
		pool:                 pool,
		stopRefresh:          make(chan struct{}),
	}
}

// RefreshView manually refreshes a materialized view
func (mvc *MaterializedViewCache) RefreshView(ctx context.Context, viewName string) error {
	conn, err := mvc.pool.Acquire(ctx)
	if err != nil {
		return fmt.Errorf("failed to acquire connection: %w", err)
	}
	defer mvc.pool.Release(conn)

	// Execute materialized view refresh
	refreshSQL := fmt.Sprintf("REFRESH MATERIALIZED VIEW CONCURRENTLY %s;", viewName)
	_, err = conn.ExecContext(ctx, refreshSQL)
	if err != nil {
		return fmt.Errorf("failed to refresh view '%s': %w", viewName, err)
	}

	mvc.mu.Lock()
	mvc.lastRefreshTime[viewName] = time.Now()
	mvc.mu.Unlock()

	return nil
}

// ScheduleRefresh starts automatic refresh of a view at intervals
func (mvc *MaterializedViewCache) ScheduleRefresh(viewName string, interval time.Duration) {
	mvc.mu.Lock()
	mvc.viewRefreshSchedules[viewName] = interval
	mvc.mu.Unlock()

	// Start refresh goroutine for this view
	go mvc.refreshScheduler(viewName, interval)
}

// refreshScheduler periodically refreshes a view
func (mvc *MaterializedViewCache) refreshScheduler(viewName string, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			_ = mvc.RefreshView(ctx, viewName)
			cancel()
		case <-mvc.stopRefresh:
			return
		}
	}
}

// Stop stops all scheduled refreshes
func (mvc *MaterializedViewCache) Stop() {
	close(mvc.stopRefresh)
}

// Helper function
func matchPattern(key string, pattern string) bool {
	// Simple pattern matching (prefix match)
	// In production, use more sophisticated pattern matching
	if pattern == "*" {
		return true
	}
	if pattern == key {
		return true
	}
	// Handle wildcards: "voter:*" matches "voter:123", "voter:abc", etc.
	if len(pattern) > 0 && pattern[len(pattern)-1] == '*' {
		prefix := pattern[:len(pattern)-1]
		return len(key) >= len(prefix) && key[:len(prefix)] == prefix
	}
	return false
}
