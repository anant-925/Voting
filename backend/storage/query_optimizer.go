package storage

import (
	"context"
	"database/sql"
	"fmt"
	"regexp"
	"strings"
	"sync"
	"time"
)

// QueryOptimizer analyzes queries and suggests optimizations
type QueryOptimizer struct {
	pool             *ConnectionPool
	slowQueryLog     chan SlowQueryEvent
	queryPlans       map[string]QueryPlan
	plansMutex       sync.RWMutex
	slowQueryStats   map[string]SlowQueryStats
	statsLock        sync.RWMutex
	slowQueryTimeout time.Duration
}

// QueryPlan contains EXPLAIN ANALYZE output and recommendations
type QueryPlan struct {
	Query                string
	Plan                 string // EXPLAIN output
	ExecutionTime        time.Duration
	RowsEstimated        int
	RowsActual           int
	ScanType             string // Sequential Scan, Index Scan, etc.
	SuggestionForImprov  string
	HasSequentialScan    bool
	HasMissingIndex      bool
	RecommendedIndexSQL  string
	Analyzed             time.Time
}

// SlowQueryEvent represents a query that exceeded the threshold
type SlowQueryEvent struct {
	Query          string
	ExecutionTime  time.Duration
	Threshold      time.Duration
	Timestamp      time.Time
	StackTrace     string
	ImpactEstimate string // HIGH, MEDIUM, LOW
}

// SlowQueryStats aggregates statistics for a query
type SlowQueryStats struct {
	Query           string
	Count           int
	TotalTime       time.Duration
	AverageTime     time.Duration
	MaxTime         time.Duration
	MinTime         time.Duration
	LastOccurrence  time.Time
	Suggestion      string
}

// NewQueryOptimizer creates a new query optimizer
func NewQueryOptimizer(pool *ConnectionPool, slowQueryTimeout time.Duration) *QueryOptimizer {
	if slowQueryTimeout == 0 {
		slowQueryTimeout = 100 * time.Millisecond
	}

	optimizer := &QueryOptimizer{
		pool:             pool,
		slowQueryLog:     make(chan SlowQueryEvent, 1000),
		queryPlans:       make(map[string]QueryPlan),
		slowQueryStats:   make(map[string]SlowQueryStats),
		slowQueryTimeout: slowQueryTimeout,
	}

	// Start slow query aggregator goroutine
	go optimizer.slowQueryAggregator()

	return optimizer
}

// AnalyzeQuery runs EXPLAIN ANALYZE on a query and returns optimization suggestions
func (qo *QueryOptimizer) AnalyzeQuery(ctx context.Context, query string, args ...interface{}) (*QueryPlan, error) {
	conn, err := qo.pool.Acquire(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to acquire connection: %w", err)
	}
	defer qo.pool.Release(conn)

	// Build EXPLAIN ANALYZE query
	explainQuery := "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + query

	startTime := time.Now()
	rows, err := conn.QueryContext(ctx, explainQuery, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to run EXPLAIN: %w", err)
	}
	defer rows.Close()
	executionTime := time.Since(startTime)

	// Parse JSON output (simplified - in production use json.Unmarshal)
	var planJSON string
	if !rows.Next() {
		return nil, fmt.Errorf("no EXPLAIN output")
	}
	err = rows.Scan(&planJSON)
	if err != nil {
		return nil, err
	}

	// Parse the plan for suggestions
	plan := &QueryPlan{
		Query:         query,
		Plan:          planJSON,
		ExecutionTime: executionTime,
		Analyzed:      time.Now(),
	}

	// Analyze for common issues
	plan.HasSequentialScan = strings.Contains(planJSON, "Seq Scan")
	plan.HasMissingIndex = plan.HasSequentialScan && plan.HasHighCardinality(query)
	plan.ScanType = plan.extractScanType(planJSON)

	// Extract row counts
	plan.RowsEstimated = plan.extractRowsEstimated(planJSON)
	plan.RowsActual = plan.extractRowsActual(planJSON)

	// Generate suggestions
	plan.SuggestionForImprov = plan.suggestOptimizations(query)
	if plan.HasMissingIndex {
		plan.RecommendedIndexSQL = plan.generateIndexSQL(query)
	}

	// Cache the plan
	qo.plansMutex.Lock()
	qo.queryPlans[hashQuery(query)] = *plan
	qo.plansMutex.Unlock()

	// If slow, record it
	if executionTime > qo.slowQueryTimeout {
		qo.recordSlowQuery(query, executionTime)
	}

	return plan, nil
}

