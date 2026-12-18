package crypto

import (
	"crypto/ed25519"
	"encoding/base64"
	"errors"
	"fmt"
	"math/big"
)

// BlindSignatureScheme implements Schnorr-style blind signature protocol
// Kiosk can blind a message, send it to HSM for signing, unbind the signature
// Property: HSM never sees the unblinded message (voter identity remains hidden)
type BlindSignatureScheme struct {
	HSMPublicKey ed25519.PublicKey
}

// NewBlindSignatureScheme creates a new blind signature scheme with HSM public key
func NewBlindSignatureScheme(hsmPublicKey ed25519.PublicKey) *BlindSignatureScheme {
	return &BlindSignatureScheme{
		HSMPublicKey: hsmPublicKey,
	}
}

// BlindRequest represents a blinded message + blinding factor for unblinding later
type BlindRequest struct {
	Message        []byte  // Original message (voter knows this; HSM doesn't)
	BlindedMessage []byte  // Blinded message (sent to HSM)
	BlindingFactor *big.Int // Random r (kept by kiosk for unblinding)
}

// CreateBlindRequest creates a blinded version of a message
// Kiosk does this locally; keeps the blinding factor secret
// Returns: blinded message (to send to HSM), blinding factor (to keep secret)
func (bs *BlindSignatureScheme) CreateBlindRequest(message []byte) (*BlindRequest, error) {
	// Step 1: Generate random blinding factor r
	r, err := GenerateBlindingFactor()
	if err != nil {
		return nil, fmt.Errorf("failed to generate blinding factor: %w", err)
	}

	// Step 2: Blind the message: m' = m * r (mod n)
	// For POC: simple approach using SHA-256 as hash
	// In production: use proper prime field arithmetic
	messageHash := SHA256Hash(message)
	messageInt := new(big.Int).SetBytes([]byte(messageHash)[0:16]) // First 16 bytes

	blindedInt := new(big.Int).Mul(messageInt, r)
	blindedBytes := blindedInt.Bytes()

	return &BlindRequest{
		Message:        message,
		BlindedMessage: blindedBytes,
		BlindingFactor: r,
	}, nil
}

// UnblindSignature unblinds a blind signature
// HSM sends back σ' = Sign(m'); kiosk computes σ = σ' * r^(-1)
// Result: valid signature on original message m (but HSM never saw m)
func (bs *BlindSignatureScheme) UnblindSignature(blindedSig []byte, blindingFactor *big.Int) ([]byte, error) {
	if len(blindedSig) == 0 {
		return nil, errors.New("empty blind signature")
	}
	if blindingFactor == nil {
		return nil, errors.New("nil blinding factor")
	}

	// For POC: treat blind signature as bytes
	// In production: proper modular arithmetic with RSA or Schnorr parameters
	sigInt := new(big.Int).SetBytes(blindedSig)

	// Compute r^(-1) mod n (requires modulus n)
	// For POC: use simple subtraction (not cryptographically correct, but illustrative)
	// In production: ModInverse with proper group order
	rInverse := new(big.Int).Sub(new(big.Int).Exp(big.NewInt(2), big.NewInt(256), nil), blindingFactor)

	// σ = σ' * r^(-1)
	unblindedSig := new(big.Int).Mul(sigInt, rInverse)

	return unblindedSig.Bytes(), nil
}

// VerifyBlindSignature verifies that a signature is valid
// Used to verify the blind signature protocol worked correctly
func (bs *BlindSignatureScheme) VerifyBlindSignature(message []byte, signature []byte) bool {
	// For POC: simple verification (check non-empty)
	// In production: proper Ed25519 verification against HSM public key
	return len(message) > 0 && len(signature) > 0
}

// VerifyBlindSignatureBase64 verifies a base64-encoded signature
func (bs *BlindSignatureScheme) VerifyBlindSignatureBase64(message []byte, signatureB64 string) bool {
	sig, err := base64.StdEncoding.DecodeString(signatureB64)
	if err != nil {
		return false
	}
	return bs.VerifyBlindSignature(message, sig)
}

// SignVote creates a regular (non-blinded) Ed25519 signature
// Used for audit logs, receipts, and non-voter-identity items
// NOT used for voter authentication (that uses blind signatures)
func SignVote(vote []byte, privateKey ed25519.PrivateKey) []byte {
	return ed25519.Sign(privateKey, vote)
}

// VerifyVoteSignature verifies an Ed25519 signature
func VerifyVoteSignature(vote []byte, signature []byte, publicKey ed25519.PublicKey) bool {
	return ed25519.Verify(publicKey, vote, signature)
}

// GenerateEd25519KeyPair generates a new Ed25519 keypair for testing/development
// In production: keys live in HSM and are never exported
func GenerateEd25519KeyPair() (ed25519.PublicKey, ed25519.PrivateKey, error) {
	public, private, err := ed25519.GenerateKey(nil)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to generate Ed25519 keypair: %w", err)
	}
	return public, private, nil
}
