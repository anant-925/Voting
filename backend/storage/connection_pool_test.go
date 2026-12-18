package storage

import (
	"context"
	"database/sql"
	"testing"
	"time"
)

// TestConnectionPoolAcquireRelease tests basic acquire/release cycle
func TestConnectionPoolAcquireRelease(t *testing.T) {
	// Note: This requires a running PostgreSQL instance
	// For CI/CD, use Docker container or skip if not available
	dsn := "postgres://user:password@localhost:5432/voting_test"

	config := ConnectionPoolConfig{
		MaxConnections:    5,
		MinConnections:    2,
		ConnectionTimeout: 2 * time.Second,
	}

	pool, err := NewConnectionPool(dsn, config)
	if err != nil {
		t.Skipf("Skipping test: %v (PostgreSQL not available)", err)
	}
	defer pool.Close()

	ctx := context.Background()

	// Acquire a connection
	conn, err := pool.Acquire(ctx)
	if err != nil {
		t.Fatalf("Failed to acquire connection: %v", err)
	}
	if conn == nil {
		t.Fatal("Acquired connection is nil")
	}

	stats := pool.GetStats()
	initialAcquired := stats.TotalAcquired

	// Release the connection
	err = pool.Release(conn)
	if err != nil {
		t.Fatalf("Failed to release connection: %v", err)
	}

	// Verify connection was counted
	stats = pool.GetStats()
	if stats.TotalAcquired != initialAcquired {
		t.Errorf("Expected %d acquisitions, got %d", initialAcquired, stats.TotalAcquired)
	}
}

// TestConnectionPoolMaxConnections verifies pool enforces max connections
func TestConnectionPoolMaxConnections(t *testing.T) {
	dsn := "postgres://user:password@localhost:5432/voting_test"

	config := ConnectionPoolConfig{
		MaxConnections:    3,
		MinConnections:    1,
		ConnectionTimeout: 500 * time.Millisecond, // Short timeout
	}

	pool, err := NewConnectionPool(dsn, config)
	if err != nil {
		t.Skipf("Skipping test: PostgreSQL not available")
	}
	defer pool.Close()

	ctx := context.Background()

	// Acquire max connections
	conns := make([]*sql.Conn, 0, config.MaxConnections)
	for i := 0; i < config.MaxConnections; i++ {
		conn, err := pool.Acquire(ctx)
		if err != nil {
			t.Fatalf("Failed to acquire connection %d: %v", i, err)
		}
		conns = append(conns, conn)
	}

	// Try to acquire one more - should timeout
	ctx2, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()

	_, err = pool.Acquire(ctx2)
	if err == nil {
		t.Error("Expected timeout error when exceeding max connections")
	}

	// Release all connections
	for _, conn := range conns {
		pool.Release(conn)
	}
}

// TestPreparedStatements verifies statements are prepared correctly
func TestPreparedStatements(t *testing.T) {
	dsn := "postgres://user:password@localhost:5432/voting_test"

	config := ConnectionPoolConfig{
		MaxConnections: 5,
		MinConnections: 1,
	}

	pool, err := NewConnectionPool(dsn, config)
	if err != nil {
		t.Skipf("Skipping test: PostgreSQL not available")
	}
	defer pool.Close()

	// Verify key statements are prepared
	expectedStatements := []string{
		"GetVoterByEPIC",
		"GetVoterByAadhaarVID",
		"InsertVote",
		"GetNullificationEntry",
		"InsertNullificationEntry",
	}

	for _, name := range expectedStatements {
		stmt := pool.GetPreparedStatement(name)
		if stmt == nil {
			t.Errorf("Expected statement '%s' to be prepared", name)
		}
	}
}

// TestConnectionPoolStats verifies metrics are accurate
func TestConnectionPoolStats(t *testing.T) {
	dsn := "postgres://user:password@localhost:5432/voting_test"

	config := ConnectionPoolConfig{
		MaxConnections: 10,
		MinConnections: 3,
	}

	pool, err := NewConnectionPool(dsn, config)
	if err != nil {
		t.Skipf("Skipping test: PostgreSQL not available")
	}
	defer pool.Close()

	stats := pool.GetStats()

	if stats.PoolSize != config.MaxConnections {
		t.Errorf("Expected pool size %d, got %d", config.MaxConnections, stats.PoolSize)
	}

	if stats.ActiveConnections < int32(config.MinConnections) {
		t.Errorf("Expected at least %d active connections, got %d", config.MinConnections, stats.ActiveConnections)
	}

	// Acquire and release a connection, verify counters
	ctx := context.Background()
	conn, err := pool.Acquire(ctx)
	if err != nil {
		t.Fatalf("Failed to acquire connection: %v", err)
	}

	beforeStats := pool.GetStats()
	pool.Release(conn)
	afterStats := pool.GetStats()

	if afterStats.TotalAcquired <= beforeStats.TotalAcquired {
		t.Error("TotalAcquired not incremented after acquire")
	}

	if afterStats.TotalReleased <= beforeStats.TotalReleased {
		t.Error("TotalReleased not incremented after release")
	}
}

// TestConnectionPoolClose verifies graceful shutdown
func TestConnectionPoolClose(t *testing.T) {
	dsn := "postgres://user:password@localhost:5432/voting_test"

	config := ConnectionPoolConfig{
		MaxConnections: 5,
		MinConnections: 2,
	}

	pool, err := NewConnectionPool(dsn, config)
	if err != nil {
		t.Skipf("Skipping test: PostgreSQL not available")
	}

	// Close the pool
	err = pool.Close()
	if err != nil {
		t.Fatalf("Failed to close pool: %v", err)
	}

	// Try to acquire after close - should fail
	ctx := context.Background()
	_, err = pool.Acquire(ctx)
	if err == nil {
		t.Error("Expected error when acquiring from closed pool")
	}
}

// BenchmarkConnectionPoolAcquire measures connection acquisition latency
func BenchmarkConnectionPoolAcquire(b *testing.B) {
	dsn := "postgres://user:password@localhost:5432/voting_test"

	config := ConnectionPoolConfig{
		MaxConnections:    50,
		MinConnections:    10,
		ConnectionTimeout: 5 * time.Second,
	}

	pool, err := NewConnectionPool(dsn, config)
	if err != nil {
		b.Skipf("PostgreSQL not available")
	}
	defer pool.Close()

	ctx := context.Background()

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		conn, err := pool.Acquire(ctx)
		if err != nil {
			b.Fatalf("Failed to acquire: %v", err)
		}
		pool.Release(conn)
	}
}