// SuggestIndexes analyzes common queries and recommends indexes
func (qo *QueryOptimizer) SuggestIndexes(ctx context.Context) []IndexSuggestion {
	suggestions := []IndexSuggestion{}

	// Pre-defined common query patterns and their suggested indexes
	commonQueries := map[string]IndexSuggestion{
		"epic_number": {
			TableName:      "voter_roll",
			ColumnName:     "epic_number",
			IndexName:      "idx_voter_roll_epic",
			SQL:            "CREATE INDEX IF NOT EXISTS idx_voter_roll_epic ON voter_roll(epic_number);",
			EstimatedGain:  "90%+ speedup for epic lookup queries",
			Priority:       "CRITICAL",
		},
		"aadhaar_vid_token": {
			TableName:      "voter_roll",
			ColumnName:     "aadhaar_vid_token",
			IndexName:      "idx_voter_roll_aadhaar",
			SQL:            "CREATE INDEX IF NOT EXISTS idx_voter_roll_aadhaar ON voter_roll(aadhaar_vid_token);",
			EstimatedGain:  "90%+ speedup for Aadhaar lookup",
			Priority:       "CRITICAL",
		},
		"vote_signature_hash": {
			TableName:      "votes",
			ColumnName:     "vote_signature_hash",
			IndexName:      "idx_votes_sig_hash",
			SQL:            "CREATE UNIQUE INDEX IF NOT EXISTS idx_votes_sig_hash ON votes(vote_signature_hash);",
			EstimatedGain:  "100x+ speedup for deduplication checks",
			Priority:       "CRITICAL",
		},
		"kiosk_timestamp": {
			TableName:      "votes",
			ColumnName:     "kiosk_id, timestamp_cast",
			IndexName:      "idx_votes_kiosk_time",
			SQL:            "CREATE INDEX IF NOT EXISTS idx_votes_kiosk_time ON votes(kiosk_id, timestamp_cast DESC);",
			EstimatedGain:  "50%+ speedup for kiosk report queries",
			Priority:       "HIGH",
		},
		"nullification_hash": {
			TableName:      "nullification_ledger",
			ColumnName:     "signature_hash",
			IndexName:      "idx_nullification_hash",
			SQL:            "CREATE UNIQUE INDEX IF NOT EXISTS idx_nullification_hash ON nullification_ledger(signature_hash);",
			EstimatedGain:  "100x+ speedup for dedup checks",
			Priority:       "CRITICAL",
		},
		"status_booth": {
			TableName:      "voter_roll",
			ColumnName:     "status, booth_id",
			IndexName:      "idx_voter_status_booth",
			SQL:            "CREATE INDEX IF NOT EXISTS idx_voter_status_booth ON voter_roll(status, booth_id);",
			EstimatedGain:  "75%+ speedup for status + booth queries",
			Priority:       "HIGH",
		},
	}

	// Check which indexes exist
	conn, err := qo.pool.Acquire(ctx)
	if err == nil {
		defer qo.pool.Release(conn)

		// Query PostgreSQL for existing indexes
		existingIndexes := qo.getExistingIndexes(ctx, conn)

		// Recommend missing indexes
		for _, suggestion := range commonQueries {
			if !existingIndexes[suggestion.IndexName] {
				suggestions = append(suggestions, suggestion)
			}
		}
	}

	return suggestions
}

