# Phase 3 Implementation Guide: Data Persistence Enhancement & Frontend UI Layer

## Overview

Phase 3 has **TWO PARALLEL TRACKS** that can be developed simultaneously with Phase 2:

**Track A: Data Persistence Enhancement (Backend Infrastructure)**
- Advanced database optimization, connection pooling, migration tooling, query optimization
- Duration: 3-4 weeks, effort: 40-50 hours
- Can proceed once Phase 2 database schemas are finalized

**Track B: Frontend/Kiosk UI Implementation (Client Application)**
- Design and build voting kiosk interface (desktop) and remote voting app (web/mobile)
- Duration: 3-4 weeks, effort: 50-65 hours
- Can proceed in parallel once Phase 2 HTTP API contracts are defined

This guide provides complete specifications for both tracks with clear integration points to Phase 2, enabling true parallel development.

---

## CRITICAL INTEGRATION POINTS WITH PHASE 2

### Prerequisite: Phase 2 API Contracts (Must Be Finalized First)

Before starting Phase 3, Phase 2 must deliver these contract definitions:

```
POST /api/v1/auth/verify
Request JSON:
  {
    "aadhaar_vid": "string (tokenized)",
    "photo_hash": "string (SHA256)",
    "biometric_hash": "string (SHA256)",
    "liveness_score": float64 (0.0-1.0),
    "blinded_identity_token": "string (base64)",
    "kiosk_id": "string (UUID)",
    "timestamp": "RFC3339 ISO timestamp"
  }

Response (200 OK):
  {
    "status": "VERIFIED" | "FLAGGED" | "REJECTED",
    "blind_signature_blinded": "string (base64, only if VERIFIED)",
    "nonce": "string (base64 UUID)",
    "message": "optional explanation for non-VERIFIED"
  }

Response (400/401/403):
  {
    "error": "string error message"
  }

---

POST /api/v1/votes/submit
Request JSON:
  {
    "vote_encrypted": "string (base64 AES-256-GCM ciphertext)",
    "nonce": "string (base64 12-byte IV)",
    "blind_signature": "string (base64)",
    "kiosk_id": "string (UUID)",
    "timestamp_cast": "RFC3339 ISO timestamp",
    "receipt_pin": "string (optional 4-6 digit PIN)"
  }

Response (201 Created):
  {
    "status": "RECORDED",
    "vote_id": "string (UUID)",
    "receipt_id": "string (SHA256 hash)",
    "block_hash": "string (optional Hyperledger block hash)"
  }

Response (400/500):
  {
    "error": "string error message"
  }

---

GET /api/v1/public/verify-receipt?receipt_id=XXX&receipt_pin=XXX
Response (200 OK):
  {
    "found": true | false,
    "counted": true | false (only if found=true)
  }
```

**Phase 2 Deliverable Dependency:** These exact API contracts must be finalized before Phase 3 Frontend begins implementation.

---

## PART A: DATA PERSISTENCE ENHANCEMENT (Backend Infrastructure)

---

## Track A: Architecture Overview

```
┌─────────────────────────────────────────────┐
│         Phase 2 Services (Main API)         │
│  Auth | Vote | Nullification                │
└────────────────┬────────────────────────────┘
                 │
┌────────────────▼────────────────────────────┐
│      Phase 3: Persistence Layer             │
│  (Connection Pooling, Query Optimization,   │
│   Migration Tools, Advanced Caching)        │
└────────────────┬────────────────────────────┘
                 │
        ┌────────┴────────┐
        │                 │
   ┌────▼─────┐      ┌────▼──────┐
   │PostgreSQL│      │Redis      │
   │ (Avanced)│      │(Cluster)  │
   └──────────┘      └───────────┘
```

### Component Breakdown (Track A)

```
Phase 3 Track A Files:
backend/
├── persistence/
│   ├── connection_pool.go          # Connection pooling manager
│   ├── query_optimizer.go          # Query optimization + execution plans
│   ├── query_cache.go              # Multi-layer caching strategy
│   ├── batch_operations.go         # Batch insert/update operations
│   └── persistence_test.go         # Performance tests
│
├── migrations/
│   ├── migration_manager.go        # Migration executor + versioning
│   ├── migration_executor.go       # SQL execution + rollback
│   └── migrations/
│       ├── 004_optimize_voter_indexes.sql
│       ├── 005_optimize_votes_indexes.sql
│       ├── 006_create_materialized_views.sql
│       └── 007_create_performance_views.sql
│
├── storage/ (enhancements to Phase 2)
│   ├── postgres_pooled.go          # Replaces postgres.go with pooling
│   ├── redis_cluster.go            # Replaces redis.go with cluster support
│   └── cache_warming.go            # Preload hot data into cache
│
└── monitoring/
    ├── metrics.go                   # Database metrics collection
    ├── health_check.go              # Readiness/liveness probes
    └── query_logger.go              # Query performance logging
```

---

## 1. CONNECTION POOLING (persistence/connection_pool.go)

### Purpose
Reuse database connections instead of reopening per request, reducing latency by 50-80% and supporting higher concurrency.

### Key Components

```
Type: ConnectionPool struct
  Fields:
    - config ConnectionPoolConfig
    - connections chan *sql.Conn
    - activeConnections int32
    - maxConnections int
    - minConnections int
    - pooledVoterRollQueries map[string]*sql.Stmt (prepared statements)
    - pooledVotesQueries map[string]*sql.Stmt

Type: ConnectionPoolConfig struct
  Fields:
    - MaxConnections int (default: 50, scales with load)
    - MinConnections int (default: 10, keep warm)
    - MaxIdleTime time.Duration (default: 30 seconds)
    - ConnectionTimeout time.Duration (default: 5 seconds)
    - QueryTimeout time.Duration (default: 30 seconds)
    - AcquireRetry int (default: 3)

Interface: PooledConnection
  Methods:
    - Acquire(ctx context.Context) (*sql.Conn, error)
    - Release(conn *sql.Conn) error
    - Close() error
    - GetStats() PoolStats
```

### Implementation Details

```
Constructor: NewConnectionPool(dsn string, config ConnectionPoolConfig) (*ConnectionPool, error)
  Steps:
    1. Connect to PostgreSQL with initial connection
    2. Pre-create minConnections connections (warm pool)
    3. Prepare common statements (GetVoterByEPIC, InsertVote, etc.)
    4. Start background goroutine for connection health checks
    5. Return initialized pool

Method: Acquire(ctx context.Context) (*sql.Conn, error)
  Logic:
    1. Try non-blocking receive from connection channel
       if conn := <-pool.connections; conn != nil {
         return conn, nil
       }
    
    2. If channel empty, check activeConnections < maxConnections
       if atomic.LoadInt32(&pool.activeConnections) < int32(pool.maxConnections) {
         newConn := createNewConnection()
         atomic.AddInt32(&pool.activeConnections, 1)
         return newConn, nil
       }
    
    3. If at capacity, wait with timeout
       select {
         case conn := <-pool.connections:
           return conn, nil
         case <-ctx.Done():
           return nil, ctx.Err()
         case <-time.After(pool.config.ConnectionTimeout):
           return nil, fmt.Errorf("connection pool timeout")
       }

Method: Release(conn *sql.Conn) error
  Logic:
    1. Verify connection is still healthy (ping test)
    2. Reset connection state (clear session variables)
    3. Return to channel
       select {
         case pool.connections <- conn:
           return nil
         default:
           conn.Close()
           atomic.AddInt32(&pool.activeConnections, -1)
           return nil
       }

Method: PrepareStatements() error
  Purpose: Pre-compile frequently-used SQL queries during pool init
  
  Statements to prepare:
    - "SELECT * FROM voter_roll WHERE epic_number = $1"
    - "SELECT * FROM voter_roll WHERE aadhaar_vid_token = $1"
    - "INSERT INTO votes (...) VALUES (...)"
    - "SELECT * FROM nullification_ledger WHERE signature_hash = $1"
    - "INSERT INTO nullification_ledger (...) VALUES (...)"
    - "SELECT COUNT(*) FROM votes WHERE kiosk_id = $1 AND timestamp_cast > $2"
  
  Benefits:
    ✓ Faster execution (prepared plan cached by PostgreSQL)
    ✓ Parameterized (automatic SQL injection protection)
    ✓ Reusable across requests

Background Task: HealthCheck() (runs every 30 seconds)
  Logic:
    1. Iterate over idle connections in pool
    2. Send PING to each
    3. If PING fails, close connection + create replacement
    4. Update metrics: poolHealth, connectionReuse, connectionErrors

Monitoring: GetStats() PoolStats
  Returns:
    - ActiveConnections int (currently in use)
    - IdleConnections int (waiting in pool)
    - TotalAcquired int64 (lifetime acquisitions)
    - TotalReleased int64 (lifetime releases)
    - PoolSize int (configured size)
    - AverageAcquireTime time.Duration
    - P99AcquireTime time.Duration
```

### Integration with Phase 2

```
Before (Phase 2 storage/postgres.go):
  Each request:
    →  sql.Open() creates new connection [5-10ms]
    →  Execute query [depends on query]
    →  Close connection [1-2ms]
    Total per request: +6-12ms overhead

After (Phase 3 connection_pool.go):
  Pool init:
    →  Pre-create 10 connections [50-100ms total, once]
    →  Pre-compile statements [10-20ms total, once]
  
  Each request:
    →  Acquire from pool [<1ms if available, <100ms if wait needed]
    →  Execute using prepared statement [query time only]
    →  Release back to pool [<1ms]
    Total per request: effectively eliminates +6-12ms overhead

Latency Impact:
  - GetVoterByEPIC: 15-20ms → 8-12ms (40% faster)
  - InsertVote: 10-15ms → 5-10ms (50% faster)
  - QueryNullification: 5-10ms → 2-5ms (60% faster)
```

### Configuration via Environment

```
DATABASE_CONNECTION_POOL_MAX=100
DATABASE_CONNECTION_POOL_MIN=10
DATABASE_CONNECTION_IDLE_TIMEOUT=30s
DATABASE_CONNECTION_TIMEOUT=5s
DATABASE_QUERY_TIMEOUT=30s
```

---

## 2. QUERY OPTIMIZATION (persistence/query_optimizer.go)

