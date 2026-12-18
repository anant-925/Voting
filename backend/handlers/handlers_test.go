package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"voting-rights.eci.gov.in/crypto"
	"voting-rights.eci.gov.in/models"
	"voting-rights.eci.gov.in/services"
)

// TestHealthCheck verifies the health endpoint
func TestHealthCheck(t *testing.T) {
	req, err := http.NewRequest("GET", "/health", nil)
	if err != nil {
		t.Fatal(err)
	}

	rr := httptest.NewRecorder()
	handler := http.HandlerFunc(HandleHealthCheck)
	handler.ServeHTTP(rr, req)

	if status := rr.Code; status != http.StatusOK {
		t.Errorf("handler returned wrong status code: got %v want %v", status, http.StatusOK)
	}

	var resp map[string]interface{}
	if err := json.Unmarshal(rr.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}

	if resp["status"] != "ok" {
		t.Errorf("expected status 'ok', got %v", resp["status"])
	}

	if resp["version"] == nil {
		t.Error("expected version in response")
	}

	if resp["timestamp"] == nil {
		t.Error("expected timestamp in response")
	}
}

// TestVerifyReceipt_Found tests successful receipt verification
func TestVerifyReceipt_Found(t *testing.T) {
	// Setup mock services
	mockStorage := services.NewMockStorage()
	mockCache := services.NewMockRedisCache()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	mockAudit := services.NewMockAuditLedger()

	voteSvc := services.NewVoteService(mockStorage, mockStorage, mockCache, cryptoSuite, mockAudit)

	// Create and store a vote
	voteID := "vote_test_001"
	receiptID := crypto.CreateReceiptHash(voteID, time.Now().String())
	receiptPIN := "1234"
	receiptPINHash := cryptoSuite.ReceiptMAC(receiptID, receiptPIN)

	vote := &models.Vote{
		VoteID:            voteID,
		VoteEncrypted:     []byte("encrypted_vote"),
		VoteNonce:         []byte("nonce"),
		VoteSignatureHash: "sig_hash",
		KioskID:           "kiosk_001",
		TimestampCast:     time.Now(),
		ReceiptPINHash:    receiptPINHash,
		ReceiptID:         receiptID,
	}
	mockStorage.StoreVote(context.Background(), vote)

	// Test request variables
	// Note: In real implementation, the handler would be wrapped with middleware
	// For this test, we verify the service logic works
	resp, err := voteSvc.VerifyReceipt(context.Background(), receiptID, receiptPIN)
	if err != nil {
		t.Fatalf("VerifyReceipt failed: %v", err)
	}

	if omitted, err := voteSvc.VerifyReceipt(context.Background(), receiptID, ""); err != nil || omitted.Found {
		t.Fatal("missing PIN accepted")
	}
	if !resp.Found {
		t.Error("expected receipt to be found")
	}

	if resp.Counted {
		t.Error("storage does not prove counting")
	}
}

// TestVerifyReceipt_NotFound tests receipt not found scenario
func TestVerifyReceipt_NotFound(t *testing.T) {
	mockStorage := services.NewMockStorage()
	mockCache := services.NewMockRedisCache()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	mockAudit := services.NewMockAuditLedger()

	voteSvc := services.NewVoteService(mockStorage, mockStorage, mockCache, cryptoSuite, mockAudit)

	// Test with non-existent receipt
	resp, err := voteSvc.VerifyReceipt(context.Background(), "invalid_receipt_id", "")
	if err != nil {
		t.Fatalf("VerifyReceipt failed: %v", err)
	}

	if resp.Found {
		t.Error("expected receipt not to be found")
	}

	if resp.Counted {
		t.Error("expected vote not to be counted")
	}
}

// TestVerifyReceipt_InvalidPIN tests incorrect PIN
func TestVerifyReceipt_InvalidPIN(t *testing.T) {
	mockStorage := services.NewMockStorage()
	mockCache := services.NewMockRedisCache()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	mockAudit := services.NewMockAuditLedger()

	voteSvc := services.NewVoteService(mockStorage, mockStorage, mockCache, cryptoSuite, mockAudit)

	// Create and store a vote with PIN
	voteID := "vote_test_002"
	receiptID := crypto.CreateReceiptHash(voteID, time.Now().String())
	receiptPIN := "1234"
	receiptPINHash := cryptoSuite.ReceiptMAC(receiptID, receiptPIN)

	vote := &models.Vote{
		VoteID:            voteID,
		VoteEncrypted:     []byte("encrypted_vote"),
		VoteNonce:         []byte("nonce"),
		VoteSignatureHash: "sig_hash_2",
		KioskID:           "kiosk_001",
		TimestampCast:     time.Now(),
		ReceiptPINHash:    receiptPINHash,
		ReceiptID:         receiptID,
	}
	mockStorage.StoreVote(context.Background(), vote)

	// Test with wrong PIN
	resp, err := voteSvc.VerifyReceipt(context.Background(), receiptID, "9999")
	if err != nil {
		t.Fatalf("VerifyReceipt failed: %v", err)
	}

	if resp.Found {
		t.Error("expected receipt not to be found (wrong PIN should look like not found)")
	}
}

