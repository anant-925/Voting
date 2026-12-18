package services

import (
	"context"
	"fmt"
	"time"

	"voting-rights.eci.gov.in/models"
	"voting-rights.eci.gov.in/storage"
)

// MockIdentityProvider implements IdentityProvider for testing
type MockIdentityProvider struct {
	voters map[string]*models.VoterRecord
}

// NewMockIdentityProvider creates a mock identity provider with test voters
func NewMockIdentityProvider() *MockIdentityProvider {
	voters := make(map[string]*models.VoterRecord)

	// Create 10 test voters
	for i := 1; i <= 10; i++ {
		vid := fmt.Sprintf("VID%03d", i)
		epic := fmt.Sprintf("EPIC%03d", i)
		voters[vid] = &models.VoterRecord{
			VoterID:               fmt.Sprintf("voter-%d", i),
			EPICNumber:            epic,
			AadhaarVIDToken:       vid,
			PhotoHash:             fmt.Sprintf("photo_hash_%d", i),
			BoothID:               1000 + i,
			AgeGroup:              2, // 26-40
			Status:                "ACTIVE",
			RegistrationTimestamp: time.Now().AddDate(0, -6, 0),
		}
	}

	return &MockIdentityProvider{voters: voters}
}

// VerifyEligibility returns a voter if eligible, nil otherwise
func (mip *MockIdentityProvider) VerifyEligibility(ctx context.Context, aadhaarVID, photoHash string) (*models.VoterRecord, error) {
	voter, exists := mip.voters[aadhaarVID]
	if !exists {
		return nil, nil
	}
	if voter.PhotoHash!=photoHash{return nil,nil}
	return voter, nil
}

// AddVoter adds a test voter to the mock provider
func (mip *MockIdentityProvider) AddVoter(voter *models.VoterRecord) {
	mip.voters[voter.AadhaarVIDToken] = voter
}

// MockStorage implements Storage interface for testing
type MockStorage struct {
	votes           map[string]*models.Vote
	nullifications  map[string]*models.Nullification
	nullifByHash    map[string]*models.Nullification
	voters          map[string]*models.VoterRecord
}

// NewMockStorage creates a new mock storage
func NewMockStorage() *MockStorage {
	return &MockStorage{
		votes:          make(map[string]*models.Vote),
		nullifications: make(map[string]*models.Nullification),
		nullifByHash:   make(map[string]*models.Nullification),
		voters:         make(map[string]*models.VoterRecord),
	}
}

// StoreVote stores a vote
func (ms *MockStorage) StoreVote(ctx context.Context, vote *models.Vote) error {
	if vote.VoteID == "" {
		return fmt.Errorf("vote ID cannot be empty")
	}
	ms.votes[vote.VoteID] = vote
	return nil
}

// RetrieveVote retrieves a vote
func (ms *MockStorage) RetrieveVote(ctx context.Context, voteID string) (*models.Vote, error) {
	return ms.votes[voteID], nil
}

// RetrieveVoteByReceipt retrieves a vote by receipt ID
func (ms *MockStorage) RetrieveVoteByReceipt(ctx context.Context, receiptID string) (*models.Vote, error) {
	for _, vote := range ms.votes {
		if vote.ReceiptID == receiptID {
			return vote, nil
		}
	}
	return nil, nil
}

// InsertNullificationEntry inserts a nullification entry
func (ms *MockStorage) InsertNullificationEntry(ctx context.Context, entry *models.Nullification) error {
	ms.nullifications[entry.SignatureHash] = entry
	ms.nullifByHash[entry.SignatureHash] = entry
	return nil
}

// QueryNullificationLedger queries for a signature
func (ms *MockStorage) QueryNullificationLedger(ctx context.Context, signatureHash string) (*models.Nullification, error) {
	return ms.nullifByHash[signatureHash], nil
}

// ListNullificationByTimestamp lists nullifications since a time
func (ms *MockStorage) ListNullificationByTimestamp(ctx context.Context, since time.Time) ([]models.Nullification, error) {
	var results []models.Nullification
	for _, entry := range ms.nullifications {
		if entry.TimestampUTC.After(since) {
			results = append(results, *entry)
		}
	}
	return results, nil
}

