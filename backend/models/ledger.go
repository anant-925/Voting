package models

import "time"

// Nullification represents an entry in the deduplication ledger (append-only, immutable)
type Nullification struct {
	LedgerID     int64     `json:"ledger_id" db:"ledger_id"`
	SignatureHash string   `json:"signature_hash" db:"signature_hash"` // UNIQUE: hash of blind signature
	Action       string    `json:"action" db:"action"`                 // "CONSUMED", "FLAGGED", "REJECTED"
	TimestampUTC time.Time `json:"timestamp_utc" db:"timestamp_utc"`
	Reason       string    `json:"reason" db:"reason"`                 // Explanation of action
}