// TestSubmitVote_Success tests successful vote submission
func TestSubmitVote_Success(t *testing.T) {
	mockStorage := services.NewMockStorage()
	mockCache := services.NewMockRedisCache()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	mockAudit := services.NewMockAuditLedger()

	voteSvc := services.NewVoteService(mockStorage, mockStorage, mockCache, cryptoSuite, mockAudit)

	// Create encrypted vote
	key := [32]byte{}
	copy(key[:], []byte("test_key_32_bytes_long_________"))
	ciphertext, nonce, _ := crypto.EncryptVote([]byte("vote_content"), key)

	// Already encoded by EncryptVote
	encryptedB64 := ciphertext
	nonceB64 := nonce

	req := &services.VoteRequest{
		VoteEncrypted:  encryptedB64,
		VoteNonce:      nonceB64,
		BlindSignature: cryptoSuite.DemoCredential("voter-1", "kiosk_001", time.Now()),
		KioskID:        "kiosk_001",
		TimestampCast:  time.Now(),
		ReceiptPIN:     "1234",
	}

	resp, err := voteSvc.SubmitVote(context.Background(), req)
	if err != nil {
		t.Fatalf("SubmitVote failed: %v", err)
	}

	if resp.Status != "RECORDED" {
		t.Errorf("expected status RECORDED, got %s", resp.Status)
	}

	if resp.VoteID == "" {
		t.Error("expected VoteID in response")
	}

	if resp.ReceiptID == "" {
		t.Error("expected ReceiptID in response")
	}
}

// TestSubmitVote_Duplicate tests duplicate vote prevention
func TestSubmitVote_Duplicate(t *testing.T) {
	mockStorage := services.NewMockStorage()
	mockCache := services.NewMockRedisCache()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)
	mockAudit := services.NewMockAuditLedger()

	voteSvc := services.NewVoteService(mockStorage, mockStorage, mockCache, cryptoSuite, mockAudit)

	// Create encrypted vote
	key := [32]byte{}
	copy(key[:], []byte("test_key_32_bytes_long_________"))
	ciphertext, nonce, _ := crypto.EncryptVote([]byte("vote_content"), key)

	encryptedB64 := ciphertext
	nonceB64 := nonce

	req := &services.VoteRequest{
		VoteEncrypted:  encryptedB64,
		VoteNonce:      nonceB64,
		BlindSignature: cryptoSuite.DemoCredential("voter-1", "kiosk_001", time.Now()),
		KioskID:        "kiosk_001",
		TimestampCast:  time.Now(),
		ReceiptPIN:     "1234",
	}

	// First submission
	resp1, err1 := voteSvc.SubmitVote(context.Background(), req)
	if err1 != nil {
		t.Fatalf("first SubmitVote failed: %v", err1)
	}

	if resp1.Status != "RECORDED" {
		t.Errorf("first vote should be RECORDED")
	}

	// Second submission (duplicate)
	resp2, err2 := voteSvc.SubmitVote(context.Background(), req)
	if err2 == nil {
		t.Error("expected error on duplicate vote")
	}

	if resp2 != nil {
		t.Error("expected nil response on duplicate vote")
	}
}

// TestAuthVerify_Success tests successful voter authentication
func TestAuthVerify_Success(t *testing.T) {
	idProvider := services.NewMockIdentityProvider()
	mockStorage := services.NewMockStorage()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)

	authSvc := services.NewAuthService(idProvider, mockStorage, cryptoSuite)

	req := &services.AuthRequest{
		AadhaarVID:           "VID001",
		PhotoHash:            "photo_hash_1",
		BiometricHash:        "biometric_hash",
		LivenessScore:        0.95,
		BlindedIdentityToken: []byte("blinded_token"),
		KioskID:              "kiosk_001",
		Timestamp:            time.Now(),
	}

	resp, err := authSvc.VerifyVoter(context.Background(), req)
	if err != nil {
		t.Fatalf("VerifyVoter failed: %v", err)
	}

	if resp.Status != "VERIFIED" {
		t.Errorf("expected status VERIFIED, got %s", resp.Status)
	}

	if len(resp.BlindSignatureBlinded) == 0 {
		t.Error("expected blind signature in response")
	}
}

// TestAuthVerify_Ineligible tests ineligible voter rejection
func TestAuthVerify_Ineligible(t *testing.T) {
	idProvider := services.NewMockIdentityProvider()
	mockStorage := services.NewMockStorage()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)

	authSvc := services.NewAuthService(idProvider, mockStorage, cryptoSuite)

	req := &services.AuthRequest{
		AadhaarVID:           "VID999", // Not eligible
		PhotoHash:            "photo_hash",
		BiometricHash:        "biometric_hash",
		LivenessScore:        0.95,
		BlindedIdentityToken: []byte("blinded_token"),
		KioskID:              "kiosk_001",
		Timestamp:            time.Now(),
	}

	resp, err := authSvc.VerifyVoter(context.Background(), req)
	if err != nil {
		t.Fatalf("VerifyVoter failed: %v", err)
	}

	if resp.Status != "REJECTED" {
		t.Errorf("expected status REJECTED, got %s", resp.Status)
	}
}

// TestAuthVerify_LowLiveness tests low liveness score
func TestAuthVerify_LowLiveness(t *testing.T) {
	idProvider := services.NewMockIdentityProvider()
	mockStorage := services.NewMockStorage()
	hsmKey, _, _ := crypto.GenerateEd25519KeyPair()
	cryptoSuite := crypto.NewCryptoContext(hsmKey)

	authSvc := services.NewAuthService(idProvider, mockStorage, cryptoSuite)

	req := &services.AuthRequest{
		AadhaarVID:           "VID001",
		PhotoHash:            "photo_hash",
		BiometricHash:        "biometric_hash",
		LivenessScore:        0.50, // Below threshold
		BlindedIdentityToken: []byte("blinded_token"),
		KioskID:              "kiosk_001",
		Timestamp:            time.Now(),
	}

	resp, err := authSvc.VerifyVoter(context.Background(), req)
	if err != nil {
		t.Fatalf("VerifyVoter failed: %v", err)
	}

	if resp.Status != "FLAGGED" {
		t.Errorf("expected status FLAGGED, got %s", resp.Status)
	}
}
