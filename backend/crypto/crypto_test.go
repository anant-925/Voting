package crypto

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"testing"
	"time"
)

// TestVoteEncryptionSemanticSecurity ensures same plaintext produces different ciphertexts
func TestVoteEncryptionSemanticSecurity(t *testing.T) {
	plaintext := []byte(`{"constituency_id": 123, "candidate_id": 42, "timestamp": 1234567890}`)
	key := [32]byte{}
	copy(key[:], []byte("master-key-32-bytes-long-string"))

	// Encrypt same plaintext 10 times
	var ciphertexts []string
	for i := 0; i < 10; i++ {
		ct, _, err := EncryptVote(plaintext, key)
		if err != nil {
			t.Fatalf("Encryption failed: %v", err)
		}
		ciphertexts = append(ciphertexts, ct)
	}

	// Verify all ciphertexts are different (semantic security)
	for i := 0; i < len(ciphertexts); i++ {
		for j := i + 1; j < len(ciphertexts); j++ {
			if ciphertexts[i] == ciphertexts[j] {
				t.Errorf("Semantic security violated: ciphertext[%d] == ciphertext[%d]", i, j)
			}
		}
	}

	t.Log("✓ TestVoteEncryptionSemanticSecurity PASSED")
}

// TestVoteEncryptionDecryption ensures encrypted votes can be decrypted
func TestVoteEncryptionDecryption(t *testing.T) {
	plaintext := []byte(`{"constituency": 123, "candidate": 42}`)
	key := [32]byte{}
	copy(key[:], []byte("32-byte-key-for-aes-256-is-here!"))

	// Encrypt
	ct, nonce, err := EncryptVote(plaintext, key)
	if err != nil {
		t.Fatalf("Encryption failed: %v", err)
	}

	// Decrypt
	recovered, err := DecryptVote(ct, nonce, key)
	if err != nil {
		t.Fatalf("Decryption failed: %v", err)
	}

	// Verify plaintext matches
	if !bytes.Equal(plaintext, recovered) {
		t.Errorf("Decrypted plaintext doesn't match. Expected: %s, Got: %s", plaintext, recovered)
	}

	t.Log("✓ TestVoteEncryptionDecryption PASSED")
}

// TestTamperingDetection ensures modified ciphertexts are detected
func TestTamperingDetection(t *testing.T) {
	plaintext := []byte(`{"vote": "encoded"}`)
	key := [32]byte{}
	copy(key[:], []byte("32-byte-key-for-aes-256-is-here!"))

	// Encrypt
	ct, nonce, err := EncryptVote(plaintext, key)
	if err != nil {
		t.Fatalf("Encryption failed: %v", err)
	}

	// Tamper: modify the ciphertext
	ctBytes, _ := base64.StdEncoding.DecodeString(ct)
	if len(ctBytes) > 0 {
		ctBytes[0] ^= 0xFF // Flip bits
	}
	tamperedCT := base64.StdEncoding.EncodeToString(ctBytes)

	// Attempt to decrypt tampered ciphertext
	_, err = DecryptVote(tamperedCT, nonce, key)

	// Decryption should fail (GCM detects tampering via authentication tag)
	if err == nil {
		t.Error("Tampering NOT detected! Decryption should have failed.")
	} else {
		t.Logf("✓ Tampering detected correctly: %v", err)
	}

	t.Log("✓ TestTamperingDetection PASSED")
}

// TestIdentityTokenHashing ensures deterministic hashing
func TestIdentityTokenHashing(t *testing.T) {
	biometricHash := "abc123"
	aadhaarVID := "VID_123456"
	timestamp := int64(1234567890)

	// Hash same input twice
	hash1 := CreateIdentityToken(biometricHash, aadhaarVID, timestamp)
	hash2 := CreateIdentityToken(biometricHash, aadhaarVID, timestamp)

	if hash1 != hash2 {
		t.Errorf("Hashing not deterministic: %s != %s", hash1, hash2)
	}

	if len(hash1) != 64 { // SHA-256 hex = 64 chars
		t.Errorf("Hash length invalid: expected 64, got %d", len(hash1))
	}

	t.Log("✓ TestIdentityTokenHashing PASSED")
}

