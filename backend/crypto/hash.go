package crypto

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
)

// SHA256Hash computes SHA-256 hash of data
func SHA256Hash(data []byte) string {
	h := sha256.Sum256(data)
	return hex.EncodeToString(h[:])
}

// SHA256HashString hashes a string and returns hex-encoded hash
func SHA256HashString(data string) string {
	return SHA256Hash([]byte(data))
}

// CreateIdentityToken creates a hash-based identity token
// Input: biometric hash + Aadhaar VID token + timestamp
// Output: Irreversible identity token (used as key for nullification ledger)
func CreateIdentityToken(biometricHash string, aadhaarVIDToken string, timestamp int64) string {
	// Combine: biometric || VID || timestamp
	combined := fmt.Sprintf("%s||%s||%d", biometricHash, aadhaarVIDToken, timestamp)

	// Return SHA-256 hash
	return SHA256Hash([]byte(combined))
}

// CreateHashChainEntry creates the next entry in an immutable hash chain
// E_i = Hash(E_{i-1} || new_data)
// Used for audit trail tamper detection
func CreateHashChainEntry(prevHash string, newData []byte) string {
	// Combine: previous hash + new data
	combined := append([]byte(prevHash), newData...)

	// Return SHA-256 hash
	return SHA256Hash(combined)
}

// CreateReceiptHash generates a unique receipt identifier
// Input: vote ID + timestamp
// Output: Public receipt ID (does NOT reveal vote content or identity)
func CreateReceiptHash(voteID string, timestampStr string) string {
	combined := fmt.Sprintf("%s||%s", voteID, timestampStr)
	return SHA256Hash([]byte(combined))
}

// ComputeHMAC-SHA256 computes HMAC for vote packet authentication
// Detects tampering in transit
func ComputeHMACKey(key []byte, data []byte) string {
	// In production, use crypto/hmac with sha256
	// For POC, use simple approach: Hash(key || data || key)
	combined := append(append(key, data...), key...)
	return SHA256Hash(combined)
}

// VerifyHMAC verifies message authentication code
func VerifyHMAC(key []byte, data []byte, expectedMAC string) bool {
	computed := ComputeHMACKey(key, data)
	return computed == expectedMAC
}

// SignatureHashForNullification creates a hash of a blind signature for deduplication
// This hash is what gets stored in the nullification ledger (not the signature itself)
func SignatureHashForNullification(signature []byte) string {
	return SHA256Hash(signature)
}

// VoterAlreadyVotedKey creates the Redis key for nullification cache
func VoterAlreadyVotedKey(signatureHash string) string {
	return "voter:consumed:" + signatureHash
}