### Purpose
Analyze slow queries, suggest indexes, and ensure queries execute efficiently under load.

### Key Strategies

```
Strategy 1: Query Execution Plans
  - Use EXPLAIN ANALYZE to examine PostgreSQL query plans
  - Identify sequential scans (should be index scans for large tables)
  - Identify nested loops (may indicate missing indexes)

Strategy 2: Index Optimization
  Based on Phase 2 schemas, these indexes should exist:
  
  voter_roll table:
    ✓ PRIMARY KEY (voter_id)
    ✓ UNIQUE (epic_number)
    ✓ UNIQUE (aadhaar_vid_token)
    ✓ INDEX (booth_id) - for booth-level reporting
    ✓ INDEX (status) - for filtering active/deceased
  
  votes table:
    ✓ PRIMARY KEY (vote_id)
    ✓ UNIQUE (vote_signature_hash) - for dedup checks
    ✓ INDEX (kiosk_id, timestamp_cast) - for kiosk reporting
    ✓ INDEX (receipt_id) - for post-election verification
    ✓ INDEX (timestamp_cast DESC) - for time-range queries
  
  nullification_ledger table:
    ✓ PRIMARY KEY (ledger_id)
    ✓ UNIQUE (signature_hash) - for dedup queries
    ✓ INDEX (timestamp_utc DESC) - for audit trail queries
    ✓ INDEX (action) - for filtering by action type
    ✓ INDEX (signature_hash, timestamp_utc) - composite for range queries

Strategy 3: Query Patterns
  Slow Query 1: "SELECT * FROM votes WHERE timestamp_cast BETWEEN ? AND ?"
    Problem: Full table scan if no index on timestamp_cast
    Fix: CREATE INDEX idx_votes_timestamp ON votes(timestamp_cast DESC)
    Then: ANALYZE TABLE votes; (update statistics)
  
  Slow Query 2: "SELECT * FROM voter_roll WHERE status = 'ACTIVE' AND booth_id = ?"
    Problem: Full table scan even with indexes (need composite index)
    Fix: CREATE INDEX idx_voter_roll_status_booth ON voter_roll(status, booth_id)
  
  Slow Query 3: "SELECT COUNT(*) FROM votes WHERE kiosk_id = ? AND timestamp_cast > ?"
    Problem: Full count scan (no early termination)
    Fix: Partition votes table by date, count at partition level
    Or: Maintain aggregated stats table (updated post-election)

Strategy 4: Query Caching (application level)
  Problem: Repeated queries for same parameters (e.g., GetVoterByEPIC called 1000x)
  Solution: Cache query results in Redis with TTL
```

### Implementation Components

```
Type: QueryOptimizer struct
  Fields:
    - pool *ConnectionPool
    - cache *QueryCache (see below)
    - slowQueryLog chan SlowQueryEvent
    - queryPlans map[string]QueryPlan (cached EXPLAIN results)

Type: QueryPlan struct
  Fields:
    - Query string
    - Plan string (EXPLAIN output)
    - RowsEstimated int
    - ExecutionTime time.Duration
    - SuggestionForImprovement string (if query is slow)

Method: AnalyzeQuery(sql string, args ...interface{}) (*QueryPlan, error)
  Logic:
    1. Prepend "EXPLAIN ANALYZE" to query
    2. Execute on PostgreSQL
    3. Parse output
    4. Check if sequential scan detected → suggest index
    5. Check if execution time > threshold → log as slow query
    6. Return QueryPlan with suggestions

Method: SuggestIndexes() []IndexSuggestion
  Logic:
    1. Query PostgreSQL pg_stat_user_tables for missing indexes
    2. Analyze most-executed queries
    3. Identify columns in WHERE clauses with low selectivity
    4. Suggest composite indexes for multi-column WHERE clauses
    5. Return list of CREATE INDEX statements

Type: SlowQueryEvent struct
  Fields:
    - Query string (SQL statement)
    - ExecutionTime time.Duration
    - Threshold time.Duration
    - Timestamp time.Time
    - Suggestion string

Method: RecordSlowQuery(query string, duration time.Duration)
  Logic:
    1. If duration > SLOW_QUERY_THRESHOLD (100ms):
       a. Log to slowQueryLog channel
       b. Analyze query with EXPLAIN
       c. Store suggestion in memory
    
    2. Background goroutine aggregates slow queries:
       a. Every 1 hour, print summary:
          "Slow Queries (last hour): 47 queries exceeded threshold"
          "Top 3 slow queries:"
          "  1. GetVoterByEPIC: 250ms total"
          "  2. ListVotesByKiosk: 180ms total"
          "  3. InsertVote: 150ms total"
```

### Materialized Views (persistence/migrations/006)

```
Purpose: Pre-compute expensive aggregations for fast retrieval

View 1: VotesPerKioskDaily
  Query:
    SELECT
      kiosk_id,
      DATE(timestamp_cast) as vote_date,
      COUNT(*) as votes_cast,
      MAX(timestamp_cast) as last_vote_time
    FROM votes
    GROUP BY kiosk_id, DATE(timestamp_cast)
  
  Usage: Real-time kiosk dashboards (fast summary without scanning full votes table)
  Refresh: Every 5 minutes (during voting) or hourly (after voting ends)
  Latency: 10-50ms (vs 500-2000ms for live aggregation)

View 2: FraudFlagsPerBooth
  Query:
    SELECT
      v.booth_id,
      nl.action,
      COUNT(*) as count
    FROM nullification_ledger nl
    JOIN voter_roll v ON ... (correlation via voting history)
    WHERE nl.action IN ('FLAGGED', 'REJECTED')
    GROUP BY v.booth_id, nl.action
  
  Usage: Election commission fraud dashboard
  Refresh: Every hour
  Latency: 50-100ms (vs 2000-5000ms for live join)

View 3: VoterCoverageByBooth
  Query:
    SELECT
      vr.booth_id,
      COUNT(DISTINCT vr.voter_id) as eligible_voters,
      COUNT(DISTINCT v.vote_signature_hash) as votes_cast,
      ROUND(100.0 * COUNT(DISTINCT v.vote_signature_hash) / COUNT(DISTINCT vr.voter_id), 2) as coverage_percentage
    FROM voter_roll vr
    LEFT JOIN votes v ON ... (via nullification ledger signature hash)
    WHERE vr.status = 'ACTIVE'
    GROUP BY vr.booth_id
  
  Usage: Election progress monitoring
  Refresh: Every 10 minutes
  Latency: 10-30ms (vs 1000-3000ms for live join)
```

---

## 3. MULTI-LAYER QUERY CACHE (persistence/query_cache.go)

### Purpose
Reduce database load by caching frequently accessed data with smart invalidation.

### Architecture

```
Layer 1: L1 Cache (In-Process Memory)
  ├─ Purpose: Sub-millisecond access to hot data
  ├─ Scope: VoterRecord (GetVoterByEPIC, GetVoterByAadhaarVID)
  ├─ TTL: 5-30 minutes (depends on data volatility)
  ├─ Size: 10K entries max (~10-20MB)
  └─ Invalidation: Time-based (TTL) + event-based (signal from DB)

Layer 2: L2 Cache (Redis)
  ├─ Purpose: Persist hot data across service restarts
  ├─ Scope: VoterRecord, nullification ledger entries, receipt lookups
  ├─ TTL: 1-7 days
  ├─ Size: Unlimited (Redis memory)
  └─ Invalidation: Time-based (TTL) + event-based (message queue)

Layer 3: L3 Cache (PostgreSQL Materialized Views)
  ├─ Purpose: Pre-computed aggregations (no live joins)
  ├─ Scope: Daily vote counts, fraud flags per booth, coverage rates
  ├─ TTL: 5-60 minutes (refreshed on schedule)
  ├─ Size: Materialized views are built-in
  └─ Invalidation: Refresh schedule (REFRESH MATERIALIZED VIEW)

Data Flow:
  Request for VoterByEPIC("VP001")
    │
    ├─ Check L1 (memory) [<1ms] → if hit, return immediately
    │
    ├─ Check L2 (Redis) [1-5ms] → if hit, populate L1, return
    │
    ├─ Query L3+ (Database) [5-50ms] → if hit in views, very fast
    │
    └─ Query L0 (Raw DB) [50-200ms] → if miss in all layers
       └─ Populate L1, L2, return

Invalidation Strategy:
  When voter_roll is updated:
    1. Update PostgreSQL
    2. Invalidate L1 cache entry: remove from memory map
    3. Invalidate L2 cache entry: DELETE from Redis (or expire)
    4. Trigger materialized view refresh (async)
```

### Implementation

```
Type: QueryCache struct
  Fields:
    - l1Cache *sync.Map (concurrent-safe map)
    - l2Cache storage.RedisCache (Phase 2 Redis)
    - l3Views *MaterializedViewCache
    - cacheTTLMap map[string]time.Duration
    - cacheHits, cacheMisses atomic.Int64

Type: CacheEntry struct
  Fields:
    - Value interface{}
    - Timestamp time.Time
    - TTL time.Duration

Method: Get(ctx context.Context, key string) (interface{}, error)
  Logic:
    1. Check L1:
       if val, ok := cache.l1Cache.Load(key); ok {
         entry := val.(CacheEntry)
         if time.Since(entry.Timestamp) < entry.TTL {
           cache.cacheHits.Add(1)
           return entry.Value, nil
         }
         cache.l1Cache.Delete(key)
       }
    
    2. Check L2 (Redis):
       val, err := cache.l2Cache.Get(key)
       if err == nil {
         cache.l1Cache.Store(key, CacheEntry{...})
         cache.cacheHits.Add(1)
         return val, nil
       }
    
    3. Cache miss - query database:
       cache.cacheMisses.Add(1)
       return nil, ErrCacheMiss

Method: Set(key string, value interface{}, ttl time.Duration) error
  Logic:
    1. Store in L1:
       cache.l1Cache.Store(key, CacheEntry{
         Value: value,
         Timestamp: time.Now(),
         TTL: ttl,
       })
    
    2. Store in L2 (async):
       go cache.l2Cache.Set(key, value, ttl)

Method: Invalidate(pattern string) error
  Purpose: Clear cache entries matching pattern (e.g., "voter:*")
  Logic:
    1. Clear L1 entries matching pattern
    2. Signal L2 to invalidate (Redis DEL or pattern match)
    3. Return error if L2 invalidation fails

Method: GetCacheStats() CacheStats
  Returns:
    - L1HitRate float64 (cacheHits / (cacheHits + cacheMisses))
    - L1Size int (number of entries in memory)
    - L2HitRate float64 (from Redis INFO stats)
    - EvictionCount int64 (entries auto-removed)

Type: MaterializedViewCache struct
  Fields:
    - viewRefreshSchedules map[string]time.Duration
    - lastRefreshTime map[string]time.Time
    - viewData map[string]interface{}

Method: RefreshView(viewName string) error
  Logic:
    1. Execute REFRESH MATERIALIZED VIEW viewName
    2. Load result into memory
    3. Update lastRefreshTime
    4. Invalidate dependent L1/L2 caches

Method: ScheduleRefresh(viewName string, interval time.Duration)
  Logic:
    1. Store interval in viewRefreshSchedules
    2. Start background goroutine:
       ticker := time.NewTicker(interval)
       for range ticker.C {
         cache.RefreshView(viewName)
       }
```