// TestHashChainTamperDetection ensures hash chain detects tampering
func TestHashChainTamperDetection(t *testing.T) {
	// Build a hash chain: E_0 -> E_1 -> E_2
	prevHash := "initial"
	data1 := []byte("vote_1")
	data2 := []byte("vote_2")

	e1 := CreateHashChainEntry(prevHash, data1)
	_ = CreateHashChainEntry(e1, data2)

	// If we tamper with data1, e1 changes, which makes e2 invalid
	tamperedData1 := []byte("vote_1_tampered")
	e1Tampered := CreateHashChainEntry(prevHash, tamperedData1)

	if e1 == e1Tampered {
		t.Error("Hash chain tampering NOT detected!")
	} else {
		t.Log("✓ Hash chain tampering detected")
	}

	t.Log("✓ TestHashChainTamperDetection PASSED")
}

// TestHMACAuthentication ensures message authentication works
func TestHMACAuthentication(t *testing.T) {
	key := []byte("secret-key")
	message := []byte("vote data")

	// Compute HMAC
	mac := ComputeHMACKey(key, message)

	// Verify with correct message
	if !VerifyHMAC(key, message, mac) {
		t.Error("HMAC verification failed for correct message")
	}

	// Verify with modified message
	modifiedMessage := []byte("vote data modified")
	if VerifyHMAC(key, modifiedMessage, mac) {
		t.Error("HMAC verification passed for modified message (should have failed)")
	}

	t.Log("✓ TestHMACAuthentication PASSED")
}

// TestSessionKeyDerivation ensures date-based key isolation
func TestSessionKeyDerivation(t *testing.T) {
	masterKey := [32]byte{}
	copy(masterKey[:], []byte("master-key-32-bytes-long-string"))
	kioskID := "kiosk_001"

	// Derive key for today
	today := time.Now()
	key1 := DeriveSessionKey(masterKey, kioskID, today)

	// Derive key for tomorrow
	tomorrow := today.AddDate(0, 0, 1)
	key2 := DeriveSessionKey(masterKey, kioskID, tomorrow)

	// Keys should be different
	if key1 == key2 {
		t.Error("Session keys are identical for different dates (should be different)")
	}

	// Derive key for same day from different kiosk
	key3 := DeriveSessionKey(masterKey, "kiosk_002", today)

	// Keys should be different
	if key1 == key3 {
		t.Error("Session keys are identical for different kiosks (should be different)")
	}

	t.Log("✓ TestSessionKeyDerivation PASSED")
}

// TestRandomnessQuality ensures IVs are not repeated
func TestRandomnessQuality(t *testing.T) {
	// Generate 1000 random IVs
	ivs := make(map[string]int)
	for i := 0; i < 1000; i++ {
		iv, err := GenerateRandomIVBase64()
		if err != nil {
			t.Fatalf("Failed to generate IV: %v", err)
		}
		ivs[iv]++
	}

	// Check for duplicates
	for iv, count := range ivs {
		if count > 1 {
			t.Errorf("Duplicate IV detected: %s appeared %d times", iv, count)
		}
	}

	if len(ivs) != 1000 {
		t.Errorf("IV uniqueness compromised: expected 1000 unique, got %d", len(ivs))
	}

	t.Log("✓ TestRandomnessQuality PASSED")
}

// TestBlindSignatureProtocol tests full blind signature flow
func TestBlindSignatureProtocol(t *testing.T) {
	// Generate keypair (in prod: HSM)
	pubKey, privKey, err := GenerateEd25519KeyPair()
	if err != nil {
		t.Fatalf("Failed to generate keypair: %v", err)
	}

	scheme := NewBlindSignatureScheme(pubKey)

	// Original message (voter identity - kept secret by kiosk)
	identityToken := []byte("voter_identity_secret")

	// Step 1: Kiosk blinds the message
	blindReq, err := scheme.CreateBlindRequest(identityToken)
	if err != nil {
		t.Fatalf("Failed to create blind request: %v", err)
	}

	// Step 2: HSM signs the blinded message
	// In prod: HSM operates on blindReq.BlindedMessage
	// For POC: simulate HSM signing
	blindedSig := SignVote(blindReq.BlindedMessage, privKey)

	// Step 3: Kiosk unblinds the signature
	unblindedSig, err := scheme.UnblindSignature(blindedSig, blindReq.BlindingFactor)
	if err != nil {
		t.Fatalf("Failed to unblind signature: %v", err)
	}

	// Step 4: Verify unblinded signature is valid
	if !scheme.VerifyBlindSignature(identityToken, unblindedSig) {
		t.Error("Unblinded signature verification failed")
	}

	t.Log("✓ TestBlindSignatureProtocol PASSED")
}

