package storage

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	_ "github.com/lib/pq"
	"voting-rights.eci.gov.in/models"
)

// PostgreSQLDB implements Storage interface for PostgreSQL
type PostgreSQLDB struct {
	db *sql.DB
}

// NewPostgresDB creates a new PostgreSQL connection
func NewPostgresDB(ctx context.Context, connStr string) (*PostgreSQLDB, error) {
	db, err := sql.Open("postgres", connStr)
	if err != nil {
		return nil, fmt.Errorf("failed to open database: %w", err)
	}

	// Test connectivity
	if err := db.PingContext(ctx); err != nil {
		db.Close()
		return nil, fmt.Errorf("failed to connect to database: %w", err)
	}

	// Set connection pool settings
	db.SetMaxOpenConns(25)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(time.Minute * 5)

	return &PostgreSQLDB{db: db}, nil
}

// StoreVote inserts a vote into the votes table
func (pdb *PostgreSQLDB) StoreVote(ctx context.Context, vote *models.Vote) error {
	query := `
		INSERT INTO votes (vote_id, vote_encrypted, vote_nonce, vote_signature_hash, kiosk_id, timestamp_cast, receipt_pin_hash, receipt_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`
	_, err := pdb.db.ExecContext(ctx, query,
		vote.VoteID,
		vote.VoteEncrypted,
		vote.VoteNonce,
		vote.VoteSignatureHash,
		vote.KioskID,
		vote.TimestampCast,
		vote.ReceiptPINHash,
		vote.ReceiptID,
	)
	if err != nil {
		return fmt.Errorf("failed to store vote: %w", err)
	}
	return nil
}

// RetrieveVote retrieves a vote by ID
func (pdb *PostgreSQLDB) RetrieveVote(ctx context.Context, voteID string) (*models.Vote, error) {
	query := `
		SELECT vote_id, vote_encrypted, vote_nonce, vote_signature_hash, kiosk_id, timestamp_cast, receipt_pin_hash, receipt_id
		FROM votes
		WHERE vote_id = $1
	`
	row := pdb.db.QueryRowContext(ctx, query, voteID)

	vote := &models.Vote{}
	err := row.Scan(
		&vote.VoteID,
		&vote.VoteEncrypted,
		&vote.VoteNonce,
		&vote.VoteSignatureHash,
		&vote.KioskID,
		&vote.TimestampCast,
		&vote.ReceiptPINHash,
		&vote.ReceiptID,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to retrieve vote: %w", err)
	}
	return vote, nil
}

// RetrieveVoteByReceipt retrieves a vote by receipt ID
// Returns only the receipt information; vote content remains encrypted and undecryptable without HSM quorum
func (pdb *PostgreSQLDB) RetrieveVoteByReceipt(ctx context.Context, receiptID string) (*models.Vote, error) {
	query := `
		SELECT vote_id, vote_encrypted, vote_nonce, vote_signature_hash, kiosk_id, timestamp_cast, receipt_pin_hash, receipt_id
		FROM votes
		WHERE receipt_id = $1
		LIMIT 1
	`
	row := pdb.db.QueryRowContext(ctx, query, receiptID)

	vote := &models.Vote{}
	err := row.Scan(
		&vote.VoteID,
		&vote.VoteEncrypted,
		&vote.VoteNonce,
		&vote.VoteSignatureHash,
		&vote.KioskID,
		&vote.TimestampCast,
		&vote.ReceiptPINHash,
		&vote.ReceiptID,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to retrieve vote by receipt: %w", err)
	}
	return vote, nil
}

// InsertNullificationEntry inserts an entry into the nullification ledger (append-only)
func (pdb *PostgreSQLDB) InsertNullificationEntry(ctx context.Context, entry *models.Nullification) error {
	query := `
		INSERT INTO nullification_ledger (signature_hash, action, timestamp_utc, reason)
		VALUES ($1, $2, $3, $4)
	`
	_, err := pdb.db.ExecContext(ctx, query,
		entry.SignatureHash,
		entry.Action,
		entry.TimestampUTC,
		entry.Reason,
	)
	if err != nil {
		return fmt.Errorf("failed to insert nullification entry: %w", err)
	}
	return nil
}