### Cache Warming (persistence/cache_warming.go)

```
Purpose: Pre-load frequently-accessed data into cache during startup

Function: WarmCache(ctx context.Context, pool *ConnectionPool) error
  Steps:
    1. Load all ACTIVE voters from voter_roll → cache them in L1
       a. Query: SELECT * FROM voter_roll WHERE status = 'ACTIVE'
       b. Store each in cache.Set("voter:EPIC:"+epic, voter, 24*time.Hour)
       c. Populate Redis as well
       
    2. Load recent nullification entries → cache them
       a. Query: SELECT * FROM nullification_ledger WHERE timestamp_utc > NOW() - INTERVAL '24 hours'
       b. Store each in cache.Set("nullification:HASH:"+hash, entry, 7*24*time.Hour)
       
    3. Refresh all materialized views
       a. REFRESH MATERIALIZED VIEW votes_per_kiosk_daily
       b. REFRESH MATERIALIZED VIEW fraud_flags_per_booth
       c. REFRESH MATERIALIZED VIEW voter_coverage_by_booth
  
  Timing: Should complete in 30-60 seconds (run during service startup)
  
  Benefit: First requests don't suffer cache miss penalty
          Within 1 minute of startup, 95%+ of requests are cache hits
```

---

## 4. BATCH OPERATIONS (persistence/batch_operations.go)

### Purpose
Insert/update multiple records efficiently instead of one-at-a-time.

### Patterns

```
Pattern 1: Batch Voter Insertion
  Scenario: Import 1M voters into voter_roll during election setup
  
  One-at-a-time (Phase 2 approach):
    for i := 0; i < 1000000; i++ {
      db.InsertVoter(voters[i])  // 1M queries, 5-10ms each = 1.4-2.8 hours
    }
  
  Batch insertion (Phase 3 approach):
    INSERT INTO voter_roll (voter_id, epic_number, ...) VALUES
      ($1, $2, ...), ($3, $4, ...), ..., ($999, $1000, ...)
    
    Batch size: 1000 rows per INSERT statement
    Total INSERTs: 1M / 1000 = 1000 queries at 20-30ms each = 20-30 seconds
    
    Speedup: 70-150x faster!

Pattern 2: Batch Nullification Recording
  Scenario: Record 10K voters who attempted duplicate votes in one batch
  
  One-at-a-time:
    for i := 0; i < 10000; i++ {
      db.InsertNullificationEntry(entries[i])  // 10K queries = 50-200 seconds
    }
  
  Batch insertion:
    INSERT INTO nullification_ledger (signature_hash, action, ...) VALUES
      ($1, $2, ...), ($3, $4, ...), ...
    
    Batch size: 1000 rows per INSERT
    Total INSERTs: 10 queries at 20-30ms each = 200-300ms
    
    Speedup: 100-500x faster!

Pattern 3: Batch Update Vote Receipt Counts
  Scenario: Update kiosk statistics after voting period
  
  One-at-a-time:
    for kiosk := range kiosks {
      count := db.CountVotesByKiosk(kiosk)
      db.UpdateKioskStats(kiosk, count)  // 1K kiosks = 10-20 seconds
    }
  
  Batch approach:
    UPDATE kiosk_stats SET vote_count = (SELECT COUNT(*) FROM votes WHERE kiosk_id = ?)
    
    Or (better): Single aggregation query + batch update
    SELECT kiosk_id, COUNT(*) as vote_count FROM votes GROUP BY kiosk_id
    ↓
    INSERT INTO kiosk_stats (...) VALUES ... ON CONFLICT (...) DO UPDATE ...
    
    Total time: 1-2 seconds (single join scan)
    
    Speedup: 5-20x faster!
```

### Implementation

```
Type: BatchInsertBuilder struct
  Fields:
    - tableName string
    - columnNames []string
    - rows [][]interface{}
    - batchSize int

Method: NewBatchInsertBuilder(tableName string, columns []string, batchSize int) *BatchInsertBuilder
  Returns builder initialized with 1000 rows per batch

Method: AddRow(values ...interface{}) *BatchInsertBuilder
  Logic:
    1. Validate value count matches column count
    2. Append to rows
    3. If len(rows) >= batchSize: auto-flush
    4. Return builder (for chaining)

Method: Execute(ctx context.Context, conn *sql.Conn) (int64, error)
  Logic:
    1. Build SQL: "INSERT INTO voter_roll (col1, col2, ...) VALUES ($1, $2, ...), ($3, $4, ...), ..."
    2. Execute parameterized query
    3. Return rows inserted
    4. On error: return 0, error (transaction rolled back)

Example Usage:
  builder := persistence.NewBatchInsertBuilder("voter_roll", []string{"voter_id", "epic_number", "status"}, 1000)
  
  for _, voter := range voters {
    builder.AddRow(voter.ID, voter.EPIC, voter.Status)
  }
  
  inserted, err := builder.Execute(ctx, conn)
  // inserted = number of rows successfully inserted

Type: BatchUpdateBuilder struct (similar)
  Method: Execute() → performs batch UPDATE with WHERE clause

Optimization: COPY Command
  For very large batch imports (1M+ rows):
    Use PostgreSQL COPY command (10-100x faster than INSERT)
    
    func (b *BatchInsertBuilder) ExecuteWithCOPY(ctx context.Context, conn *sql.Conn) error
      1. Open COPY stream
      2. Write rows to stream
      3. Close stream
      4. Verify success
```

---

## 5. DATABASE MIGRATIONS (migrations/ package)

### Purpose
Version control for database schema changes, enable safe rollbacks.

### Migration Tool Architecture

```
Type: MigrationManager struct
  Fields:
    - db *sql.DB
    - migrationsDir string
    - appliedMigrationsTable string ("schema_migrations")

Type: Migration struct
  Fields:
    - Version int (e.g., 001, 002, 003, 004)
    - Description string (e.g., "create_voters_table")
    - UpSQL string (SQL to apply)
    - DownSQL string (SQL to rollback)
    - Checksum string (SHA256 for integrity verification)
    - AppliedTime time.Time
    - ExecutionTime time.Duration

Method: Init(ctx context.Context) error
  Purpose: Create schema_migrations tracking table if it doesn't exist
  
  SQL:
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INT PRIMARY KEY,
      description VARCHAR(255),
      applied_time TIMESTAMP,
      execution_time INTERVAL,
      checksum VARCHAR(64)
    );
  
  Logic:
    1. Check if table exists
    2. If not, create it
    3. Log "Migration system initialized"

Method: ListPending() []Migration
  Purpose: Identify migrations not yet applied
  
  Logic:
    1. Scan migrations/ directory for SQL files (001, 002, ...)
    2. Query schema_migrations for applied versions
    3. Return files that have no entry in schema_migrations

Method: Up(ctx context.Context, steps int) error
  Purpose: Apply next N pending migrations
  
  Logic:
    1. List pending migrations
    2. If steps = 0, apply all
    3. Otherwise apply first steps migrations
    4. For each migration:
       a. Read migration file
       b. Verify checksum matches known value (prevent tampering)
       c. Begin transaction
       d. Execute UpSQL
       e. Insert row into schema_migrations
       f. Commit transaction
       g. Log: "Migration 004 (optimize_voter_indexes) completed in 245ms"
    5. If any error: rollback and report

Method: Down(ctx context.Context, steps int) error
  Purpose: Undo last N migrations (rollback)
  
  Logic:
    1. List applied migrations in reverse order
    2. For each of last steps migrations:
       a. Read migration file
       b. Begin transaction
       c. Execute DownSQL
       d. Delete row from schema_migrations
       e. Commit
       f. Log: "Rolled back migration 004"

Method: Status() MigrationStatus
  Returns:
    - AppliedMigrations []MigrationInfo
    - PendingMigrations []string
    - CurrentVersion int
    - LastAppliedTime time.Time

Example Migration File: 004_optimize_voter_indexes.sql
  Up section:
    CREATE INDEX idx_voter_roll_epic ON voter_roll(epic_number);
    CREATE INDEX idx_voter_roll_aadhaar ON voter_roll(aadhaar_vid_token);
    CREATE INDEX idx_voter_roll_status_booth ON voter_roll(status, booth_id);
    ANALYZE voter_roll;
  
  Down section:
    DROP INDEX IF EXISTS idx_voter_roll_epic;
    DROP INDEX IF EXISTS idx_voter_roll_aadhaar;
    DROP INDEX IF EXISTS idx_voter_roll_status_booth;
```

### Phase 3 Migrations to Create

```
Migration 004: optimize_voter_indexes.sql
  - Add composite index on (status, booth_id)
  - Add index on aadhaar_vid_token for faster lookups
  - Run ANALYZE for statistics update

Migration 005: optimize_votes_indexes.sql
  - Add composite index (kiosk_id, timestamp_cast) for reporting
  - Add index on timestamp_cast DESC for recent votes
  - Add partial index on votes where vote_encrypted IS NOT NULL

Migration 006: create_materialized_views.sql
  - Create VIEW votes_per_kiosk_daily
  - Create VIEW fraud_flags_per_booth
  - Create VIEW voter_coverage_by_booth
  - Create SCHEDULED REFRESH for each view

Migration 007: create_performance_monitoring.sql
  - Create TABLE query_performance_log
  - Create TABLE connection_pool_metrics
  - Add trigger to log slow queries
```

