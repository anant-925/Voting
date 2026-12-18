package services

import (
	"context"
	"crypto/hmac"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"github.com/lib/pq"
	"time"

	"voting-rights.eci.gov.in/crypto"
	"voting-rights.eci.gov.in/models"
	"voting-rights.eci.gov.in/storage"
)

var ErrDuplicate = errors.New("DUPLICATE_VOTE_DETECTED")
var ErrInvalidVote = errors.New("invalid vote or credential")

// VoteRequest represents a vote submission request
type VoteRequest struct {
	RequestID      string    `json:"request_id,omitempty"`
	VoteEncrypted  string    `json:"vote_encrypted"` // Base64-encoded ciphertext
	VoteNonce      string    `json:"vote_nonce"`     // Base64-encoded nonce
	BlindSignature []byte    `json:"blind_signature"`
	KioskID        string    `json:"kiosk_id"`
	TimestampCast  time.Time `json:"timestamp_cast"`
	ReceiptPIN     string    `json:"receipt_pin,omitempty"`
}

// VoteResponse represents a successful vote submission response
type VoteResponse struct {
	Status    string `json:"status"` // "RECORDED"
	VoteID    string `json:"vote_id"`
	ReceiptID string `json:"receipt_id"`
	BlockHash string `json:"block_hash,omitempty"`
}

// ReceiptVerifyResponse represents a receipt verification response
type ReceiptVerifyResponse struct {
	Found   bool `json:"found"`
	Counted bool `json:"counted"`
}

// AuditLedger defines interface for committing to external audit system
type AuditLedger interface {
	CommitVote(ctx context.Context, vote *models.Vote) error
}

// VoteService handles vote submission, validation, and deduplication
type VoteService struct {
	voteDB          storage.Storage
	nullificationDB storage.Storage
	redisCache      storage.RedisCache
	cryptoSuite     *crypto.CryptoContext
	auditLedger     AuditLedger
}

// NewVoteService creates a new VoteService
func NewVoteService(voteDB, nullificationDB storage.Storage, cache storage.RedisCache, cryptoSuite *crypto.CryptoContext, auditLedger AuditLedger) *VoteService {
	return &VoteService{
		voteDB:          voteDB,
		nullificationDB: nullificationDB,
		redisCache:      cache,
		cryptoSuite:     cryptoSuite,
		auditLedger:     auditLedger,
	}
}

