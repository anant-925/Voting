package storage

import (
	"context"
	"database/sql"
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

// ConnectionPool manages reusable database connections with health checking
type ConnectionPool struct {
	config             ConnectionPoolConfig
	connections        chan *sql.Conn
	db                 *sql.DB
	activeConnections  int32
	totalAcquired      int64
	totalReleased      int64
	preparedStatements map[string]*sql.Stmt
	mu                 sync.RWMutex
	closed             bool
	cancelHealthCheck  context.CancelFunc
}

// ConnectionPoolConfig defines pool behavior
type ConnectionPoolConfig struct {
	MaxConnections      int           // Max concurrent connections
	MinConnections      int           // Min warm connections to maintain
	MaxIdleTime         time.Duration // Close idle connections after this duration
	ConnectionTimeout   time.Duration // Timeout for acquiring a connection
	QueryTimeout        time.Duration // Default timeout for queries
	AcquireRetry        int           // Number of retries for acquisition
	HealthCheckInterval time.Duration // How often to check connection health
}

// PoolStats captures pool performance metrics
type PoolStats struct {
	ActiveConnections int32
	IdleConnections   int
	TotalAcquired     int64
	TotalReleased     int64
	PoolSize          int
	AverageAcquireMs  float64
	P99AcquireMs      float64
}

// NewConnectionPool creates and initializes a connection pool
func NewConnectionPool(dsn string, config ConnectionPoolConfig) (*ConnectionPool, error) {
	// Validate config
	if config.MaxConnections == 0 {
		config.MaxConnections = 50
	}
	if config.MinConnections == 0 {
		config.MinConnections = 10
	}
	if config.MaxIdleTime == 0 {
		config.MaxIdleTime = 30 * time.Second
	}
	if config.ConnectionTimeout == 0 {
		config.ConnectionTimeout = 5 * time.Second
	}
	if config.QueryTimeout == 0 {
		config.QueryTimeout = 30 * time.Second
	}
	if config.HealthCheckInterval == 0 {
		config.HealthCheckInterval = 30 * time.Second
	}

	// Open initial database connection
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		return nil, fmt.Errorf("failed to open database: %w", err)
	}

	// Test connection
	ctx, cancel := context.WithTimeout(context.Background(), config.ConnectionTimeout)
	err = db.PingContext(ctx)
	cancel()
	if err != nil {
		return nil, fmt.Errorf("failed to ping database: %w", err)
	}

	pool := &ConnectionPool{
		config:             config,
		connections:        make(chan *sql.Conn, config.MaxConnections),
		db:                 db,
		preparedStatements: make(map[string]*sql.Stmt),
	}

	// Pre-warm the pool with minimum connections
	ctx, cancel = context.WithTimeout(context.Background(), config.ConnectionTimeout*time.Duration(config.MinConnections))
	defer cancel()
	for i := 0; i < config.MinConnections; i++ {
		conn, err := db.Conn(ctx)
		if err != nil {
			return nil, fmt.Errorf("failed to create warm connection %d: %w", i, err)
		}
		pool.connections <- conn
		atomic.AddInt32(&pool.activeConnections, 1)
	}

	// Prepare common statements
	if err := pool.PrepareStatements(); err != nil {
		return nil, fmt.Errorf("failed to prepare statements: %w", err)
	}

	// Start background health check
	healthCtx, cancelHealth := context.WithCancel(context.Background())
	pool.cancelHealthCheck = cancelHealth
	go pool.healthCheck(healthCtx)

	return pool, nil
}

// Acquire gets a connection from the pool with retry logic
func (p *ConnectionPool) Acquire(ctx context.Context) (*sql.Conn, error) {
	p.mu.RLock()
	if p.closed {
		p.mu.RUnlock()
		return nil, fmt.Errorf("pool is closed")
	}
	p.mu.RUnlock()

	startTime := time.Now()

	// Try non-blocking receive first (fast path)
	select {
	case conn := <-p.connections:
		if conn != nil {
			atomic.AddInt64(&p.totalAcquired, 1)
			return conn, nil
		}
	default:
	}

	// If no idle connection available, create new one if under limit
	if atomic.LoadInt32(&p.activeConnections) < int32(p.config.MaxConnections) {
		conn, err := p.db.Conn(ctx)
		if err == nil {
			atomic.AddInt32(&p.activeConnections, 1)
			atomic.AddInt64(&p.totalAcquired, 1)
			return conn, nil
		}
	}

	// Wait for connection with timeout
	select {
	case conn := <-p.connections:
		if conn != nil {
			atomic.AddInt64(&p.totalAcquired, 1)
			_ = time.Since(startTime) // Log if needed
			return conn, nil
		}
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-time.After(p.config.ConnectionTimeout):
		return nil, fmt.Errorf("connection pool timeout after %v", p.config.ConnectionTimeout)
	}

	return nil, fmt.Errorf("failed to acquire connection")
}

// Release returns a connection to the pool
func (p *ConnectionPool) Release(conn *sql.Conn) error {
	if conn == nil {
		return nil
	}

	p.mu.RLock()
	if p.closed {
		p.mu.RUnlock()
		conn.Close()
		return nil
	}
	p.mu.RUnlock()

	// Verify connection is still healthy
	ctx, cancel := context.WithTimeout(context.Background(), 1*time.Second)
	err := conn.PingContext(ctx)
	cancel()

	if err != nil {
		// Connection is broken, close it and don't return to pool
		conn.Close()
		atomic.AddInt32(&p.activeConnections, -1)
		atomic.AddInt64(&p.totalReleased, 1)
		return err
	}

	// Try to return to pool
	select {
	case p.connections <- conn:
		atomic.AddInt64(&p.totalReleased, 1)
		return nil
	default:
		// Pool is full, close the connection
		conn.Close()
		atomic.AddInt32(&p.activeConnections, -1)
		atomic.AddInt64(&p.totalReleased, 1)
		return nil
	}
}