---

## 6. PERFORMANCE MONITORING (monitoring/ package)

### Health Check Endpoints

```
Implementation: monitoring/health_check.go

Endpoint: GET /health/live
  Purpose: Liveness probe (is service running?)
  Response (200 OK):
    { "status": "alive", "timestamp": "2024-04-20T10:30:45Z" }
  
  Response (503 Service Unavailable):
    { "status": "dead", "error": "service crashed" }

Endpoint: GET /health/ready
  Purpose: Readiness probe (is service ready for traffic?)
  Checks:
    1. Can connect to PostgreSQL? (send PING query)
    2. Can connect to Redis? (send PING command)
    3. Are prepared statements loaded? (check connection pool stat)
    4. Are materialized views refreshed? (check timestamp)
  
  Response (200 OK if all checks pass):
    {
      "status": "ready",
      "database": { "status": "connected", "latency_ms": 2 },
      "cache": { "status": "connected", "latency_ms": 1 },
      "prepared_statements": { "count": 8, "status": "loaded" },
      "materialized_views": { "votes_per_kiosk": "refreshed at 10:30:00" }
    }
  
  Response (503 if any check fails):
    {
      "status": "not_ready",
      "database": { "status": "error", "message": "connection timeout" },
      "cache": { "status": "connected", "latency_ms": 1 }
    }

Kubernetes Integration:
  livenessProbe:
    httpGet:
      path: /health/live
      port: 8080
    initialDelaySeconds: 10
    periodSeconds: 10
  
  readinessProbe:
    httpGet:
      path: /health/ready
      port: 8080
    initialDelaySeconds: 30
    periodSeconds: 5
```

### Metrics Collection

```
Implementation: monitoring/metrics.go

Metrics to Collect:
  1. Database Connection Pool
     - pool.active_connections (gauge)
     - pool.idle_connections (gauge)
     - pool.acquire_latency_p50/p95/p99 (histogram)
     - pool.connection_reuse_ratio (gauge)
  
  2. Query Performance
     - query.duration_p50/p95/p99 (histogram, by query type)
     - query.slow_query_count (counter)
     - query.cache_hit_ratio (gauge)
  
  3. Cache Performance
     - cache.l1_hit_rate (gauge)
     - cache.l2_hit_rate (gauge)
     - cache.total_entries (gauge)
  
  4. Database Operations
     - db.voter_lookups_total (counter)
     - db.vote_inserts_total (counter)
     - db.nullification_checks_total (counter)

Prometheus Integration:
  Expose metrics on /metrics endpoint (Prometheus scrapes every 30s)
  
  Example output:
    pool_active_connections{instance="voting-backend-1"} 23
    pool_idle_connections{instance="voting-backend-1"} 27
    query_duration_seconds_bucket{query="GetVoterByEPIC",le="0.01"} 947
    query_duration_seconds_bucket{query="GetVoterByEPIC",le="0.05"} 1000
    cache_l1_hit_ratio{instance="voting-backend-1"} 0.87
```

---

## 7. PHASE 3 TRACK A TEST SUITE

### Connection Pool Tests

```
TestConnectionPoolAcquireRelease
  - Acquire connection → verify not nil
  - Release connection → verify available for reuse
  - Expected: Same connection reused in pool

TestConnectionPoolMaxConnections
  - Acquire 51 connections (max is 50)
  - Expected: 51st acquire blocks until one is released
  - Expected: Timeout after 5 seconds

TestConnectionPoolHealthCheck
  - Start pool
  - Simulate connection failure (network error)
  - Wait for health check to run (~30 seconds)
  - Expected: Failed connection replaced, pool size maintained

TestPreparedStatementReuse
  - Execute GetVoterByEPIC 100 times
  - Verify statement is only prepared once
  - Expected: Latency after first execution: <2ms per query
```

### Query Optimization Tests

```
TestQueryExecutionPlanAnalysis
  - Analyze EXPLAIN plan for GetVoterByEPIC
  - Verify using index scan (not sequential scan)
  - Expected: Cost < 1000 units, rows < 1

TestSlowQueryDetection
  - Execute intentionally slow query (no index, full table scan)
  - Expected: Query exceeds 100ms threshold
  - Expected: Logged to slow query log
  - Expected: Suggestion: "Add index on kiosk_id"

TestIndexEffectiveness
  - Count query before index: 1000+ ms (full scan)
  - Add index, analyze
  - Count query after index: <10 ms
  - Expected: >99% improvement
```

### Cache Tests

```
TestL1CacheHit
  - Set("voter:VP001", voterData, 5*time.Minute)
  - Get("voter:VP001") → should hit L1
  - Expected: Latency <1ms

TestL1CacheExpiration
  - Set("key", value, 1*time.Second)
  - Wait 2 seconds
  - Get("key") → should miss
  - Expected: Return nil, ErrCacheMiss

TestL2CachePopulationFromL1Miss
  - L1 cache full (capacity reached)
  - L1 evicts oldest entry
  - Query for evicted entry
  - Expected: L2 (Redis) has entry
  - Expected: L2 populates L1
  - Expected: Latency 1-5ms (Redis roundtrip)

TestCacheInvalidation
  - Set multiple entries matching pattern "voter:VP*"
  - Invalidate("voter:VP*")
  - Expected: All matching entries removed
  - Expected: Non-matching entries remain

TestInitialize1MCacheWarmup
  - WarmCache() on startup
  - Import 1M voters to database
  - WarmCache execution
  - Expected: Completes in <60 seconds
  - Expected: L1 cache contains 100K+ most-recent voters
  - Expected: Redis contains 500K voters
```

### Batch Operations Tests

```
TestBatchInsert1000Voters
  - Create BatchInsertBuilder for voter_roll
  - Add 1000 voter rows
  - Execute
  - Expected: All 1000 rows inserted
  - Expected: Execution time <100ms
  - Expected: ~100x faster than one-at-a-time

TestBatchInsertPartialFailure
  - Create batch with 1000 voters, one has duplicate epic_number
  - Execute
  - Expected: Transaction rolls back (no rows inserted)
  - Expected: Error returned with constraint violation

TestBatchInsertWithCOPY
  - Import 1M voters using COPY
  - Expected: Completes in <10 seconds
  - Expected: ~100x faster than standard INSERT
```

### Migration Tests

```
TestMigrationUp
  - Start with clean database
  - Run: mg.Up(ctx, 0) (apply all pending)
  - Expected: Tables created: voter_roll, votes, nullification_ledger
  - Expected: Indexes created
  - Expected: Views created
  - Expected: schema_migrations table has 7 entries

TestMigrationDown
  - After Up(), run: mg.Down(ctx, 3) (rollback last 3)
  - Expected: Last 3 migrations removed
  - Expected: schema_migrations has 4 entries
  - Expected: No errors

TestMigrationIdempotency
  - Run Up() twice with same pending migrations
  - Expected: Second Up() does nothing (migrations already applied)
  - Expected: No errors or duplicate entries

TestMigrationChecksumValidation
  - Tamper with migration file (change SQL)
  - Run Up()
  - Expected: Checksum mismatch detected
  - Expected: Migration rejected
  - Expected: Error: "Migration 004 checksum validation failed"
```

---

## 8. TRACK A: INTEGRATION WITH PHASE 2

### Changes Needed to Phase 2 Code

**backend/storage/postgres.go (needs to be replaced)**

Original Phase 2 version:
```
func (db *PostgreSQLDB) StoreVote(vote Vote) error {
  // Uses single shared connection (no pooling)
  result, err := db.conn.Exec("INSERT INTO votes ...")
  // ...
}
```

Phase 3 upgraded version:
```
func (db *PostgreSQLDB) StoreVote(vote Vote) error {
  // Use connection pool
  conn, err := db.pool.Acquire(ctx)
  defer db.pool.Release(conn)
  
  // Use prepared statement
  stmt := db.preparedStmts["InsertVote"]
  result, err := conn.ExecContext(ctx, stmt, vote.VoteID, vote.VoteEncrypted, ...)
  // ...
}
```

**backend/storage/redis.go (add cluster support)**

Original Phase 2 version:
```
func NewRedisCache(redisURL string) (*RedisCache, error) {
  client := redis.NewClient(&redis.Options{Addr: redisURL})
}
```

Phase 3 upgraded version:
```
func NewRedisCache(redisURLs []string) (*RedisCache, error) {
  client := redis.NewClusterClient(&redis.ClusterOptions{
    Addrs: redisURLs,  // Multiple Redis nodes
  })
}
```

**backend/main.go (add persistence layer initialization)**

Phase 3 additions:
```
func main() {
  // ... existing code ...
  
  // NEW: Initialize connection pool
  pool, err := persistence.NewConnectionPool(cfg.DatabaseURL, persistence.ConnectionPoolConfig{
    MaxConnections: 50,
    MinConnections: 10,
  })
  
  // NEW: Initialize query cache
  queryCache := persistence.NewQueryCache(pool, cache)
  
  // NEW: Warm cache on startup
  err = persistence.WarmCache(ctx, pool)
  
  // NEW: Start migration manager
  mg := persistence.NewMigrationManager(pool, "infra/database/migrations")
  mg.Up(ctx, 0)  // Apply all pending migrations
  
  // Phase 2 auth service now uses pooled DB
  authSvc := services.NewAuthService(db_with_pool, cache)
  
  // ...
}
```

---

## PART B: FRONTEND/KIOSK UI IMPLEMENTATION

---

## Track B: Architecture Overview

```
┌──────────────────────────────────────────────────┐
│         Voting Kiosk Application (Frontend)       │
│   (Windows/Linux desktop via Electron)           │
│   OR                                              │
│   (Web/Mobile via React Native)                  │
└────────────────┬────────────────────────────────┐
                 │
         HTTP/HTTPS (TLS 1.3)
                 │
         ┌───────▼────────────┐
         │  Phase 2 Backend    │
         │  API Server         │
         │  (Auth + Vote)      │
         └────────────────────┘
```

