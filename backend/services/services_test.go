package services

import (
	"context"
	"testing"
	"time"

	"voting-rights.eci.gov.in/crypto"
)

func TestAuthVerifyEligibleVoter_Happy(t *testing.T) {
	// Setup
	idProvider := NewMockIdentityProvider()
	db := NewMockStorage()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	authSvc := NewAuthService(idProvider, db, cryptoSuite)
	ctx := context.Background()

	// Test eligible voter
	req := &AuthRequest{
		AadhaarVID:           "VID001",
		PhotoHash:            "photo_hash_1",
		BiometricHash:        "biometric_hash",
		LivenessScore:        0.95,
		BlindedIdentityToken: []byte("blinded_token"),
		KioskID:              "kiosk_001",
		Timestamp:            time.Now(),
	}

	resp, err := authSvc.VerifyVoter(ctx, req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if resp.Status != "VERIFIED" {
		t.Errorf("expected VERIFIED, got %s", resp.Status)
	}

	if len(resp.BlindSignatureBlinded) == 0 {
		t.Error("expected blind signature, got none")
	}
}

func TestAuthVerifyLivenessCheckFail(t *testing.T) {
	// Setup
	idProvider := NewMockIdentityProvider()
	db := NewMockStorage()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	authSvc := NewAuthService(idProvider, db, cryptoSuite)
	ctx := context.Background()

	// Test low liveness score
	req := &AuthRequest{
		AadhaarVID:           "VID001",
		PhotoHash:            "photo_hash_1",
		BiometricHash:        "biometric_hash",
		LivenessScore:        0.50, // Below 0.85 threshold
		BlindedIdentityToken: []byte("blinded_token"),
		KioskID:              "kiosk_001",
		Timestamp:            time.Now(),
	}

	resp, err := authSvc.VerifyVoter(ctx, req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if resp.Status != "FLAGGED" {
		t.Errorf("expected FLAGGED, got %s", resp.Status)
	}
}

func TestAuthVerifyIneligibleVoter(t *testing.T) {
	// Setup
	idProvider := NewMockIdentityProvider()
	db := NewMockStorage()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	authSvc := NewAuthService(idProvider, db, cryptoSuite)
	ctx := context.Background()

	// Test ineligible voter
	req := &AuthRequest{
		AadhaarVID:           "VID999", // Not in eligible pool
		PhotoHash:            "photo_hash",
		BiometricHash:        "biometric_hash",
		LivenessScore:        0.95,
		BlindedIdentityToken: []byte("blinded_token"),
		KioskID:              "kiosk_001",
		Timestamp:            time.Now(),
	}

	resp, err := authSvc.VerifyVoter(ctx, req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if resp.Status != "REJECTED" {
		t.Errorf("expected REJECTED, got %s", resp.Status)
	}
}

func TestVoteSubmissionSuccess_Happy(t *testing.T) {
	// Setup
	db := NewMockStorage()
	cache := NewMockRedisCache()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	auditLedger := NewMockAuditLedger()
	voteSvc := NewVoteService(db, db, cache, cryptoSuite, auditLedger)
	ctx := context.Background()

	// Create encrypted vote
	key := [32]byte{}
	copy(key[:], []byte("test_key_32_bytes_long_________"))
	ciphertext, nonce, _ := crypto.EncryptVote([]byte("vote_content"), key)

	// Test vote submission
	req := &VoteRequest{
		VoteEncrypted:  ciphertext,
		VoteNonce:      nonce,
		BlindSignature: cryptoSuite.DemoCredential("voter-1", "kiosk_001", time.Now()),
		KioskID:        "kiosk_001",
		TimestampCast:  time.Now(),
		ReceiptPIN:     "1234",
	}

	resp, err := voteSvc.SubmitVote(ctx, req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if resp.Status != "RECORDED" {
		t.Errorf("expected RECORDED, got %s", resp.Status)
	}

	if resp.VoteID == "" {
		t.Error("vote ID should not be empty")
	}

	if resp.ReceiptID == "" {
		t.Error("receipt ID should not be empty")
	}

	// Verify vote was stored
	storedVote, _ := db.RetrieveVote(ctx, resp.VoteID)
	if storedVote == nil {
		t.Error("vote was not stored")
	}

	// Verify vote is encrypted (compare to plaintext)
	plaintext := []byte("vote_content")
	if len(storedVote.VoteEncrypted) == len(plaintext) {
		t.Errorf("vote should be encrypted, not plaintext")
	}
}

func TestVoteSubmissionDuplicateSignature(t *testing.T) {
	// Setup
	db := NewMockStorage()
	cache := NewMockRedisCache()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	auditLedger := NewMockAuditLedger()
	voteSvc := NewVoteService(db, db, cache, cryptoSuite, auditLedger)
	ctx := context.Background()

	// Create encrypted vote
	key := [32]byte{}
	copy(key[:], []byte("test_key_32_bytes_long_________"))
	ciphertext, nonce, _ := crypto.EncryptVote([]byte("vote_content"), key)

	// Submit first vote
	req := &VoteRequest{
		VoteEncrypted:  ciphertext,
		VoteNonce:      nonce,
		BlindSignature: cryptoSuite.DemoCredential("voter-1", "kiosk_001", time.Now()),
		KioskID:        "kiosk_001",
		TimestampCast:  time.Now(),
		ReceiptPIN:     "1234",
	}

	_, err := voteSvc.SubmitVote(ctx, req)
	if err != nil {
		t.Fatalf("first submission failed: %v", err)
	}

	// Submit duplicate (same blind signature)
	resp2, err := voteSvc.SubmitVote(ctx, req)
	if err == nil || resp2 != nil {
		t.Error("expected error on duplicate vote")
	}

	if !contains(err.Error(), "DUPLICATE_VOTE_DETECTED") {
		t.Errorf("expected DUPLICATE_VOTE_DETECTED error, got: %v", err)
	}
}

func TestNullificationCachePopulation(t *testing.T) {
	// Setup
	db := NewMockStorage()
	cache := NewMockRedisCache()
	nullSvc := NewNullificationService(db, cache)
	ctx := context.Background()

	sigHash := "test_signature_hash_1"

	// Mark as consumed
	err := nullSvc.MarkConsumed(ctx, sigHash, "CONSUMED", "VOTE_RECORDED")
	if err != nil {
		t.Fatalf("mark consumed failed: %v", err)
	}

	// Check cache
	cachedVal, _ := cache.Get(ctx, crypto.VoterAlreadyVotedKey(sigHash))
	if cachedVal != "CONSUMED" {
		t.Error("signature hash should be in cache")
	}

	// Check is consumed
	consumed, _ := nullSvc.IsConsumed(ctx, sigHash)
	if !consumed {
		t.Error("should be marked as consumed")
	}
}

func TestReceiptIDUnique(t *testing.T) {
	// Test that different votes generate different receipt IDs
	voteID1 := "vote_1"
	voteID2 := "vote_2"
	timestamp1 := time.Now().String()
	timestamp2 := time.Now().Add(time.Second).String()

	receipt1 := crypto.CreateReceiptHash(voteID1, timestamp1)
	receipt2 := crypto.CreateReceiptHash(voteID2, timestamp2)

	if receipt1 == receipt2 {
		t.Error("different votes should have different receipt IDs")
	}

	if len(receipt1) != 64 {
		t.Errorf("receipt ID should be 64 chars (SHA256), got %d", len(receipt1))
	}
}

func TestEndToEndVoterJourney(t *testing.T) {
	// Setup complete system
	idProvider := NewMockIdentityProvider()
	db := NewMockStorage()
	cache := NewMockRedisCache()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	auditLedger := NewMockAuditLedger()

	authSvc := NewAuthService(idProvider, db, cryptoSuite)
	voteSvc := NewVoteService(db, db, cache, cryptoSuite, auditLedger)
	ctx := context.Background()

	// Step 1: Voter authentication
	authReq := &AuthRequest{
		AadhaarVID:           "VID001",
		PhotoHash:            "photo_hash_1",
		BiometricHash:        "biometric_hash",
		LivenessScore:        0.95,
		BlindedIdentityToken: []byte("blinded_token"),
		KioskID:              "kiosk_001",
		Timestamp:            time.Now(),
	}

	authResp, err := authSvc.VerifyVoter(ctx, authReq)
	if err != nil || authResp.Status != "VERIFIED" {
		t.Fatalf("auth failed: %v", err)
	}

	// Step 2: Vote submission
	key := [32]byte{}
	copy(key[:], []byte("test_key_32_bytes_long_________"))
	ciphertext, nonce, _ := crypto.EncryptVote([]byte("vote_content"), key)

	voteReq := &VoteRequest{
		VoteEncrypted:  ciphertext,
		VoteNonce:      nonce,
		BlindSignature: authResp.BlindSignatureBlinded,
		KioskID:        "kiosk_001",
		TimestampCast:  time.Now(),
		ReceiptPIN:     "1234",
	}

	voteResp, err := voteSvc.SubmitVote(ctx, voteReq)
	if err != nil || voteResp.Status != "RECORDED" {
		t.Fatalf("vote submission failed: %v", err)
	}

	// Step 3: Verify duplicate is prevented
	_, err = voteSvc.SubmitVote(ctx, voteReq)
	if err == nil {
		t.Error("duplicate vote should be rejected")
	}

	t.Logf("End-to-end test passed: auth VERIFIED, vote RECORDED, duplicate REJECTED")
}

// Helper function
func contains(str, substr string) bool {
	return len(str) > 0 && len(substr) > 0 &&
		(str == substr || len(str) >= len(substr) && (str[:len(substr)] == substr || str[len(str)-len(substr):] == substr || findSubstring(str, substr)))
}

func findSubstring(str, substr string) bool {
	for i := 0; i < len(str)-len(substr)+1; i++ {
		if str[i:i+len(substr)] == substr {
			return true
		}
	}
	return false
}

func TestDemoAuthorization(t *testing.T) {
	cc := crypto.NewDemoContext([32]byte{1})
	now := time.Now()
	token := cc.DemoCredential("v1", "k1", now)
	first, ok := cc.CheckDemoCredential(token, "k1", now)
	second, again := cc.CheckDemoCredential(cc.DemoCredential("v1", "k2", now.Add(-time.Minute)), "k2", now)
	if !ok || !again || first != second {
		t.Fatal("reissue changed deduplication key")
	}
	if _, ok := cc.CheckDemoCredential(token, "k2", now); ok {
		t.Fatal("wrong kiosk")
	}
	if _, ok := cc.CheckDemoCredential(token, "k1", now.Add(10*time.Minute)); ok {
		t.Fatal("expired")
	}
	token[10] ^= 1
	if _, ok := cc.CheckDemoCredential(token, "k1", now); ok {
		t.Fatal("tampered")
	}
}

func TestRecoveryAfterLostResponse(t *testing.T) {
	db := NewMockStorage()
	cc := crypto.NewDemoContext([32]byte{1})
	svc := NewVoteService(db, db, nil, cc, nil)
	ct, iv, err := crypto.EncryptVote([]byte("demo"), [32]byte{1})
	if err != nil {
		t.Fatal(err)
	}
	req := &VoteRequest{RequestID: "00112233445566778899aabbccddeeff", KioskID: "a", BlindSignature: cc.DemoCredential("v", "a", time.Now()), VoteEncrypted: ct, VoteNonce: iv}
	ctx := context.Background()
	first, err := svc.SubmitVote(ctx, req)
	if err != nil {
		t.Fatal(err)
	}
	recovered, err := svc.SubmitVote(ctx, req)
	if err != nil || *recovered != *first || len(db.votes) != 1 {
		t.Fatal("failed exact replay", err)
	}
	req.VoteEncrypted, req.VoteNonce, _ = crypto.EncryptVote([]byte("different"), [32]byte{1})
	if _, err := svc.SubmitVote(ctx, req); err != ErrDuplicate {
		t.Fatal("conflicting replay", err)
	}
}
