package crypto

import (
	"crypto/ed25519"
	"crypto/rand"
)

// CryptoContext provides access to all cryptographic operations
// Allows for dependency injection and testing with mocks
type CryptoContext struct {
	demoKey        [32]byte
	HSMPublicKey   ed25519.PublicKey
	BlindSigScheme *BlindSignatureScheme
}

// NewCryptoContext creates a new crypto context with HSM public key
func NewCryptoContext(hsmPublicKey ed25519.PublicKey) *CryptoContext {
	var key [32]byte
	if _, err := rand.Read(key[:]); err != nil {
		panic(err)
	}
	return &CryptoContext{demoKey: key,
		HSMPublicKey:   hsmPublicKey,
		BlindSigScheme: NewBlindSignatureScheme(hsmPublicKey),
	}
}

// ValidateEncryption validates the format of an encrypted vote
func (cc *CryptoContext) ValidateEncryption(ciphertextB64 string, nonceB64 string) error {
	return ValidateEncryption(ciphertextB64, nonceB64)
}

// SignBlinded creates a blind signature
func (cc *CryptoContext) SignBlinded(message []byte) ([]byte, error) {
	// In POC: use Ed25519 signing
	// In production: would call HSM
	_, privKey, err := GenerateEd25519KeyPair()
	if err != nil {
		return nil, err
	}
	return SignVote(message, privKey), nil
}

// SHA256 hashes data
func (cc *CryptoContext) SHA256(data []byte) string {
	return SHA256Hash(data)
}