### Track B Component Breakdown

```
Frontend Architecture:
frontend/
├── web/ (React-based web interface)
│   ├── src/
│   │   ├── components/
│   │   │   ├── LoginScreen.tsx          # Voter identity verification
│   │   │   ├── BiometricCapture.tsx     # Fingerprint/iris scanner
│   │   │   ├── BallotScreen.tsx         # Candidate selection UI
│   │   │   ├── ReviewScreen.tsx         # Vote confirmation
│   │   │   └── ReceiptScreen.tsx        # Receipt printing/display
│   │   │
│   │   ├── services/
│   │   │   ├── api.ts                   # HTTP client for backend API
│   │   │   ├── crypto.ts                # CLIENT-SIDE encryption (vote)
│   │   │   ├── blindSignature.ts        # Blind signature protocol (client side)
│   │   │   └── offline.ts               # Offline vote queueing
│   │   │
│   │   ├── pages/
│   │   │   ├── voting_journey.tsx       # Multi-step form
│   │   │   ├── accessibility_mode.tsx   # High contrast, large text
│   │   │   └── kiosk_mode.tsx           # Full-screen, no escape
│   │   │
│   │   ├── hooks/
│   │   │   ├── useBlindSignature.ts     # Client-side blind sig generation
│   │   │   ├── useVoterAuth.ts          # Authentication state
│   │   │   └── useOfflineQueue.ts       # Vote queuing
│   │   │
│   │   └── App.tsx                      # Root component + routing
│   │
│   ├── package.json                    # Dependencies
│   └── tsconfig.json                   # TypeScript config

├── electron/ (Desktop app wrapper for kiosk)
│   ├── main.ts                         # Electron main process
│   ├── preload.ts                       # IPC bridge to React
│   └── BUILD_FOR_KIOSK.md              # Kiosk mode setup guide
│
├── mobile/ (React Native for remote voters)
│   ├── App.tsx                         # Mobile entry point
│   ├── screens/
│   │   ├── LoginScreen.tsx
│   │   ├── BallotScreen.tsx
│   │   └── ReceiptScreen.tsx
│   └── package.json
│
└── shared/
    ├── types.ts                        # Shared TypeScript types
    ├── constants.ts                    # Shared constants (API endpoints, etc.)
    └── utils.ts                        # Shared utility functions
```

---

## 1. VOTER AUTHENTICATION SCREEN (LoginScreen.tsx)

### Purpose
Collect voter identity + perform liveness detection + initiate blind signature flow.

### Component Structure

```
<LoginScreen>
  ├─ <EPICCardScanner>
  │  ├─ Camera feed
  │  └─ OCR text extraction (EPIC number)
  │
  ├─ <PhotoCapture>
  │  ├─ Show EPIC photo from card
  │  ├─ Capture voter's photo
  │  └─ Compare (ML model)
  │
  ├─ <BiometricCapture>
  │  ├─ Fingerprint scanner (if available)
  │  ├─ Iris scanner (if available)
  │  └─ Liveness detection (video-based)
  │
  └─ <AuthFlow>
     ├─ Generate blind request (client-side)
     ├─ Send to /api/v1/auth/verify
     ├─ Display result (VERIFIED / REJECTED / FLAGGED)
     └─ Proceed or display error
```

### Implementation Details

```
Component: LoginScreen.tsx
  Props:
    - onAuthSuccess(blindingFactor: string, blindSignature: string): void
    - onAuthFailure(reason: string): void
    - voter: Voter (if editing)

State:
  - epicNumber: string
  - photoCapture: Blob  (captured voter photo)
  - biometricData: BiometricData (fingerprint + iris hashes)
  - livenessScore: float32 (0.0-1.0)
  - blindRequest: BlindRequest (m' from client-side protocol)
  - authStatus: "pending" | "verified" | "rejected" | "flagged"
  - errorMessage: string

Function: handleEPICCapture(epicNumber: string)
  Logic:
    1. Validate EPIC format (e.g., "VP001")
    2. Query backend GET /api/v1/public/voter-partial?epic=VP001
       ✓ Note: Backend only returns non-sensitive fields (age group, booth, status)
       ✓ NO raw Aadhaar, NO photo data
    3. If not found: "Voter not registered"
    4. If found but DECEASED: "Registration cancelled"
    5. If found but DISPUTED: "Registration under review, contact magistrate"
    6. Proceed to photo capture

Function: handlePhotoCapture(image: Blob)
  Logic:
    1. Compute SHA256 hash of captured image
    2. Compare with EPIC photo hash (retrieve from backend during EPIC validation)
    3. If match > 95% similarity: proceed
    4. If match < 95%: "Photo does not match EPIC card, please try again"

Function: handleBiometricCapture(fingerprint: Blob, iris: Blob)
  Logic:
    1. Compute biometric hash:
       biometricHash = SHA256(fingerprint + iris)
    2. Run liveness detection algorithm:
       a. Process video frames during capture
       b. Detect blink, head movement, etc.
       c. Compute liveness score (0.0-1.0)
    3. If livenessScore < 0.85: "Liveness check failed, try again"
    4. Proceed to blind signature generation

Function: handleAuthRequest()
  Logic:
    1. Generate blind request (client-side):
       a. Create random blinding factor r
       b. Compute m' = SHA256(epic_number + biometric_hash + timestamp) * r
       c. Store r locally (never send to server)
    
    2. Send to backend:
       POST /api/v1/auth/verify
       {
         "aadhaar_vid": "...",
         "photo_hash": "...",
         "biometric_hash": "...",
         "liveness_score": 0.92,
         "blinded_identity_token": m' (base64),
         "kiosk_id": "...",
         "timestamp": "..."
       }
    
    3. Handle responses:
       a. If status = "VERIFIED":
          - Store blindSignature (still blind, σ')
          - Call handleUnblind()
          - Proceed to BallotScreen
       
       b. If status = "REJECTED":
          - Display: "You are not eligible to vote"
          - Show reason (DECEASED, NOT_ELIGIBLE, DUPLICATE_ATTEMPT)
       
       c. If status = "FLAGGED":
          - Display: "Fraud suspected. Contact election magistrate."
          - Log incident
          - Prevent further attempts (reset timer or machine)

Function: handleUnblind(blindSignature: string)
  Logic:
    1. Retrieve stored blinding factor r
    2. Unbind: σ = σ' * r^(-1)
    3. Store σ locally (in-memory, never to disk)
    4. Delete r (unblinding factor)
    5. Return σ to parent component

UI/UX Considerations:
  ✓ Accessibility: High contrast mode for visually impaired
  ✓ Accessibility: Text-to-speech for instructions
  ✓ Error messages: Clear, in voter's language (Hindi, regional)
  ✓ Help button: Video tutorials for each step
  ✓ Retry logic: Allow 3 attempts, then lock for 30 minutes
  ✓ Screen reader support: ARIA labels on all interactive elements
  ✓ Timeout: Auto-lock after 5 minutes of inactivity
```

### Liveness Detection Algorithm

```
Purpose: Prevent spoofed photos/video from passing as live voter

Algorithm: Movement-Based + Texture-Based
  1. Capture 30 frames at 30fps = 1 second of video
  2. Detect face in each frame using ML model (TensorFlow.js or ONNX)
  3. Check for:
     a. Blink detection: Eye openness changes > 50% between frames
     b. Head movement: Face position changes > 20px between frames
     c. Millisionds-of-light texture: Analyze image texture (real face > 0.7 score)
  
  4. Score each frame (0-1 scale):
     score = (blink_detected * 0.3) + (movement_detected * 0.3) + (texture_quality * 0.4)
  
  5. Average scores: total = sum(scores) / 30
  6. If total >= 0.85: Pass liveness check
  7. If total < 0.85: Fail

Requirements:
  - Minimum lighting: 100 lux (display brightness sufficient)
  - Device orientation: Portrait or landscape (face must be visible)
  - Privacy: All liveness detection happens locally on device (no video sent to server)
```

---

## 2. BALLOT SCREEN (BallotScreen.tsx)

### Purpose
Display candidates, allow voter to select choice, and encrypt vote locally for submission.

### Component Structure

```
<BallotScreen>
  ├─ Header
  │  ├─ Constituency name
  │  ├─ Booth name
  │  └─ "Select One Candidate" instruction
  │
  ├─ CandidateList
  │  ├─ Candidate 1
  │  │  ├─ Photo
  │  │  ├─ Name
  │  │  ├─ Party logo
  │  │  ├─ Radio button
  │  │  └─ Quick select (big touch target)
  │  │
  │  ├─ Candidate 2
  │  └─ ... (up to 50+ candidates)
  │
  ├─ AccessibilityOptions
  │  ├─ Audio ballot (text-to-speech)
  │  ├─ High contrast mode toggle
  │  └─ Font size control
  │
  └─ Actions
     ├─ CLEAR button (deselect all)
     ├─ REVIEW button (confirm selection)
     └─ BACK button (return to login if allowed)
```

### Implementation Details