// QueryNullificationLedger queries the nullification ledger for a specific signature hash
func (pdb *PostgreSQLDB) QueryNullificationLedger(ctx context.Context, signatureHash string) (*models.Nullification, error) {
	query := `
		SELECT ledger_id, signature_hash, action, timestamp_utc, reason
		FROM nullification_ledger
		WHERE signature_hash = $1
		LIMIT 1
	`
	row := pdb.db.QueryRowContext(ctx, query, signatureHash)

	entry := &models.Nullification{}
	err := row.Scan(
		&entry.LedgerID,
		&entry.SignatureHash,
		&entry.Action,
		&entry.TimestampUTC,
		&entry.Reason,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to query nullification ledger: %w", err)
	}
	return entry, nil
}

// ListNullificationByTimestamp lists all nullification entries since a given timestamp
func (pdb *PostgreSQLDB) ListNullificationByTimestamp(ctx context.Context, since time.Time) ([]models.Nullification, error) {
	query := `
		SELECT ledger_id, signature_hash, action, timestamp_utc, reason
		FROM nullification_ledger
		WHERE timestamp_utc >= $1
		ORDER BY timestamp_utc DESC
	`
	rows, err := pdb.db.QueryContext(ctx, query, since)
	if err != nil {
		return nil, fmt.Errorf("failed to query nullification ledger: %w", err)
	}
	defer rows.Close()

	var entries []models.Nullification
	for rows.Next() {
		entry := models.Nullification{}
		err := rows.Scan(
			&entry.LedgerID,
			&entry.SignatureHash,
			&entry.Action,
			&entry.TimestampUTC,
			&entry.Reason,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan nullification entry: %w", err)
		}
		entries = append(entries, entry)
	}
	return entries, rows.Err()
}

// GetVoterByEPIC retrieves a voter by EPIC number
func (pdb *PostgreSQLDB) GetVoterByEPIC(ctx context.Context, epicNumber string) (*models.VoterRecord, error) {
	query := `
		SELECT voter_id, epic_number, aadhaar_vid_token, photo_hash, booth_id, age_group, status, registration_timestamp
		FROM voter_roll
		WHERE epic_number = $1
	`
	row := pdb.db.QueryRowContext(ctx, query, epicNumber)

	voter := &models.VoterRecord{}
	err := row.Scan(
		&voter.VoterID,
		&voter.EPICNumber,
		&voter.AadhaarVIDToken,
		&voter.PhotoHash,
		&voter.BoothID,
		&voter.AgeGroup,
		&voter.Status,
		&voter.RegistrationTimestamp,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to retrieve voter: %w", err)
	}
	return voter, nil
}

// GetVoterByAadhaarVID retrieves a voter by Aadhaar VID token
func (pdb *PostgreSQLDB) GetVoterByAadhaarVID(ctx context.Context, vid string) (*models.VoterRecord, error) {
	query := `
		SELECT voter_id, epic_number, aadhaar_vid_token, photo_hash, booth_id, age_group, status, registration_timestamp
		FROM voter_roll
		WHERE aadhaar_vid_token = $1
	`
	row := pdb.db.QueryRowContext(ctx, query, vid)

	voter := &models.VoterRecord{}
	err := row.Scan(
		&voter.VoterID,
		&voter.EPICNumber,
		&voter.AadhaarVIDToken,
		&voter.PhotoHash,
		&voter.BoothID,
		&voter.AgeGroup,
		&voter.Status,
		&voter.RegistrationTimestamp,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to retrieve voter: %w", err)
	}
	return voter, nil
}