// PrepareStatements pre-compiles common queries
func (p *ConnectionPool) PrepareStatements() error {
	ctx, cancel := context.WithTimeout(context.Background(), p.config.ConnectionTimeout)
	defer cancel()

	// Get a temporary connection for preparation
	conn, err := p.db.Conn(ctx)
	if err != nil {
		return fmt.Errorf("failed to get connection for statement preparation: %w", err)
	}
	defer conn.Close()

	// List of common queries to prepare
	queries := map[string]string{
		"GetVoterByEPIC":          "SELECT voter_id, epic_number, aadhaar_vid_token, photo_hash, booth_id, status, age_group FROM voter_roll WHERE epic_number = $1",
		"GetVoterByAadhaarVID":    "SELECT voter_id, epic_number, aadhaar_vid_token, photo_hash, booth_id, status, age_group FROM voter_roll WHERE aadhaar_vid_token = $1",
		"GetVoterByID":            "SELECT voter_id, epic_number, aadhaar_vid_token, photo_hash, booth_id, status, age_group FROM voter_roll WHERE voter_id = $1",
		"InsertVote":              "INSERT INTO votes (vote_encrypted, vote_nonce, vote_signature_hash, kiosk_id, timestamp_cast, receipt_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING vote_id",
		"GetVote":                 "SELECT vote_id, vote_encrypted, vote_nonce, vote_signature_hash FROM votes WHERE vote_id = $1",
		"GetNullificationEntry":   "SELECT ledger_id, signature_hash, action FROM nullification_ledger WHERE signature_hash = $1",
		"InsertNullificationEntry": "INSERT INTO nullification_ledger (signature_hash, action, timestamp_utc, reason) VALUES ($1, $2, $3, $4) RETURNING ledger_id",
		"CountVotesByKiosk":       "SELECT COUNT(*) FROM votes WHERE kiosk_id = $1 AND timestamp_cast > $2",
	}

	// Prepare each statement
	for name, query := range queries {
		stmt, err := conn.PrepareContext(ctx, query)
		if err != nil {
			return fmt.Errorf("failed to prepare statement '%s': %w", name, err)
		}
		p.preparedStatements[name] = stmt
	}

	return nil
}

// GetPreparedStatement retrieves a prepared statement by name
func (p *ConnectionPool) GetPreparedStatement(name string) *sql.Stmt {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.preparedStatements[name]
}

// healthCheck periodically verifies connection health
func (p *ConnectionPool) healthCheck(ctx context.Context) {
	ticker := time.NewTicker(p.config.HealthCheckInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			p.performHealthCheck()
		}
	}
}

// performHealthCheck tests idle connections and replaces failed ones
func (p *ConnectionPool) performHealthCheck() {
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.closed {
		return
	}

	// Test a sample of idle connections
	healthyConns := make([]*sql.Conn, 0, p.config.MinConnections)
	testCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	for {
		select {
		case conn := <-p.connections:
			if conn != nil {
				if err := conn.PingContext(testCtx); err != nil {
					// Connection failed, close it
					conn.Close()
					atomic.AddInt32(&p.activeConnections, -1)
				} else {
					// Connection is healthy
					healthyConns = append(healthyConns, conn)
				}
			}
		default:
			// No more connections in channel
			goto ReturnConns
		}
	}

ReturnConns:
	// Return healthy connections to pool
	for _, conn := range healthyConns {
		select {
		case p.connections <- conn:
		default:
			conn.Close()
			atomic.AddInt32(&p.activeConnections, -1)
		}
	}

	// Create replacement connections if pool dropped below minimum
	currentSize := len(healthyConns)
	if currentSize < p.config.MinConnections {
		for i := currentSize; i < p.config.MinConnections; i++ {
			conn, err := p.db.Conn(context.Background())
			if err == nil {
				select {
				case p.connections <- conn:
					atomic.AddInt32(&p.activeConnections, 1)
				default:
					conn.Close()
				}
			}
		}
	}
}

// GetStats returns current pool statistics
func (p *ConnectionPool) GetStats() PoolStats {
	return PoolStats{
		ActiveConnections: atomic.LoadInt32(&p.activeConnections),
		IdleConnections:   len(p.connections),
		TotalAcquired:     atomic.LoadInt64(&p.totalAcquired),
		TotalReleased:     atomic.LoadInt64(&p.totalReleased),
		PoolSize:          p.config.MaxConnections,
	}
}

// Close shuts down the pool and closes all connections
func (p *ConnectionPool) Close() error {
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.closed {
		return nil
	}
	p.closed = true

	// Cancel health check
	if p.cancelHealthCheck != nil {
		p.cancelHealthCheck()
	}

	// Close all idle connections
	close(p.connections)
	for conn := range p.connections {
		if conn != nil {
			conn.Close()
		}
	}

	// Close prepared statements
	for _, stmt := range p.preparedStatements {
		stmt.Close()
	}

	// Close database connection
	return p.db.Close()
}
