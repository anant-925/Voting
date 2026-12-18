package storage

import (
	"context"
	"fmt"
	"strings"

	"voting-rights.eci.gov.in/models"
)

const (
	// MaxBatchSize is the maximum number of rows per batch operation
	// Larger batches reduce round-trips but use more memory
	MaxBatchSize = 500

	// Batch insert threshold before committing
	batchThreshold = 100
)

// BatchInsertVotes performs bulk insert of votes using parameterized multi-row inserts
// Accepts up to MaxBatchSize votes; caller must chunk larger datasets
// Returns (inserted_count, error)
func (pdb *PostgreSQLDB) BatchInsertVotes(ctx context.Context, votes []models.Vote) (int, error) {
	if len(votes) == 0 {
		return 0, nil
	}

	if len(votes) > MaxBatchSize {
		return 0, fmt.Errorf("batch size %d exceeds maximum %d; chunk into smaller batches", len(votes), MaxBatchSize)
	}

	// Build multi-row INSERT statement
	// INSERT INTO votes (...) VALUES ($1,$2,...), ($N,$N+1,...) RETURNING vote_id
	placeholderRows := make([]string, len(votes))
	args := make([]interface{}, len(votes)*8) // 8 columns per vote

	const colCount = 8
	for i, vote := range votes {
		basePlaceholder := i*colCount + 1
		placeholderRow := fmt.Sprintf(
			"($%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d)",
			basePlaceholder,
			basePlaceholder+1,
			basePlaceholder+2,
			basePlaceholder+3,
			basePlaceholder+4,
			basePlaceholder+5,
			basePlaceholder+6,
			basePlaceholder+7,
		)
		placeholderRows[i] = placeholderRow

		// Map vote to arguments (order matches INSERT columns)
		args[i*colCount] = vote.VoteID
		args[i*colCount+1] = vote.VoteEncrypted
		args[i*colCount+2] = vote.VoteNonce
		args[i*colCount+3] = vote.VoteSignatureHash
		args[i*colCount+4] = vote.KioskID
		args[i*colCount+5] = vote.TimestampCast
		args[i*colCount+6] = vote.ReceiptPINHash
		args[i*colCount+7] = vote.ReceiptID
	}

	query := `
		INSERT INTO votes (vote_id, vote_encrypted, vote_nonce, vote_signature_hash, kiosk_id, timestamp_cast, receipt_pin_hash, receipt_id)
		VALUES ` + strings.Join(placeholderRows, ",") + `
		RETURNING vote_id
	`

	// Execute batch insert
	rows, err := pdb.db.QueryContext(ctx, query, args...)
	if err != nil {
		return 0, fmt.Errorf("batch insert votes failed: %w", err)
	}
	defer rows.Close()

	// Count inserted rows
	insertedCount := 0
	for rows.Next() {
		insertedCount++
	}
	if err = rows.Err(); err != nil {
		return 0, fmt.Errorf("error reading batch insert results: %w", err)
	}

	return insertedCount, nil
}

// BatchInsertNullifications performs bulk insert of nullification entries
// Uses multi-row INSERT for efficiency
// Accepts up to MaxBatchSize entries; caller must chunk larger datasets
func (pdb *PostgreSQLDB) BatchInsertNullifications(ctx context.Context, entries []models.Nullification) (int, error) {
	if len(entries) == 0 {
		return 0, nil
	}

	if len(entries) > MaxBatchSize {
		return 0, fmt.Errorf("batch size %d exceeds maximum %d; chunk into smaller batches", len(entries), MaxBatchSize)
	}

	// Build multi-row INSERT statement
	placeholderRows := make([]string, len(entries))
	args := make([]interface{}, len(entries)*4) // 4 columns per entry

	const colCount = 4
	for i, entry := range entries {
		baseIdx := i * colCount
		placeholder := fmt.Sprintf(
			"($%d,$%d,$%d,$%d)",
			baseIdx+1,
			baseIdx+2,
			baseIdx+3,
			baseIdx+4,
		)
		placeholderRows[i] = placeholder

		args[baseIdx] = entry.SignatureHash
		args[baseIdx+1] = entry.Action
		args[baseIdx+2] = entry.TimestampUTC
		args[baseIdx+3] = entry.Reason
	}

	query := `
		INSERT INTO nullification_ledger (signature_hash, action, timestamp_utc, reason)
		VALUES ` + strings.Join(placeholderRows, ",") + `
		RETURNING ledger_id
	`

	// Execute batch insert
	rows, err := pdb.db.QueryContext(ctx, query, args...)
	if err != nil {
		return 0, fmt.Errorf("batch insert nullifications failed: %w", err)
	}
	defer rows.Close()

	// Count inserted rows
	insertedCount := 0
	for rows.Next() {
		insertedCount++
	}
	if err = rows.Err(); err != nil {
		return 0, fmt.Errorf("error reading batch insert results: %w", err)
	}

	return insertedCount, nil
}

// BatchDeleteVotesByKiosk deletes all votes from a specific kiosk (for testing/cleanup)
// Useful for administrative operations but should NOT be used during normal voting
func (pdb *PostgreSQLDB) BatchDeleteVotesByKiosk(ctx context.Context, kioskID string) (int, error) {
	query := `DELETE FROM votes WHERE kiosk_id = $1`
	result, err := pdb.db.ExecContext(ctx, query, kioskID)
	if err != nil {
		return 0, fmt.Errorf("failed to delete votes for kiosk: %w", err)
	}

	rowsDeleted, err := result.RowsAffected()
	if err != nil {
		return 0, fmt.Errorf("failed to get rows affected: %w", err)
	}

	return int(rowsDeleted), nil
}

// ChunkVotes splits a large vote array into chunks of MaxBatchSize
// Useful for callers processing large vote datasets
func ChunkVotes(votes []models.Vote) [][]models.Vote {
	chunks := make([][]models.Vote, 0, (len(votes)+MaxBatchSize-1)/MaxBatchSize)

	for i := 0; i < len(votes); i += MaxBatchSize {
		end := i + MaxBatchSize
		if end > len(votes) {
			end = len(votes)
		}
		chunks = append(chunks, votes[i:end])
	}

	return chunks
}

// ChunkNullifications splits a large nullification array into chunks of MaxBatchSize
func ChunkNullifications(entries []models.Nullification) [][]models.Nullification {
	chunks := make([][]models.Nullification, 0, (len(entries)+MaxBatchSize-1)/MaxBatchSize)

	for i := 0; i < len(entries); i += MaxBatchSize {
		end := i + MaxBatchSize
		if end > len(entries) {
			end = len(entries)
		}
		chunks = append(chunks, entries[i:end])
	}

	return chunks
}