// GetVoterByID retrieves a voter by voter ID
func (pdb *PostgreSQLDB) GetVoterByID(ctx context.Context, voterID string) (*models.VoterRecord, error) {
	query := `
		SELECT voter_id, epic_number, aadhaar_vid_token, photo_hash, booth_id, age_group, status, registration_timestamp
		FROM voter_roll
		WHERE voter_id = $1
	`
	row := pdb.db.QueryRowContext(ctx, query, voterID)

	voter := &models.VoterRecord{}
	err := row.Scan(
		&voter.VoterID,
		&voter.EPICNumber,
		&voter.AadhaarVIDToken,
		&voter.PhotoHash,
		&voter.BoothID,
		&voter.AgeGroup,
		&voter.Status,
		&voter.RegistrationTimestamp,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to retrieve voter: %w", err)
	}
	return voter, nil
}

// BeginTx starts a database transaction
func (pdb *PostgreSQLDB) BeginTx(ctx context.Context) (Tx, error) {
	tx, err := pdb.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to begin transaction: %w", err)
	}
	return &PostgresTx{tx: tx}, nil
}

// Close closes the database connection
func (pdb *PostgreSQLDB) Close() error {
	return pdb.db.Close()
}

// PostgresTx wraps sql.Tx for transactional operations
type PostgresTx struct {
	tx *sql.Tx
}

// StoreVote inserts a vote within a transaction
func (ptx *PostgresTx) StoreVote(ctx context.Context, vote *models.Vote) error {
	query := `
		INSERT INTO votes (vote_id, vote_encrypted, vote_nonce, vote_signature_hash, kiosk_id, timestamp_cast, receipt_pin_hash, receipt_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`
	_, err := ptx.tx.ExecContext(ctx, query,
		vote.VoteID,
		vote.VoteEncrypted,
		vote.VoteNonce,
		vote.VoteSignatureHash,
		vote.KioskID,
		vote.TimestampCast,
		vote.ReceiptPINHash,
		vote.ReceiptID,
	)
	if err != nil {
		return fmt.Errorf("failed to store vote: %w", err)
	}
	return nil
}

// InsertNullificationEntry inserts a nullification entry within a transaction
func (ptx *PostgresTx) InsertNullificationEntry(ctx context.Context, entry *models.Nullification) error {
	query := `
		INSERT INTO nullification_ledger (signature_hash, action, timestamp_utc, reason)
		VALUES ($1, $2, $3, $4)
	`
	_, err := ptx.tx.ExecContext(ctx, query,
		entry.SignatureHash,
		entry.Action,
		entry.TimestampUTC,
		entry.Reason,
	)
	if err != nil {
		return fmt.Errorf("failed to insert nullification entry: %w", err)
	}
	return nil
}

// Commit commits the transaction
func (ptx *PostgresTx) Commit() error {
	return ptx.tx.Commit()
}

// Rollback rolls back the transaction
func (ptx *PostgresTx) Rollback() error {
	return ptx.tx.Rollback()
}

// BindDemoKey refuses to adopt an existing unbound ledger or change keys.
func (pdb *PostgreSQLDB) BindDemoKey(ctx context.Context, fingerprint string) error {
	_, err := pdb.db.ExecContext(ctx, `
 INSERT INTO demo_key(singleton,fingerprint)
 SELECT true,$1 WHERE NOT EXISTS(SELECT FROM votes)
 AND NOT EXISTS(SELECT FROM nullification_ledger)
 ON CONFLICT(singleton) DO NOTHING`, fingerprint)
	if err != nil {
		return err
	}
	var stored string
	if err := pdb.db.QueryRowContext(ctx, "SELECT fingerprint FROM demo_key WHERE singleton").Scan(&stored); err != nil {
		return err
	}
	if stored != fingerprint {
		return fmt.Errorf("demo key mismatch")
	}
	return nil
}

func (pdb *PostgreSQLDB) CheckRecording(ctx context.Context) error {
	var ok bool
	if err := pdb.db.QueryRowContext(ctx, "SELECT healthy FROM recording_integrity").Scan(&ok); err != nil {
		return err
	}
	if !ok {
		return fmt.Errorf("inconsistent recording audit")
	}
	return nil
}