// GetVoterByEPIC retrieves a voter by EPIC
func (ms *MockStorage) GetVoterByEPIC(ctx context.Context, epicNumber string) (*models.VoterRecord, error) {
	for _, voter := range ms.voters {
		if voter.EPICNumber == epicNumber {
			return voter, nil
		}
	}
	return nil, nil
}

// GetVoterByAadhaarVID retrieves a voter by VID
func (ms *MockStorage) GetVoterByAadhaarVID(ctx context.Context, vid string) (*models.VoterRecord, error) {
	for _, voter := range ms.voters {
		if voter.AadhaarVIDToken == vid {
			return voter, nil
		}
	}
	return nil, nil
}

// GetVoterByID retrieves a voter by ID
func (ms *MockStorage) GetVoterByID(ctx context.Context, voterID string) (*models.VoterRecord, error) {
	return ms.voters[voterID], nil
}

// BeginTx starts a mock transaction
func (ms *MockStorage) BeginTx(ctx context.Context) (storage.Tx, error) {
	return &MockTx{
		parent:          ms,
		pendingVotes:    make(map[string]*models.Vote),
		pendingNullifs:  make(map[string]*models.Nullification),
	}, nil
}

// Close closes the mock storage
func (ms *MockStorage) Close() error {
	return nil
}


// MockTx buffers changes until commit
type MockTx struct {
	parent         *MockStorage
	pendingVotes   map[string]*models.Vote
	pendingNullifs map[string]*models.Nullification
	committed      bool
}

// StoreVote stores a vote in the transaction buffer
func (mtx *MockTx) StoreVote(ctx context.Context, vote *models.Vote) error {
	if vote.VoteID == "" {
		return fmt.Errorf("vote ID cannot be empty")
	}
	mtx.pendingVotes[vote.VoteID] = vote
	return nil
}

// InsertNullificationEntry buffers a nullification entry
func (mtx *MockTx) InsertNullificationEntry(ctx context.Context, entry *models.Nullification) error {
	mtx.pendingNullifs[entry.SignatureHash] = entry
	return nil
}

// Commit applies buffered changes
func (mtx *MockTx) Commit() error {
	if mtx.committed {
		return nil
	}
	for id, vote := range mtx.pendingVotes {
		mtx.parent.votes[id] = vote
	}
	for hash, entry := range mtx.pendingNullifs {
		mtx.parent.nullifications[hash] = entry
		mtx.parent.nullifByHash[hash] = entry
	}
	mtx.committed = true
	return nil
}

// Rollback discards buffered changes
func (mtx *MockTx) Rollback() error {
	mtx.pendingVotes = make(map[string]*models.Vote)
	mtx.pendingNullifs = make(map[string]*models.Nullification)
	return nil
}

// MockRedisCache implements RedisCache interface for testing
type MockRedisCache struct {
	cache map[string]string
}

// NewMockRedisCache creates a new mock Redis cache
func NewMockRedisCache() *MockRedisCache {
	return &MockRedisCache{
		cache: make(map[string]string),
	}
}

// Get retrieves a value
func (mrc *MockRedisCache) Get(ctx context.Context, key string) (string, error) {
	return mrc.cache[key], nil
}

// Set stores a value
func (mrc *MockRedisCache) Set(ctx context.Context, key string, value string, ttl time.Duration) error {
	mrc.cache[key] = value
	return nil
}

// Delete removes a value
func (mrc *MockRedisCache) Delete(ctx context.Context, key string) error {
	delete(mrc.cache, key)
	return nil
}

// FlushAll clears all cache
func (mrc *MockRedisCache) FlushAll(ctx context.Context) error {
	mrc.cache = make(map[string]string)
	return nil
}

// Close closes the mock cache
func (mrc *MockRedisCache) Close() error {
	return nil
}

// MockAuditLedger implements AuditLedger interface for testing
type MockAuditLedger struct {
	votes []*models.Vote
}

// NewMockAuditLedger creates a new mock audit ledger
func NewMockAuditLedger() *MockAuditLedger {
	return &MockAuditLedger{
		votes: make([]*models.Vote, 0),
	}
}

// CommitVote commits a vote to the mock ledger
func (mal *MockAuditLedger) CommitVote(ctx context.Context, vote *models.Vote) error {
	mal.votes = append(mal.votes, vote)
	return nil
}

// GetCommittedVotes returns all committed votes
func (mal *MockAuditLedger) GetCommittedVotes() []*models.Vote {
	return mal.votes
}