```
Component: BallotScreen.tsx
  Props:
    - blindSignature: string (σ from LoginScreen)
    - constituency: Constituency
    - booth: Booth
    - onVoteSubmit(encryptedVote: string, nonce: string): void
    - onBack(): void

Const: CANDIDATES = [
  { id: 1, name: "Raj Kumar", party: "INC", logo: "..." },
  { id: 2, name: "Priya Sharma", party: "BJP", logo: "..." },
  // ... up to 50+ candidates
]

State:
  - selectedCandidateID: number | null
  - fontSizeMode: "normal" | "large" | "xlarge"
  - audioEnabled: boolean
  - highContrastMode: boolean
  - draftVote: DraftVote (not yet submitted)

Function: handleCandidateSelection(candidateID: number)
  Logic:
    1. Update selectedCandidateID = candidateID
    2. If audioEnabled: speak("You have selected " + candidateName)
    3. Play sound effect (confirmation beep)
    4. Highlight candidate row (visual feedback)

Function: handleReviewClick()
  Logic:
    1. Verify candidate selected: if selectedCandidateID === null: return error
    2. Transition to ReviewScreen with selected candidate info

Function: handleClearClick()
  Logic:
    1. selectedCandidateID = null
    2. Clear highlights
    3. Announce (if audio enabled): "Selection cleared"

Function: handleVoteEncryption(candidateID: number)
  Logic (called from ReviewScreen after confirmation):
    1. Construct vote plaintext:
       vote = JSON.stringify({
         constituency: constituency.id,
         candidate: candidateID,
         timestamp: new Date().toISOString()
       })
    
    2. Generate session key (from kiosk via HTTP header or pre-shared):
       sessionKey = derive_session_key(masterKey, kioskID, today)
    
    3. Encrypt vote client-side:
       [ciphertext, nonce] = EncryptVote(vote, sessionKey)
    
    4. Store encrypted vote:
       draftVote = {
         encrypted: ciphertext (base64),
         nonce: nonce (base64),
         blindSignature: blindSignature,
         timestamp: now
       }
    
    5. Proceed to ReceiptScreen

UI/UX Details:
  ✓ Big touch targets: 60x60px minimum (kiosk touchscreens)
  ✓ Color contrast: 7:1 ratio (WCAG AAA)
  ✓ Real-time candidate feedback: Photo + name visible on selection
  ✓ Audio ballot for blind voters: Candidate read aloud when focused
  ✓ Layout: Candidates in scrollable list, no more than 3 per screen
  ✓ Error prevention: Double sign-off ("Review before confirming")
  ✓ Language support: UI in Hindi + regional languages
  ✓ Accessibility: ARIA live regions for screen readers
```

### Vote Encryption (Client-Side)

```
CRITICAL: Encryption happens on voter's device, NOT on server!

Function: EncryptVote(plaintext: string, sessionKey: [32]byte): [ciphertext, nonce]
  Uses: AES-256-GCM (same as Phase 1 backend encryption.go)
  
  Steps:
    1. Generate random 12-byte nonce (never reused)
    2. Compute AES-256-GCM:
       - Key: sessionKey (32 bytes)
       - Nonce: random 12 bytes
       - Plaintext: vote JSON
       - AAD (additional auth data): kioskID (prevent replay across kiosks)
    3. Output:
       - ciphertext (variable length)
       - auth tag (16 bytes, embedded in GCM mode)
       - nonce (12 bytes, return to server)
  
  Security Properties:
    ✓ Semantic security: Same plaintext → different ciphertext (due to random nonce)
    ✓ Authenticity: GCM auth tag prevents tampering
    ✓ Confidentiality: AES-256 encryption
    ✓ No server observation: Server never sees plaintext vote

Implementation (JavaScript/TypeScript):
  import { AES_GCM } from '@noble/ciphers/aes';
  
  function encryptVote(plaintext: string, sessionKey: Uint8Array): [string, string] {
    // Generate random nonce
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    
    // Encrypt vote
    const aes = new AES_GCM(sessionKey);
    const plaintextBytes = new TextEncoder().encode(plaintext);
    const ciphertext = aes.encrypt(nonce, plaintextBytes);
    
    // Return base64-encoded
    return [
      btoa(String.fromCharCode(...ciphertext)),  // ciphertext with auth tag
      btoa(String.fromCharCode(...nonce))        // nonce
    ];
  }
```

---

## 3. REVIEW SCREEN (ReviewScreen.tsx)

### Purpose
Show voter their selected candidate, require confirmation, prevent accidental voting errors.

### Component Structure

```
<ReviewScreen>
  ├─ Header: "Please Review Your Selection"
  │
  ├─ SelectedCandidateDisplay
  │  ├─ Large photo
  │  ├─ Name (60pt font)
  │  ├─ Party name + logo
  │  └─ Constituency (for clarity)
  │
  ├─ WarningBox
  │  └─ "Your vote cannot be changed after submission"
  │
  └─ Actions
     ├─ BACK button (change selection)
     ├─ CONFIRM VOTE button (large, prominent)
     └─ CANCEL button (abort voting, return to login)
```

### Implementation Details

```
Component: ReviewScreen.tsx
  Props:
    - selectedCandidate: Candidate
    - onConfirm(): void
    - onBack(): void
    - onCancel(): void

State:
  - confirmationTimeout: number (countdown: 30 seconds)

Function: handleConfirm()
  Logic:
    1. Disable CONFIRM button (prevent double-submission)
    2. Start encryption on ballot data
    3. Submit encrypted vote to backend
    4. On success: proceed to ReceiptScreen
    5. On failure: display error, enable retry

UI/UX Details:
  ✓ Large font: 60pt minimum for candidate name
  ✓ Touch targets: CONFIRM button 80x80px minimum
  ✓ Confirmation timeout: Auto-disable CONFIRM after 30 seconds (prevent accidental submission)
  ✓ Color psychology: CONFIRM button green, BACK button yellow, CANCEL button red
  ✓ Audio: Announce: "You have selected [candidate]. Press confirm to submit your vote."
  ✓ Accessibility: Text description + screen reader support
  ✓ No navigation escape: No ability to go back once confirmed
```

---

## 4. RECEIPT SCREEN (ReceiptScreen.tsx)

### Purpose
Display receipt ID (public, proves vote was recorded), optional PIN for voter accountability.

### Component Structure

```
<ReceiptScreen>
  ├─ Header: "Your Vote Has Been Recorded"
  │
  ├─ ReceiptDisplay
  │  ├─ "Receipt ID: ABCD1234..." (QR code or text)
  │  │
  │  ├─ Optional: "Your PIN: 5847"
  │  │  └─ Instructions: "Write this down to verify your vote later"
  │  │
  │  └─ "Your vote is encrypted and secure"
  │
  ├─ PrintOptions (if printer available)
  │  ├─ Print Receipt button
  │  └─ Email Receipt button (if connected)
  │
  └─ Actions
     ├─ DONE button (return to login screen)
     └─ VOTE AGAIN button (if multiple elections)
```

### Implementation Details

```
Component: ReceiptScreen.tsx
  Props:
    - receiptID: string (SHA256 hash)
    - receiptPIN: string (voter's PIN, shown once)
    - voteID: string (internal vote ID, not shown to voter)

State:
  - displayDuration: number (5 minutes, auto-close after)
  - pinCopied: boolean (user clicked "copy PIN")

Function: handlePrintReceipt()
  Logic:
    1. Prepare receipt document with:
       - Receipt ID
       - PIN
       - Timestamp
       - Kiosk ID
       - Constituency
    
    2. Send to printer (via /dev/lp0 on Linux or Windows print API)
    3. Display: "Receipt printed. Please collect from printer tray."

Function: handleEmailReceipt()
  Logic:
    1. (Optional, requires voter email)
    2. Send receipt to voter email
    3. Display: "Receipt emailed to your address"

UI/UX Details:
  ✓ Large, clear text: Receipt ID in 50pt monospace font
  ✓ QR code: Encode receipt ID for easy verification (post-election)
  ✓ Protective message: "This receipt proves your vote was recorded, not what you voted for"
  ✓ Privacy message: "No one else can verify which candidate you voted for"
  ✓ No video/photo: Receipt text only (no candidate information displayed)
  ✓ Exit timeout: Auto-return to login screen after 5 minutes
  ✓ Large DONE button: Return to start

Receipt Verification (Post-Election Only):
  After election period ends, voters can verify at:
    GET /api/v1/public/verify-receipt?receipt_id=SHA256HASH&receipt_pin=1234
  
  Response:
    { "found": true, "counted": true }
  
  This proves their vote was recorded, WITHOUT revealing vote content.
```

---

## 5. OFFLINE CAPABILITY & VOTE QUEUING

### Purpose
Allow voting even if network is temporarily unavailable; queue votes for later submission.

### Implementation

```
Interface: OfflineQueue
  Methods:
    - Enqueue(vote: EncryptedVote): void
    - Dequeue(): EncryptedVote | null
    - GetQueueSize(): number
    - ClearQueue(): void
    - PersistQueue(): void (save to disk)
    - RestoreQueue(): EncryptedVote[](load from disk)

Function: handleNetworkError(error: Error): void
  Logic:
    1. Check if error is due to network (no response, timeout)
    2. If offline:
       a. Display: "Network unavailable. Your vote is being saved locally."
       b. Enqueue encrypted vote to local storage
       c. Show receipt (with offline indicator)
       d. Display: "Your vote will be submitted when network returns"
    
    3. If network returns:
       a. Automatically dequeue + submit batched votes
       b. Track submission status: submitted / pending
       c. Display: "Queued votes submitted successfully"

Storage: IndexedDB (or localStorage if device has small storage)
  Table: pending_votes
  Columns:
    - vote_id (unique)
    - encrypted_vote (base64)
    - nonce (base64)
    - blind_signature (base64)
    - timestamp_created
    - status (pending / submitted / failed)

Retry Logic:
  if submission fails:
    1. Wait 10 seconds
    2. Retry (up to 3 times)
    3. If still fails: log error, keep in queue
    4. Continue retrying at intervals (10s, 30s, 60s, 5min, 10min)

Network Detection:
  - Use navigator.onLine API (not reliable, fallback method)
  - Detect via failed fetch to /health/live endpoint (more reliable)
  - When online status changes: attempt to flush queue
```

---

## 6. ACCESSIBILITY COMPLIANCE (WCAG 2.1 Level AA)

### Required Features

```
1. Color Contrast
  - Normal text: 4.5:1 ratio (dark on light)
  - Large text (18pt+): 3:1 ratio
  - Interactive elements: 3:1 ratio
  - Test: Use axe DevTools browser extension

2. Keyboard Navigation
  - All interactive elements accessible via Tab key
  - Focus visible (outline or highlight)
  - No keyboard trap (can Tab away from all elements)
  - Enter/Space activates buttons
  - Arrow keys navigate lists

3. Screen Reader Support
  - All images have alt text
  - Form labels associated with inputs
  - Live regions announce changes (ARIA live)
  - Landmarks for site structure (header, main, footer)
  - Semantic HTML (<button> not <div onclick>)
  - Skip links to bypass repetitive content

4. Text Alternatives
  - Captions for any audio/video
  - Audio ballot (text-to-speech) for all instructions
  - Descriptions for graphs/charts

5. Responsive Design
  - Touch targets minimum 44x44px
  - Adjustable text size (up to 200%)
  - Landscape + portrait orientation support
  - Works on different screen sizes (kiosk displays, mobile)

Implementation: accessibility.module.tsx
  - Global styles for WCAG compliance
  - useA11y hook for focus management
  - AccessibilityContext for user preferences (high contrast, font size, audio)

Test: Automated + Manual
  - Automated: axe, Lighthouse, WAVE
  - Manual: Screen reader testing (NVDA on Windows, VoiceOver on iOS)
  - User testing: Blind voters, motor-impaired voters
```

