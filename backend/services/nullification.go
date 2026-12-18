package services

import (
	"context"
	"fmt"
	"time"

	"voting-rights.eci.gov.in/crypto"
	"voting-rights.eci.gov.in/models"
	"voting-rights.eci.gov.in/storage"
)

// NullificationService handles voter deduplication (prevent double-voting)
type NullificationService struct {
	cache storage.RedisCache
	db    storage.Storage
}

// NewNullificationService creates a new NullificationService
func NewNullificationService(db storage.Storage, cache storage.RedisCache) *NullificationService {
	return &NullificationService{
		cache: cache,
		db:    db,
	}
}

// IsConsumed checks if a signature has already been used (two-tier check)
func (ns *NullificationService) IsConsumed(ctx context.Context, signatureHash string) (bool, error) {
	// Layer 1: Try Redis cache (sub-millisecond)
	cacheKey := crypto.VoterAlreadyVotedKey(signatureHash)
	var cachedVal string
	var err error
	if ns.cache != nil {
		cachedVal, err = ns.cache.Get(ctx, cacheKey)
	}
	if err != nil {
		return false, fmt.Errorf("cache lookup error: %w", err)
	}
	if cachedVal != "" {
		return true, nil // Found in cache
	}

	// Layer 2: Check PostgreSQL (fallback, 5-20ms)
	entry, err := ns.db.QueryNullificationLedger(ctx, signatureHash)
	if err != nil {
		return false, fmt.Errorf("database lookup error: %w", err)
	}
	if entry != nil {
		// Found in DB, populate cache for next time
		if ns.cache != nil {
			_ = ns.cache.Set(ctx, cacheKey, "consumed", 5*24*time.Hour)
		}
		return true, nil
	}

	return false, nil
}

// MarkConsumed marks a signature as consumed (write-through cache)
func (ns *NullificationService) MarkConsumed(ctx context.Context, signatureHash, action, reason string) error {
	// Always write to DB first (durable)
	entry := &models.Nullification{
		SignatureHash: signatureHash,
		Action:        action, // "CONSUMED", "FLAGGED", or "REJECTED"
		TimestampUTC:  time.Now().UTC(),
		Reason:        reason,
	}

	if err := ns.db.InsertNullificationEntry(ctx, entry); err != nil {
		return fmt.Errorf("failed to insert nullification entry: %w", err)
	}

	if ns.cache == nil {
		return nil
	}
	cacheKey := crypto.VoterAlreadyVotedKey(signatureHash)
	if err := ns.cache.Set(ctx, cacheKey, action, 5*24*time.Hour); err != nil {
		// Non-critical: log but don't fail
		fmt.Printf("Warning: failed to populate cache: %v\n", err)
	}

	return nil
}

// ListRecentNullificationEntries retrieves recent nullification entries
func (ns *NullificationService) ListRecentNullificationEntries(ctx context.Context, since time.Time) ([]models.Nullification, error) {
	return ns.db.ListNullificationByTimestamp(ctx, since)
}