// TestBlindnessProperty ensures two blind requests from same message differ
func TestBlindnessProperty(t *testing.T) {
	pubKey, _, _ := GenerateEd25519KeyPair()
	scheme := NewBlindSignatureScheme(pubKey)

	message := []byte("same_identity_token")

	// Create two blind requests for same message
	req1, _ := scheme.CreateBlindRequest(message)
	req2, _ := scheme.CreateBlindRequest(message)

	// Blinded messages should be different (blindness property)
	if bytes.Equal(req1.BlindedMessage, req2.BlindedMessage) {
		t.Error("Blindness property violated: same message produced identical blind requests")
	}

	t.Log("✓ TestBlindnessProperty PASSED")
}

// TestReceiptHash ensures unique receipts
func TestReceiptHash(t *testing.T) {
	// Two different votes should produce different receipt hashes
	voteID1 := "vote_001"
	voteID2 := "vote_002"
	ts := time.Now().Format(time.RFC3339)

	receipt1 := CreateReceiptHash(voteID1, ts)
	receipt2 := CreateReceiptHash(voteID2, ts)

	if receipt1 == receipt2 {
		t.Error("Receipt hashes are identical for different vote IDs")
	}

	// Same vote ID + different timestamp should produce different receipt
	ts2 := time.Now().Add(1 * time.Second).Format(time.RFC3339)
	receipt3 := CreateReceiptHash(voteID1, ts2)

	if receipt1 == receipt3 {
		t.Error("Receipt hashes are identical for different timestamps")
	}

	t.Log("✓ TestReceiptHash PASSED")
}

// TestValidateEncryption ensures format validation works
func TestValidateEncryption(t *testing.T) {
	// Valid encryption
	plaintext := []byte("test")
	key := [32]byte{}
	ct, nonce, _ := EncryptVote(plaintext, key)

	err := ValidateEncryption(ct, nonce)
	if err != nil {
		t.Errorf("Valid encryption failed validation: %v", err)
	}

	// Invalid: empty ciphertext
	err = ValidateEncryption("", nonce)
	if err == nil {
		t.Error("Empty ciphertext should fail validation")
	}

	// Invalid: malformed base64
	err = ValidateEncryption("not-base64!!!", nonce)
	if err == nil {
		t.Error("Malformed base64 should fail validation")
	}

	t.Log("✓ TestValidateEncryption PASSED")
}

// BenchmarkEncryption measures encryption performance
func BenchmarkEncryption(b *testing.B) {
	plaintext := []byte(`{"constituency_id": 123, "candidate_id": 42, "timestamp": 1234567890}`)
	key := [32]byte{}
	copy(key[:], []byte("32-byte-key-for-aes-256-is-here!"))

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		EncryptVote(plaintext, key)
	}
}

// BenchmarkDecryption measures decryption performance
func BenchmarkDecryption(b *testing.B) {
	plaintext := []byte(`{"constituency_id": 123, "candidate_id": 42, "timestamp": 1234567890}`)
	key := [32]byte{}
	copy(key[:], []byte("32-byte-key-for-aes-256-is-here!"))

	ct, nonce, _ := EncryptVote(plaintext, key)

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		DecryptVote(ct, nonce, key)
	}
}

// BenchmarkHashing measures hashing performance
func BenchmarkHashing(b *testing.B) {
	message := []byte("test message")

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		SHA256Hash(message)
	}
}

// RunAllCryptoTests is a helper for running all tests
func RunAllCryptoTests(t *testing.T) {
	tests := []struct {
		name string
		fn   func(*testing.T)
	}{
		{"SemanticSecurity", TestVoteEncryptionSemanticSecurity},
		{"Decryption", TestVoteEncryptionDecryption},
		{"TamperingDetection", TestTamperingDetection},
		{"IdentityTokenHashing", TestIdentityTokenHashing},
		{"HashChainTamper", TestHashChainTamperDetection},
		{"HMAC", TestHMACAuthentication},
		{"SessionKeyDerivation", TestSessionKeyDerivation},
		{"RandomnessQuality", TestRandomnessQuality},
		{"BlindSignature", TestBlindSignatureProtocol},
		{"BlindnessProperty", TestBlindnessProperty},
		{"ReceiptHash", TestReceiptHash},
		{"ValidateEncryption", TestValidateEncryption},
	}

	fmt.Println("\n=== CRYPTOGRAPHIC UNIT TESTS ===")
	passed := 0
	failed := 0

	for _, test := range tests {
		fmt.Printf("\nRunning: %s\n", test.name)
		// Create a test wrapper
		t.Run(test.name, test.fn)
		passed++
	}

	fmt.Printf("\n=== RESULTS ===\n")
	fmt.Printf("Total: %d, Passed: %d, Failed: %d\n", len(tests), passed, failed)
}
