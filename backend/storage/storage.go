package storage

import (
	"context"
	"time"

	"voting-rights.eci.gov.in/models"
)

// Tx defines a transactional storage context
type Tx interface {
	StoreVote(ctx context.Context, vote *models.Vote) error
	InsertNullificationEntry(ctx context.Context, entry *models.Nullification) error
	Commit() error
	Rollback() error
}

// Storage defines the interface for database operations
type Storage interface {
	// Transaction support
	BeginTx(ctx context.Context) (Tx, error)

	// Vote operations
	StoreVote(ctx context.Context, vote *models.Vote) error
	RetrieveVote(ctx context.Context, voteID string) (*models.Vote, error)
	RetrieveVoteByReceipt(ctx context.Context, receiptID string) (*models.Vote, error)

	// Nullification operations
	InsertNullificationEntry(ctx context.Context, entry *models.Nullification) error
	QueryNullificationLedger(ctx context.Context, signatureHash string) (*models.Nullification, error)
	ListNullificationByTimestamp(ctx context.Context, since time.Time) ([]models.Nullification, error)

	// Voter operations
	GetVoterByEPIC(ctx context.Context, epicNumber string) (*models.VoterRecord, error)
	GetVoterByAadhaarVID(ctx context.Context, vid string) (*models.VoterRecord, error)
	GetVoterByID(ctx context.Context, voterID string) (*models.VoterRecord, error)

	// Connection management
	Close() error
}

// RedisCache defines the interface for caching operations
type RedisCache interface {
	Get(ctx context.Context, key string) (string, error)
	Set(ctx context.Context, key string, value string, ttl time.Duration) error
	Delete(ctx context.Context, key string) error
	FlushAll(ctx context.Context) error
	Close() error
}