// SubmitVote accepts and processes an encrypted vote
func (vs *VoteService) SubmitVote(ctx context.Context, req *VoteRequest) (*VoteResponse, error) {
	now := time.Now().UTC()
	sigHash, ok := vs.cryptoSuite.CheckDemoCredential(req.BlindSignature, req.KioskID, now)
	if !ok {
		return nil, ErrInvalidVote
	}
	if err := vs.cryptoSuite.ValidateEncryption(req.VoteEncrypted, req.VoteNonce); err != nil {
		return nil, ErrInvalidVote
	}

	var receiptID string
	if req.RequestID != "" {
		id, err := hex.DecodeString(req.RequestID)
		if err != nil || len(id) != 16 {
			return nil, ErrInvalidVote
		}
		receiptID = vs.cryptoSuite.RetryReceipt(req.RequestID, req.BlindSignature, req.VoteEncrypted, req.VoteNonce, req.ReceiptPIN)
	}
	replay := func() (*VoteResponse, error) {
		if req.RequestID != "" {
			existing, err := vs.voteDB.RetrieveVoteByReceipt(ctx, receiptID)
			if err != nil {
				return nil, err
			}
			if existing != nil && existing.VoteSignatureHash == sigHash {
				return &VoteResponse{Status: "RECORDED", VoteID: existing.VoteID, ReceiptID: existing.ReceiptID}, nil
			}
		}
		return nil, ErrDuplicate
	}
	// PostgreSQL uniqueness remains authoritative during concurrent submissions.
	existingEntry, err := vs.nullificationDB.QueryNullificationLedger(ctx, sigHash)
	if err != nil {
		return nil, fmt.Errorf("database lookup error: %w", err)
	}
	if existingEntry != nil {
		return replay()
	}

	// Step 5: Generate vote ID
	voteID, err := crypto.GenerateRandomUUID()
	if err != nil {
		return nil, fmt.Errorf("failed to generate vote ID: %w", err)
	}

	// Step 6: Generate receipt ID
	if receiptID == "" {
		receiptID = crypto.CreateReceiptHash(voteID, now.String())
	}

	// Step 7: Hash receipt PIN (if provided)
	receiptPINHash := ""
	if req.ReceiptPIN != "" {
		receiptPINHash = vs.cryptoSuite.ReceiptMAC(receiptID, req.ReceiptPIN)
	}

	// Step 8: Decode vote data from base64 for storage
	encryptedBytes, err := base64.StdEncoding.DecodeString(req.VoteEncrypted)
	if err != nil {
		return nil, fmt.Errorf("failed to decode vote: %w", err)
	}
	nonceBytes, err := base64.StdEncoding.DecodeString(req.VoteNonce)
	if err != nil {
		return nil, fmt.Errorf("failed to decode nonce: %w", err)
	}

	// Step 9: Create vote object
	vote := &models.Vote{
		VoteID:            voteID,
		VoteEncrypted:     encryptedBytes,
		VoteNonce:         nonceBytes,
		VoteSignatureHash: sigHash,
		KioskID:           req.KioskID,
		TimestampCast:     now,
		ReceiptPINHash:    receiptPINHash,
		ReceiptID:         receiptID,
	}

	// Step 10: Begin transaction for vote + nullification
	tx, err := vs.voteDB.BeginTx(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to begin transaction: %w", err)
	}

	rollback := func(rollbackErr error) (*VoteResponse, error) {
		_ = tx.Rollback()
		return nil, rollbackErr
	}

	// Step 11: ATOMIC: Mark consumed in nullification ledger
	nullEntry := &models.Nullification{
		SignatureHash: sigHash,
		Action:        "CONSUMED",
		TimestampUTC:  time.Now().UTC(),
		Reason:        "VOTE_RECORDED",
	}
	if err := tx.InsertNullificationEntry(ctx, nullEntry); err != nil {
		var pe *pq.Error
		if errors.As(err, &pe) && pe.Code == "23505" {
			_ = tx.Rollback()
			return replay()
		}
		return rollback(fmt.Errorf("failed to mark vote as consumed: %w", err))
	}

	// Step 12: ATOMIC: Store vote
	if err := tx.StoreVote(ctx, vote); err != nil {
		return rollback(fmt.Errorf("failed to store vote: %w", err))
	}

	// Step 13: Commit transaction
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("failed to commit vote transaction: %w", err)
	}

	// Step 14: Populate Redis cache (non-critical, best effort)
	if vs.redisCache != nil {
		cacheTTL := 5 * 24 * time.Hour // 5 days
		_ = vs.redisCache.Set(ctx, crypto.VoterAlreadyVotedKey(sigHash), "consumed", cacheTTL)
	}

	// Step 15: Commit to audit ledger (non-critical)
	if vs.auditLedger != nil {
		if err := vs.auditLedger.CommitVote(ctx, vote); err != nil {
			// Log but don't fail - vote is already stored locally
			fmt.Printf("Warning: failed to commit vote to audit ledger: %v\n", err)
		}
	}

	// Step 16: Return success response
	return &VoteResponse{
		Status:    "RECORDED",
		VoteID:    vote.VoteID,
		ReceiptID: vote.ReceiptID,
	}, nil
}

// VerifyReceipt verifies a receipt ID (and optional PIN) without revealing vote content
func (vs *VoteService) VerifyReceipt(ctx context.Context, receiptID, receiptPIN string) (*ReceiptVerifyResponse, error) {
	if receiptID == "" {
		return &ReceiptVerifyResponse{Found: false, Counted: false}, nil
	}

	vote, err := vs.voteDB.RetrieveVoteByReceipt(ctx, receiptID)
	if err != nil {
		return nil, fmt.Errorf("receipt_lookup_failed: %w", err)
	}
	if vote == nil {
		return &ReceiptVerifyResponse{Found: false, Counted: false}, nil
	}

	if vote.ReceiptPINHash != "" || receiptPIN != "" {
		if receiptPIN == "" || vote.ReceiptPINHash == "" {
			return &ReceiptVerifyResponse{Found: false, Counted: false}, nil
		}
		if !hmac.Equal([]byte(vs.cryptoSuite.ReceiptMAC(receiptID, receiptPIN)), []byte(vote.ReceiptPINHash)) {
			return &ReceiptVerifyResponse{Found: false, Counted: false}, nil
		}
	}

	return &ReceiptVerifyResponse{Found: true, Counted: false}, nil
}