// RecordSlowQuery logs a slow query and aggregates stats
func (qo *QueryOptimizer) recordSlowQuery(query string, duration time.Duration) {
	event := SlowQueryEvent{
		Query:         query,
		ExecutionTime: duration,
		Threshold:     qo.slowQueryTimeout,
		Timestamp:     time.Now(),
	}

	// Estimate impact based on frequency/duration
	if duration > 1*time.Second {
		event.ImpactEstimate = "HIGH"
	} else if duration > 500*time.Millisecond {
		event.ImpactEstimate = "MEDIUM"
	} else {
		event.ImpactEstimate = "LOW"
	}

	select {
	case qo.slowQueryLog <- event:
	default:
		// Channel full, drop oldest message (non-blocking)
	}

	// Update stats
	qo.statsLock.Lock()
	defer qo.statsLock.Unlock()

	normalized := normalizeQuery(query)
	stats := qo.slowQueryStats[normalized]
	stats.Query = normalized
	stats.Count++
	stats.TotalTime += duration
	stats.AverageTime = stats.TotalTime / time.Duration(stats.Count)
	if stats.MaxTime == 0 || duration > stats.MaxTime {
		stats.MaxTime = duration
	}
	if stats.MinTime == 0 || duration < stats.MinTime {
		stats.MinTime = duration
	}
	stats.LastOccurrence = time.Now()
	qo.slowQueryStats[normalized] = stats
}

// slowQueryAggregator aggregates and logs slow query statistics
func (qo *QueryOptimizer) slowQueryAggregator() {
	ticker := time.NewTicker(1 * time.Hour)
	defer ticker.Stop()

	for range ticker.C {
		qo.statsLock.RLock()
		if len(qo.slowQueryStats) > 0 {
			// Log summary (in production, integrate with logging service)
			// fmt.Printf("Slow Queries (last hour): %d queries exceeded threshold\n", len(qo.slowQueryStats))
			// for _, stats := range qo.slowQueryStats {
			//     fmt.Printf("  %s: %d occurrences, avg %.2fms\n", stats.Query[:50], stats.Count, stats.AverageTime.Seconds()*1000)
			// }
		}
		qo.statsLock.RUnlock()
	}
}

// GetSlowQueryStats returns slow query statistics
func (qo *QueryOptimizer) GetSlowQueryStats() map[string]SlowQueryStats {
	qo.statsLock.RLock()
	defer qo.statsLock.RUnlock()

	// Return a copy
	copy := make(map[string]SlowQueryStats)
	for k, v := range qo.slowQueryStats {
		copy[k] = v
	}
	return copy
}

// Helper functions

// extractScanType identifies the type of scan (Sequential, Index, etc.)
func (p *QueryPlan) extractScanType(planJSON string) string {
	if strings.Contains(planJSON, "Seq Scan") {
		return "Sequential Scan"
	} else if strings.Contains(planJSON, "Index Scan") {
		return "Index Scan"
	} else if strings.Contains(planJSON, "Index Only Scan") {
		return "Index Only Scan"
	} else if strings.Contains(planJSON, "Bitmap Index Scan") {
		return "Bitmap Index Scan"
	}
	return "Unknown"
}

// extractRowsEstimated extracts estimated rows from plan
func (p *QueryPlan) extractRowsEstimated(planJSON string) int {
	// Simplified extraction - in production use proper JSON parsing
	re := regexp.MustCompile(`"Plan Rows": (\d+)`)
	matches := re.FindStringSubmatch(planJSON)
	if len(matches) > 1 {
		fmt.Sscanf(matches[1], "%d", &p.RowsEstimated)
	}
	return p.RowsEstimated
}

// extractRowsActual extracts actual rows from plan
func (p *QueryPlan) extractRowsActual(planJSON string) int {
	re := regexp.MustCompile(`"Actual Rows": (\d+)`)
	matches := re.FindStringSubmatch(planJSON)
	if len(matches) > 1 {
		fmt.Sscanf(matches[1], "%d", &p.RowsActual)
	}
	return p.RowsActual
}