---

## 7. AUTHENTICATION & SESSION MANAGEMENT

### Security Measures

```
Threat 1: Session Hijacking
  Mitigation:
    - Use HTTPS only (TLS 1.3)
    - Store session token in httpOnly cookie (not localStorage)
    - Implement CSRF tokens for state-changing requests
    - Auto-logout after 5 minutes of inactivity

Threat 2: Man-in-the-Middle (MITM)
  Mitigation:
    - Certificate pinning: Hardcode backend certificate hash
    - Verify server certificate chain during TLS handshake
    - No fallback to HTTP

Threat 3: Malware on Kiosk
  Mitigation:
    - Run kiosk in restricted environment (Chromebook or hardened Linux)
    - Boot from read-only media (USB drive with signed image)
    - Disable USB ports except one (for admin use)
    - Prevent process inspection (kiosk application monitored by kernel)

Threat 4: Side-Channel Timing Attacks
  Mitigation:
    - All crypto operations use constant-time functions
    - Blind signature operations don't leak timing info about voter identity
    - AES-GCM is hardware-accelerated (timing-resistant)
```

---

## 8. PHASE 3 TRACK B TEST SUITE

### Component Tests

```
LoginScreen Tests:
  TestEPICValidation
    - Valid EPIC number accepted
    - Invalid format rejected
    - Expected: Success / Error message

  TestPhotoComparison
    - Voter photo matches EPIC photo (ML model)
    - Voter photo doesn't match (< 95% similarity)
    - Expected: Pass / Fail with message

  TestBiometricCapture
    - Fingerprint captured successfully
    - Fingerprint hash computed correctly
    - Expected: BiometricData with fingerprint_hash

  TestLivenessDetection
    - Real face with movement: Pass (score > 0.85)
    - Printed photo (no movement): Fail (score < 0.85)
    - Video replay: Fail (texture analysis detects)
    - Expected: Pass / Fail status

  TestBlindSignatureGeneration
    - Generate blind request (m' = message * r)
    - Send to backend
    - Receive blind signature (σ')
    - Unbind: σ = σ' * r^(-1)
    - Verify: Validate(σ, message)
    - Expected: Valid signature on unblinded message
```

### Integration Tests

```
TestEndToEndVotingJourney
  1. Login with valid voter data
  2. Select candidate from ballot
  3. Confirm vote
  4. Encrypt vote locally (check ciphertext != plaintext)
  5. Submit encrypted vote
  6. Receive receipt ID
  Expected: All steps succeed, receipt displayed

TestOfflineVoting
  1. Simulate network unavailable
  2. Attempt to vote (login → ballot → submit)
  3. Expected: Vote queued locally
  4. Restore network
  5. Expected: Queued vote automatically submitted
  6. Expected: Receipt displayed

TestAccessibilityFullUserJourney
  1. Enable high contrast mode
  2. Enable large font (200%)
  3. Enable audio ballot
  4. Navigate entirely via keyboard (no mouse)
  5. Use screen reader
  Expected: All elements accessible, no keyboard traps

TestConcurrentVoting (10 simultaneous voters)
  1. 10 instances of browser/app open
  2. All attempt to vote simultaneously
  3. Expected: No race conditions, all succeed
  4. Expected: Backend correctly deduplicates
```

### E2E Tests (End-to-End)

```
TestFullGovialKioskSimulation
  1. Start kiosk application
  2. 100 voters vote in sequence
  3. Measure:
     - Auth latency: p50, p95, p99
     - Vote submission latency
     - Total time per voter (login → receipt)
  Expected:
    - Auth: <500ms
    - Vote: <1000ms
    - Total: <2 seconds per voter
```

---

## 9. PHASE 3 TRACK B TECH STACK

### Frontend Technology Choices

```
Web Frontend (Kiosk Display):
  - Framework: React 18 (component reusability)
  - Language: TypeScript (type safety)
  - Styling: Tailwind CSS (responsive, accessible)
  - State management: Zustand (lightweight, no boilerplate)
  - HTTP client: axios + interceptors (retry logic, auth headers)
  - Cryptography: @noble/ciphers, @noble/hashes (client-side encryption)
  - Biometrics: Web Bluetooth API (for external fingerprint reader)
  - Build: Vite (fast dev server, fast bundling)
  - Testing: Vitest + React Testing Library

Desktop (Kiosk Application):
  - Framework: Electron (cross-platform desktop)
  - Frontend: React (same as web)
  - IPC: Electron IPC for system interactions
  - Device access: Access to local printers, biometric scanners
  - Deployment: Signed auto-update (delta-compression, signature verification)

Mobile (Remote Voting):
  - Framework: React Native (code reuse with web React)
  - Language: TypeScript
  - Platform: iOS + Android
  - Build: Expo or EAS Build (managed build service)
  - Offline: React Query + local persistence
  - Biometrics: react-native-biometrics (fingerprint, Face ID)

Why These Choices?
  ✓ React: Large ecosystem, accessible components available
  ✓ TypeScript: Catches crypto-related bugs at compile time
  ✓ Tailwind: Built-in accessibility utilities (color contrast, sizing)
  ✓ Electron: Easy kiosk mode deployment + hardware access
  ✓ Noble: Pure JS, no native dependencies (easy deployment)
```

---

## 10. CLIENT-SIDE CRYPTO LIBRARY (Duplicate of Phase 1 in JavaScript)

### Purpose
Client-side encryption: Voter's vote is encrypted before sending to backend.

### File: frontend/src/services/crypto.ts

```
Import: @noble/ciphers/aes, @noble/hashes/sha256

Function: EncryptVote(plaintext: string, sessionKey: Uint8Array): [ciphertext: string, nonce: string]
  Usage: Encrypt vote JSON before submission
  Implementation: AES-256-GCM (same as backend Phase 1)
  
  Code:
    import { aes } from '@noble/ciphers/aes';
    import { gcm } from '@noble/ciphers/modes';
    import { randomBytes } from '@noble/ciphers/crypto';
    
    export function encryptVote(plaintext: string, sessionKey: Uint8Array): [string, string] {
      const nonce = randomBytes(12);  // Generate random 12-byte nonce
      const cipher = gcm(aes, sessionKey);
      const plaintextBytes = new TextEncoder().encode(plaintext);
      const ciphertext = cipher.encrypt(nonce, plaintextBytes);
      
      // Return base64-encoded for JSON transmission
      return [
        Buffer.from(ciphertext).toString('base64'),
        Buffer.from(nonce).toString('base64')
      ];
    }

Function: DecryptVote(ciphertextB64: string, nonceB64: string, sessionKey: Uint8Array): string
  Usage: Local decryption for testing/verification
  Implementation: AES-256-GCM decryption
  
  Code:
    export function decryptVote(ciphertextB64: string, nonceB64: string, sessionKey: Uint8Array): string {
      const ciphertext = Buffer.from(ciphertextB64, 'base64');
      const nonce = Buffer.from(nonceB64, 'base64');
      const cipher = gcm(aes, sessionKey);
      const plaintext = cipher.decrypt(nonce, ciphertext);
      
      return Buffer.from(plaintext).toString('utf-8');
    }

Function: ComputeSHA256(data: string | Uint8Array): string
  Usage: Hash photo, biometric data, identity token
  Implementation:
    import { sha256 } from '@noble/hashes/sha256';
    
    export function computeHash(data: string | Uint8Array): string {
      const hash = sha256(data);
      return Buffer.from(hash).toString('hex');
    }

Function: GenerateBlindRequest(message: Uint8Array): {
  originalMessage: Uint8Array,
  blindedMessage: Uint8Array,
  blindingFactor: bigint
}
  Usage: Create blind request for authentication
  Implementation: Schnorr-style blinding
  
  Code:
    export function generateBlindRequest(message: Uint8Array): BlindRequest {
      // Generate random blinding factor (256-bit)
      const r = randomBytes(32).toBigInt();
      
      // Compute m' = message * r
      const messageInt = new Uint8Array(message).toBigInt();
      const blindedMessage = (messageInt * r) % PRIME_P;  // mod prime for RSA
      
      return {
        originalMessage: message,
        blindedMessage: bigintToBytes(blindedMessage),
        blindingFactor: r
      };
    }

Function: UnblindSignature(blindedSignature: Uint8Array, blindingFactor: bigint): Uint8Array
  Usage: Unbind HSM signature received from backend
  Implementation:
    export function unblindSignature(blindedSignature: Uint8Array, blindingFactor: bigint): Uint8Array {
      // σ = σ' * r^(-1) mod p
      const sigma_prime = bytesToBigint(blindedSignature);
      const r_inverse = modInverse(blindingFactor, PRIME_P);
      const sigma = (sigma_prime * r_inverse) % PRIME_P;
      
      return bigintToBytes(sigma);
    }

Utility: HKDFDeriveKey(masterKey: Uint8Array, salt: string): Uint8Array
  Usage: Derive session key from master key (if kiosk provides master key)
  Implementation:
    export function hkdfDeriveKey(masterKey: Uint8Array, salt: string): Uint8Array {
      import { hkdf } from '@noble/hashes/hkdf';
      import { sha256 } from '@noble/hashes/sha256';
      
      const key = hkdf(sha256, masterKey, Buffer.from(salt), info = "voting-session", length = 32);
      return key;
    }
```

---

## 11. API INTEGRATION (frontend/src/services/api.ts)

### HTTP Client Configuration

