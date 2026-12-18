package models

import "time"

// Vote represents an encrypted vote in storage
// CRITICAL PRIVACY DESIGN: No voter_id field - vote is completely disconnected from voter identity
type Vote struct {
	VoteID            string    `json:"vote_id" db:"vote_id"`
	VoteEncrypted      []byte    `json:"vote_encrypted" db:"vote_encrypted"`
	VoteNonce         []byte    `json:"vote_nonce" db:"vote_nonce"`
	VoteSignatureHash string    `json:"vote_signature_hash" db:"vote_signature_hash"` // UNIQUE: prevents duplicate submission
	KioskID           string    `json:"kiosk_id" db:"kiosk_id"`
	TimestampCast     time.Time `json:"timestamp_cast" db:"timestamp_cast"`
	ReceiptPINHash    string    `json:"receipt_pin_hash" db:"receipt_pin_hash"`
	ReceiptID         string    `json:"receipt_id" db:"receipt_id"` // Public receipt ID (reveals nothing about vote)
}
