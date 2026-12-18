package crypto

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
)

// EncryptVote encrypts a vote plaintext using AES-256-GCM
// Returns: ciphertext (base64 encoded), nonce (base64 encoded), error
func EncryptVote(plaintext []byte, key [32]byte) (ciphertext string, nonce string, err error) {
	// Create AES cipher block
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return "", "", fmt.Errorf("failed to create cipher: %w", err)
	}

	// Create GCM mode (Galois/Counter Mode for AEAD)
	aesgcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", "", fmt.Errorf("failed to create GCM: %w", err)
	}

	// Generate random nonce (12 bytes for AES-GCM)
	nonceBytes := make([]byte, aesgcm.NonceSize())
	if _, err := rand.Read(nonceBytes); err != nil {
		return "", "", fmt.Errorf("failed to generate nonce: %w", err)
	}

	// Encrypt: ciphertext includes plaintext + authentication tag
	ciphertextBytes := aesgcm.Seal(nil, nonceBytes, plaintext, nil)

	// Return base64-encoded ciphertext and nonce
	return base64.StdEncoding.EncodeToString(ciphertextBytes),
		base64.StdEncoding.EncodeToString(nonceBytes),
		nil
}

// DecryptVote decrypts an AES-256-GCM encrypted vote
// Used for testing and official count (protected by HSM access control in prod)
func DecryptVote(ciphertextB64 string, nonceB64 string, key [32]byte) (plaintext []byte, err error) {
	// Decode base64
	ciphertextBytes, err := base64.StdEncoding.DecodeString(ciphertextB64)
	if err != nil {
		return nil, fmt.Errorf("failed to decode ciphertext: %w", err)
	}

	nonceBytes, err := base64.StdEncoding.DecodeString(nonceB64)
	if err != nil {
		return nil, fmt.Errorf("failed to decode nonce: %w", err)
	}

	// Create AES cipher
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return nil, fmt.Errorf("failed to create cipher: %w", err)
	}

	// Create GCM
	aesgcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, fmt.Errorf("failed to create GCM: %w", err)
	}

	// Validate nonce size
	if len(nonceBytes) != aesgcm.NonceSize() {
		return nil, fmt.Errorf("invalid nonce size: expected %d, got %d", aesgcm.NonceSize(), len(nonceBytes))
	}

	// Decrypt: will return error if authentication tag is invalid (tamper detection)
	plaintext, err = aesgcm.Open(nil, nonceBytes, ciphertextBytes, nil)
	if err != nil {
		return nil, fmt.Errorf("decryption failed (tampered?): %w", err)
	}

	return plaintext, nil
}

// ValidateEncryption checks if a ciphertext is valid AES-256-GCM format
func ValidateEncryption(ciphertextB64 string, nonceB64 string) error {
	if ciphertextB64 == "" {
		return errors.New("empty ciphertext")
	}
	if nonceB64 == "" {
		return errors.New("empty nonce")
	}

	// Attempt to decode base64 (validates format, not decrypt)
	ct, err := base64.StdEncoding.DecodeString(ciphertextB64)
	if err != nil {
		return fmt.Errorf("invalid ciphertext encoding: %w", err)
	}

	iv, err := base64.StdEncoding.DecodeString(nonceB64)
	if err != nil {
		return fmt.Errorf("invalid nonce encoding: %w", err)
	}

	if len(ct) <= 16 || len(iv) != 12 {
		return errors.New("invalid GCM lengths")
	}
	return nil
}