```
Import: axios, AxiosInstance

Initialization:
  const API_ENDPOINT = process.env.REACT_APP_API_ENDPOINT || "https://voting-backend:8080";
  
  const apiClient = axios.create({
    baseURL: API_ENDPOINT,
    timeout: 30000,
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "VotingKiosk/1.0"
    }
  });
  
  // Certificate pinning for production
  if (process.env.NODE_ENV === "production") {
    apiClient.defaults.httpsAgent = new https.Agent({
      ca: [BACKEND_CA_CERT],  // Hardcoded CA certificate
    });
  }

Interceptors:
  1. Request Interceptor:
     - Add Authorization header (if session token available)
     - Log request (no sensitive data)
     - Add request ID for tracing
  
  2. Response Interceptor:
     - Handle 401 (session expired) → redirect to login
     - Handle 503 (backend down) → trigger offline mode
     - Handle network errors → trigger offline queue

Error Handling:
  const handleAPIError = (error: AxiosError) => {
    if (!error.response) {
      // Network error → offline mode
      return { offline: true, queued: true };
    }
    
    if (error.response.status === 401) {
      // Unauthorized → invalid voter
      return { error: "NOT_ELIGIBLE", message: error.response.data.error };
    }
    
    if (error.response.status === 403) {
      // Forbidden → fraud flagged
      return { error: "FRAUD_FLAGGED", message: "Contact magistrate" };
    }
    
    if (error.response.status === 500) {
      // Server error → tentative offline queue
      return { error: "SERVER_ERROR", queued: true };
    }
  };
```

### API Calls

```
Function: authenticateVoter(blindRequest: BlindRequest): Promise<AuthResponse>
  POST /api/v1/auth/verify
  
  Returns:
    {
      status: "VERIFIED" | "REJECTED" | "FLAGGED",
      blind_signature_blinded?: string (base64),
      message?: string
    }

Function: submitVote(encryptedVote: EncryptedVote): Promise<VoteResponse>
  POST /api/v1/votes/submit
  
  Payload:
    {
      vote_encrypted: string (base64),
      nonce: string (base64),
      blind_signature: string (base64),
      kiosk_id: string (UUID),
      timestamp_cast: ISO8601,
      receipt_pin?: string
    }
  
  Returns:
    {
      status: "RECORDED",
      vote_id: string (UUID),
      receipt_id: string (SHA256),
      block_hash?: string
    }

Function: verifyReceipt(receiptID: string, receiptPIN: string): Promise<ReceiptVerification>
  GET /api/v1/public/verify-receipt?receipt_id=XXX&receipt_pin=XXX
  
  Returns:
    {
      found: boolean,
      counted?: boolean
    }
```

---

## 12. PHASE 3 TRACK B DEPLOYMENT

### Kiosk Deployment (Electron)

```
Build and Package:
  npm run build:electron
  
  Output:
    - Windows: voting-kiosk-1.0.0-installer.exe
    - Linux: voting-kiosk-1.0.0.AppImage
  
  Deployment:
    1. Create bootable USB stick with Linux (Ubuntu Server 22.04)
    2. Preinstall Electron app from USB
    3. Configure kiosk mode:
       - Autostart voting-kiosk on boot
       - Disable Ctrl+Alt+Del, Alt+F4, etc.
       - Lock down user account (read-only root directory)
       - Disable USB ports (except admin port)
    4. Deploy to polling booths
    5. Run health check: /health/ready endpoint
```

### Mobile Deployment (React Native)

```
Build and Release:
  iOS:
    npm run build:ios
    → Upload to TestFlight for beta testing
    → Submit to Apple App Store for review
  
  Android:
    npm run build:android
    → Upload to Play Store for beta testing
    → Submit to Google Play Store for review
  
  Deployment:
    - Make app available to voters (national rollout)
    - Voters download from app store
    - App auto-updates via Expo/App Store
```

---

## 13. PHASE 3 TRACK B FILE STRUCTURE & SETUP

```
Initial Setup (React + Electron + React Native):

frontend/
├── web/
│   ├── public/
│   │   ├── index.html
│   │   └── favicon.ico
│   ├── src/
│   │   ├── components/
│   │   │   ├── LoginScreen.tsx (150 lines)
│   │   │   ├── BallotScreen.tsx (200 lines)
│   │   │   ├── ReviewScreen.tsx (100 lines)
│   │   │   ├── ReceiptScreen.tsx (100 lines)
│   │   │   └── AccessibilityOptions.tsx (80 lines)
│   │   ├── services/
│   │   │   ├── api.ts (150 lines)
│   │   │   ├── crypto.ts (200 lines, client-side AES-256-GCM)
│   │   │   ├── blindSignature.ts (100 lines)
│   │   │   └── offline.ts (120 lines)
│   │   ├── hooks/
│   │   │   ├── useBlindSignature.ts (80 lines)
│   │   │   ├── useVoterAuth.ts (100 lines)
│   │   │   └── useOfflineQueue.ts (90 lines)
│   │   ├── pages/
│   │   │   ├── VotingJourney.tsx (50 lines, orchestrates screens)
│   │   │   └── AccessibilityMode.tsx (60 lines)
│   │   ├── App.tsx (40 lines)
│   │   └── index.tsx (20 lines)
│   ├── vitest.config.ts
│   ├── tailwind.config.js
│   ├── package.json
│   └── tsconfig.json
│
├── electron/
│   ├── main.ts (100 lines, Electron main process)
│   ├── preload.ts (50 lines, IPC bridge)
│   └── BUILD_FOR_KIOSK.md
│
├── mobile/
│   ├── App.tsx (80 lines, React Native entry)
│   ├── screens/ (same components as web, adapted for mobile)
│   ├── package.json
│   └── app.json
│
├── shared/
│   ├── types.ts (100 lines, TypeScript interfaces)
│   ├── constants.ts (50 lines)
│   └── utils.ts (50 lines)
│
└── tests/
    ├── e2e/
    │   ├── voting_journey.spec.ts (200 lines)
    │   └── offline_voting.spec.ts (150 lines)
    └── unit/
        ├── crypto.test.ts (150 lines)
        └── api.test.ts (100 lines)
```

---

## 14. TRACK B: INTEGRATION WITH PHASE 2 API

### Dependency on Phase 2 API Contracts

**CRITICAL:** Track B frontend CANNOT start development until Phase 2 backend defines these contracts:

```
Contract 1: POST /api/v1/auth/verify
  Request format: JSON with specific field names (aadhaar_vid, photo_hash, etc.)
  Response format: JSON with fields (status, blind_signature_blinded, etc.)
  Error codes: 200, 400, 401, 403, 500 with specific error messages

Contract 2: POST /api/v1/votes/submit
  Request format: JSON with (vote_encrypted, nonce, blind_signature, etc.)
  Response format: JSON with (status, vote_id, receipt_id, etc.)
  Error codes: 201, 400, 500

Contract 3: GET /api/v1/public/verify-receipt
  Query params: receipt_id, receipt_pin
  Response format: JSON with (found, counted)
  Error codes: 200, 404, 500
```

**Status:** Phase 2 should finalize these contracts BEFORE Track B frontend development begins.

---

## 15. PHASE 3 COMPLETION CRITERIA

### Track A (Persistence): COMPLETE when
- ✅ Connection pool implemented, tested, 50%+ latency reduction
- ✅ Query optimizer provides slow query analysis
- ✅ Multi-layer cache (L1/L2/L3) reduces DB load by 70%+
- ✅ Batch operations working for 1M+ voter imports
- ✅ Migration system initialized, all 7 migrations applied
- ✅ Health checks passing (/health/live, /health/ready)
- ✅ Code coverage ≥ 80%
- ✅ Load test: 1000 votes/min sustained without timeout

### Track B (Frontend): COMPLETE when
- ✅ All 4 screens implemented (login, ballot, review, receipt)
- ✅ Client-side vote encryption working (AES-256-GCM)
- ✅ Blind signature protocol implemented (client-side)
- ✅ Offline capability with vote queuing functional
- ✅ Accessibility compliance verified (WCAG 2.1 Level AA)
- ✅ E2E tests pass (100 concurrent voters)
- ✅ Electron kiosk app builds and runs
- ✅ React Native mobile app builds for iOS + Android
- ✅ All API integrations tested against Phase 2 backend

---

## 16. PARALLEL EXECUTION NOTES

### How Tracks Can Execute in Parallel

**Track A (Backend Infrastructure) Parallelism:**
- Connection pooling: Independent, can start immediately
- Query optimization: Depends on Phase 2 schema (known from Phase 0)
- Caching: Depends on Phase 2 service layer (mock if needed)
- Migrations: Can create incremental migration files (004, 005, 006, 007)

**Track B (Frontend) Parallelism:**
- Component development: Can use mock API (no Phase 2 dependency)
- Crypto library: Already have Phase 1 Go implementation, port to TypeScript
- Tests: Write against mock API, then swap real API when ready
- Accessibility: Can be tested with screen readers independently

**Sync Points:**
1. Day 3: Phase 2 publishes API contract → Track B implements real API client
2. Day 7: Phase 2 API becomes available (local or staging) → Track B runs integration tests
3. Day 14: Both tracks ready for combined testing

---

## CRITICAL REMINDERS

### What NOT to Do in Phase 3

❌ **Do NOT** change database schemas from Phase 2 without Phase 2 team approval
❌ **Do NOT** add new fields to API responses without updating frontend
❌ **Do NOT** encrypt on-backend + encrypt on-client (double encryption) — frontend only
❌ **Do NOT** store voter identity in frontend code
❌ **Do NOT** log vote content or voter identity to console
❌ **Do NOT** make API calls without error handling + offline fallback
❌ **Do NOT** commit secrets (API keys) to repository

### What MUST Be Done

✅ **DO** implement certificate pinning for production backend communication
✅ **DO** implement auto-logout after 5 minutes of inactivity
✅ **DO**  ensure all touch targets minimum 44x44px (kiosk USAability)
✅ **DO** test offline mode with network unavailable
✅ **DO** implement retry logic with exponential backoff (3 retries, cap 5 min)
✅ **DO** verify all votes encrypted before leaving kiosk
✅ **DO** delete blinding factors after use (no forensic recovery possible)
✅ **DO** validate Phase 2 API responses (never trust server output)

---

This Phase 3 guide enables parallel implementation of both infrastructure (Track A) and frontend (Track B) with clear integration points to Phase 2. Both tracks can proceed simultaneously with minimal blocking dependencies.
