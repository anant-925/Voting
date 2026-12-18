package storage

import (
	"context"
	"database/sql"
	"fmt"
	"io/ioutil"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// MigrationManager handles database schema migrations from SQL files
// Supports versioned migrations with idempotent apply/rollback
type MigrationManager struct {
	db              *sql.DB
	migrationsPath  string
	schemaTableName string
}

// Migration represents a single versioned migration
type Migration struct {
	Version   string    // e.g., "001", "002"
	Filename  string    // e.g., "001_initial_schema.sql"
	SQL       string    // The SQL content
	AppliedAt *time.Time
}

// NewMigrationManager creates a migration manager
func NewMigrationManager(db *sql.DB, migrationsPath string) *MigrationManager {
	return &MigrationManager{
		db:              db,
		migrationsPath:  migrationsPath,
		schemaTableName: "schema_migrations",
	}
}

// RunMigrations applies all pending migrations
// Skips already-applied migrations; applies new ones in order
func (mm *MigrationManager) RunMigrations(ctx context.Context) error {
	// Step 1: Create schema_migrations table if it doesn't exist
	if err := mm.createMigrationsTable(ctx); err != nil {
		return fmt.Errorf("failed to create migrations table: %w", err)
	}

	// Step 2: Read all migration files from migrationsPath
	migrations, err := mm.loadMigrations()
	if err != nil {
		return fmt.Errorf("failed to load migrations: %w", err)
	}

	// Step 3: Get already-applied migrations
	applied, err := mm.getAppliedMigrations(ctx)
	if err != nil {
		return fmt.Errorf("failed to get applied migrations: %w", err)
	}

	appliedSet := make(map[string]bool)
	for _, mig := range applied {
		appliedSet[mig.Version] = true
	}

	// Step 4: Apply pending migrations in order
	for _, migration := range migrations {
		if appliedSet[migration.Version] {
			fmt.Printf("Migration %s already applied, skipping\n", migration.Version)
			continue
		}

		fmt.Printf("Applying migration %s...\n", migration.Version)
		if err := mm.applyMigration(ctx, migration); err != nil {
			return fmt.Errorf("migration %s failed: %w", migration.Version, err)
		}
		fmt.Printf("✓ Migration %s applied successfully\n", migration.Version)
	}

	return nil
}

// RollbackLast rolls back the most recently applied migration
func (mm *MigrationManager) RollbackLast(ctx context.Context) error {
	// Not typically used during normal operations, but available for emergency rollbacks
	// NOTE: Requires a corresponding rollback SQL file (e.g., "001_initial_schema.roll.sql")

	applied, err := mm.getAppliedMigrations(ctx)
	if err != nil {
		return fmt.Errorf("failed to get applied migrations: %w", err)
	}

	if len(applied) == 0 {
		return fmt.Errorf("no migrations to rollback")
	}

	// Get the last migration (highest version)
	last := applied[len(applied)-1]

	// Load rollback SQL
	rollbackFilename := strings.TrimSuffix(last.Filename, ".sql") + ".rollback.sql"
	rollbackPath := filepath.Join(mm.migrationsPath, rollbackFilename)

	rollbackSQL, err := ioutil.ReadFile(rollbackPath)
	if err != nil {
		return fmt.Errorf("rollback file not found: %s", rollbackPath)
	}

	// Execute rollback SQL
	if _, err := mm.db.ExecContext(ctx, string(rollbackSQL)); err != nil {
		return fmt.Errorf("rollback execution failed: %w", err)
	}

	// Remove from schema_migrations table
	if _, err := mm.db.ExecContext(ctx,
		fmt.Sprintf("DELETE FROM %s WHERE version = $1", mm.schemaTableName),
		last.Version); err != nil {
		return fmt.Errorf("failed to remove migration record: %w", err)
	}

	fmt.Printf("✓ Rolled back migration %s\n", last.Version)
	return nil
}

// createMigrationsTable creates the schema_migrations table if it doesn't exist
func (mm *MigrationManager) createMigrationsTable(ctx context.Context) error {
	query := fmt.Sprintf(`
		CREATE TABLE IF NOT EXISTS %s (
			version VARCHAR(20) PRIMARY KEY,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			execution_time_ms INTEGER
		)
	`, mm.schemaTableName)

	_, err := mm.db.ExecContext(ctx, query)
	return err
}

// loadMigrations reads all .sql files from migrationsPath and sorts by version
func (mm *MigrationManager) loadMigrations() ([]Migration, error) {
	files, err := ioutil.ReadDir(mm.migrationsPath)
	if err != nil {
		return nil, fmt.Errorf("failed to read migrations directory: %w", err)
	}

	var migrations []Migration
	for _, file := range files {
		// Only process .sql files (not .rollback.sql files)
		if !file.IsDir() && strings.HasSuffix(file.Name(), ".sql") && !strings.Contains(file.Name(), ".rollback") {
			// Extract version from filename (e.g., "001_initial_schema.sql" → "001")
			parts := strings.Split(file.Name(), "_")
			if len(parts) < 2 {
				continue // Skip files without version prefix
			}

			version := parts[0]
			filePath := filepath.Join(mm.migrationsPath, file.Name())

			sqlBytes, err := ioutil.ReadFile(filePath)
			if err != nil {
				return nil, fmt.Errorf("failed to read migration file %s: %w", file.Name(), err)
			}

			migrations = append(migrations, Migration{
				Version:  version,
				Filename: file.Name(),
				SQL:      string(sqlBytes),
			})
		}
	}

	// Sort by version (assuming numeric prefix like 001, 002, etc.)
	sort.Slice(migrations, func(i, j int) bool {
		return migrations[i].Version < migrations[j].Version
	})

	return migrations, nil
}

// getAppliedMigrations retrieves all migrations that have been applied
func (mm *MigrationManager) getAppliedMigrations(ctx context.Context) ([]Migration, error) {
	query := fmt.Sprintf(`
		SELECT version, applied_at FROM %s ORDER BY version
	`, mm.schemaTableName)

	rows, err := mm.db.QueryContext(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var migrations []Migration
	for rows.Next() {
		var version string
		var appliedAt time.Time

		if err := rows.Scan(&version, &appliedAt); err != nil {
			return nil, err
		}

		migrations = append(migrations, Migration{
			Version:   version,
			AppliedAt: &appliedAt,
		})
	}

	return migrations, rows.Err()
}

// applyMigration executes a single migration and records it
func (mm *MigrationManager) applyMigration(ctx context.Context, migration Migration) error {
	startTime := time.Now()

	// Execute migration SQL
	if _, err := mm.db.ExecContext(ctx, migration.SQL); err != nil {
		return fmt.Errorf("SQL execution failed: %w", err)
	}

	executionTime := time.Since(startTime).Milliseconds()

	// Record in schema_migrations table
	query := fmt.Sprintf(`
		INSERT INTO %s (version, applied_at, execution_time_ms)
		VALUES ($1, NOW(), $2)
	`, mm.schemaTableName)

	if _, err := mm.db.ExecContext(ctx, query, migration.Version, executionTime); err != nil {
		return fmt.Errorf("failed to record migration: %w", err)
	}

	return nil
}

// GetStatus returns the current migration status
func (mm *MigrationManager) GetStatus(ctx context.Context) (map[string]interface{}, error) {
	applied, err := mm.getAppliedMigrations(ctx)
	if err != nil {
		return nil, err
	}

	available, err := mm.loadMigrations()
	if err != nil {
		return nil, err
	}

	appliedCount := len(applied)
	availableCount := len(available)
	pending := availableCount - appliedCount

	return map[string]interface{}{
		"applied_migrations": appliedCount,
		"available_migrations": availableCount,
		"pending_migrations": pending,
		"last_applied": func() string {
			if len(applied) > 0 {
				return applied[len(applied)-1].Version
			}
			return "none"
		}(),
	}, nil
}
