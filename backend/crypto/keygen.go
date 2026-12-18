package crypto

import (
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"math/big"
	"time"
)

// DeriveSessionKey derives a unique session key for a kiosk on a given day
// Input: Master key (from HSM) + kiosk ID + date
// Output: 32-byte session key (changes daily, per kiosk)
// Property: If a session key leaks, only one day's votes from that kiosk are affected
func DeriveSessionKey(masterKey [32]byte, kioskID string, date time.Time) [32]byte {
	// KDF info: kiosk_id || date (YYYY-MM-DD)
	dateStr := date.Format("2006-01-02") // ISO 8601 format
	kdfInfo := fmt.Sprintf("vote_session_key||%s||%s", kioskID, dateStr)

	// For POC: simple KDF using SHA256
	// In production: use HKDF-SHA256 (golang.org/x/crypto/hkdf)
	kdfInput := append(masterKey[:], []byte(kdfInfo)...)
	hashResult := SHA256Hash(kdfInput)

	// Convert 64-char hex to 32-byte array
	var sessionKey [32]byte
	copy(sessionKey[:], []byte(hashResult)[:32])

	return sessionKey
}

// GenerateRandomIV generates a random 12-byte nonce for AES-GCM
// Must NEVER be reused with the same key
func GenerateRandomIV() ([12]byte, error) {
	var iv [12]byte
	_, err := rand.Read(iv[:])
	if err != nil {
		return iv, fmt.Errorf("failed to generate random IV: %w", err)
	}
	return iv, nil
}

// GenerateRandomIVBase64 generates random IV and returns as base64
func GenerateRandomIVBase64() (string, error) {
	iv, err := GenerateRandomIV()
	if err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(iv[:]), nil
}

// GenerateBlindingFactor generates a random blinding factor for Schnorr blind signatures
// Must be in range [1, n-1] where n is the order of the elliptic curve
// For POC: simple random big.Int
func GenerateBlindingFactor() (*big.Int, error) {
	// Use 256-bit random number
	randomBytes := make([]byte, 32)
	_, err := rand.Read(randomBytes)
	if err != nil {
		return nil, fmt.Errorf("failed to generate random bytes: %w", err)
	}

	// Convert to big.Int
	factor := new(big.Int).SetBytes(randomBytes)

	// Ensure non-zero (probability of collision: ~1 in 2^256)
	if factor.Sign() == 0 {
		return GenerateBlindingFactor() // Recursive, but extremely rare
	}

	return factor, nil
}

// GenerateRandomUUID generates a random UUID v4 for vote IDs
func GenerateRandomUUID() (string, error) {
	b := make([]byte, 16)
	_, err := rand.Read(b)
	if err != nil {
		return "", fmt.Errorf("failed to generate UUID: %w", err)
	}

	// Set version to 4 (random)
	b[6] = (b[6] & 0x0f) | 0x40

	// Set variant to RFC 4122
	b[8] = (b[8] & 0x3f) | 0x80

	// Format as UUID string
	uuid := fmt.Sprintf("%x-%x-%x-%x-%x",
		b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])

	return uuid, nil
}

// GenerateRandomBytes generates n random bytes (for general use)
func GenerateRandomBytes(n int) ([]byte, error) {
	b := make([]byte, n)
	_, err := rand.Read(b)
	if err != nil {
		return nil, fmt.Errorf("failed to generate random bytes: %w", err)
	}
	return b, nil
}

// GenerateRandomBytesBase64 generates random bytes and returns as base64
func GenerateRandomBytesBase64(n int) (string, error) {
	b, err := GenerateRandomBytes(n)
	if err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(b), nil
}