// HasHighCardinality checks if column likely has high cardinality (many distinct values)
func (p *QueryPlan) HasHighCardinality(query string) bool {
	// Heuristic: columns with high cardinality benefit from indexes
	highCardinalityPatterns := []string{"epic_number", "aadhaar_vid_token", "voter_id", "vote_id", "signature_hash", "receipt_id"}
	for _, pattern := range highCardinalityPatterns {
		if strings.Contains(strings.ToLower(query), strings.ToLower(pattern)) {
			return true
		}
	}
	return false
}

// suggestOptimizations generates optimization suggestions
func (p *QueryPlan) suggestOptimizations(query string) string {
	suggestions := []string{}

	if p.HasSequentialScan {
		suggestions = append(suggestions, "Add index to avoid sequential scan")
	}

	if p.RowsEstimated > 0 && p.RowsActual > 0 {
		ratio := float64(p.RowsEstimated) / float64(p.RowsActual)
		if ratio > 10 || ratio < 0.1 {
			suggestions = append(suggestions, "Row estimate significantly different from actual (consider ANALYZE)")
		}
	}

	if strings.Contains(p.ScanType, "Sequential Scan") && p.RowsEstimated > 1000 {
		suggestions = append(suggestions, "Large sequential scan detected - high CPU cost")
	}

	if len(suggestions) == 0 {
		return "No obvious optimizations"
	}

	return strings.Join(suggestions, "; ")
}

// generateIndexSQL generates CREATE INDEX statement for the query
func (p *QueryPlan) generateIndexSQL(query string) string {
	// Extract table name and column
	lowerQuery := strings.ToLower(query)

	if strings.Contains(lowerQuery, "epic_number") && strings.Contains(lowerQuery, "voter_roll") {
		return "CREATE INDEX idx_voter_epic ON voter_roll(epic_number);"
	} else if strings.Contains(lowerQuery, "aadhaar_vid_token") && strings.Contains(lowerQuery, "voter_roll") {
		return "CREATE INDEX idx_voter_aadhaar ON voter_roll(aadhaar_vid_token);"
	} else if strings.Contains(lowerQuery, "vote_signature_hash") && strings.Contains(lowerQuery, "votes") {
		return "CREATE UNIQUE INDEX idx_votes_sig ON votes(vote_signature_hash);"
	} else if strings.Contains(lowerQuery, "signature_hash") && strings.Contains(lowerQuery, "nullification_ledger") {
		return "CREATE UNIQUE INDEX idx_nullification_sig ON nullification_ledger(signature_hash);"
	}

	return "-- Unable to suggest index for this query"
}

// getExistingIndexes queries PostgreSQL for existing indexes
func (qo *QueryOptimizer) getExistingIndexes(ctx context.Context, conn *sql.Conn) map[string]bool {
	indexes := make(map[string]bool)

	query := `
	SELECT indexname FROM pg_indexes
	WHERE schemaname = 'public'
	`

	rows, err := conn.QueryContext(ctx, query)
	if err != nil {
		return indexes
	}
	defer rows.Close()

	for rows.Next() {
		var indexName string
		if err := rows.Scan(&indexName); err == nil {
			indexes[indexName] = true
		}
	}

	return indexes
}

// IndexSuggestion contains recommendation for a new index
type IndexSuggestion struct {
	TableName      string
	ColumnName     string
	IndexName      string
	SQL            string
	EstimatedGain  string
	Priority       string // CRITICAL, HIGH, MEDIUM
}

// Helper utility functions

// hashQuery creates a hash key for caching query plans
func hashQuery(query string) string {
	return normalizeQuery(query)
}

// normalizeQuery removes variable parts of query for grouping
func normalizeQuery(query string) string {
	// Remove string literals and numbers
	normalized := regexp.MustCompile(`'[^']*'`).ReplaceAllString(query, "'...'")
	normalized = regexp.MustCompile(`\$\d+`).ReplaceAllString(normalized, "$N")
	return strings.TrimSpace(normalized)
}
