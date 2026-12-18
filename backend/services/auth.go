package services

import (
	"context"

	"fmt"
	"time"

	"voting-rights.eci.gov.in/crypto"
	"voting-rights.eci.gov.in/models"
	"voting-rights.eci.gov.in/storage"
)

// AuthRequest represents a voter authentication request
type AuthRequest struct {
	AadhaarVID           string    `json:"aadhaar_vid"`
	PhotoHash            string    `json:"photo_hash"`
	BiometricHash        string    `json:"biometric_hash"`
	LivenessScore        float64   `json:"liveness_score"`
	BlindedIdentityToken []byte    `json:"blinded_identity_token"`
	KioskID              string    `json:"kiosk_id"`
	Timestamp            time.Time `json:"timestamp"`
}

// AuthResponse represents a voter authentication response
type AuthResponse struct {
	Status                string `json:"status"` // "VERIFIED", "REJECTED", "FLAGGED", "INELIGIBLE"
	BlindSignatureBlinded []byte `json:"blind_signature_blinded,omitempty"`
	Nonce                 string `json:"nonce,omitempty"`
	ErrorMessage          string `json:"error_message,omitempty"`
}

// IdentityProvider defines interface for voter eligibility verification
type IdentityProvider interface {
	VerifyEligibility(ctx context.Context, aadhaarVID, photoHash string) (*models.VoterRecord, error)
}

// AuthService handles voter eligibility verification and blind signature generation
type AuthService struct {
	identityProvider IdentityProvider
	nullificationDB  storage.Storage
	cryptoSuite      *crypto.CryptoContext
}

// NewAuthService creates a new AuthService
func NewAuthService(identityProvider IdentityProvider, db storage.Storage, cryptoSuite *crypto.CryptoContext) *AuthService {
	return &AuthService{
		identityProvider: identityProvider,
		nullificationDB:  db,
		cryptoSuite:      cryptoSuite,
	}
}

// VerifyVoter verifies voter eligibility and generates blind signature
func (as *AuthService) VerifyVoter(ctx context.Context, req *AuthRequest) (*AuthResponse, error) {
	// Step 1: Validate liveness score
	if req.LivenessScore < 0.85 || req.LivenessScore > 1 || req.KioskID == "" {
		return &AuthResponse{
			Status:       "FLAGGED",
			ErrorMessage: "Liveness check failed - escalate to magistrate",
		}, nil
	}

	// Step 2: Query identity provider for eligibility
	voter, err := as.identityProvider.VerifyEligibility(ctx, req.AadhaarVID, req.PhotoHash)
	if err != nil {
		return &AuthResponse{
			Status:       "REJECTED",
			ErrorMessage: "Identity verification failed",
		}, nil
	}

	if voter == nil || voter.VoterID == "" {
		return &AuthResponse{
			Status:       "REJECTED",
			ErrorMessage: "Voter not in eligible pool",
		}, nil
	}

	// Step 3: Check voter status
	if voter.Status != "ACTIVE" {
		return &AuthResponse{
			Status:       "INELIGIBLE",
			ErrorMessage: fmt.Sprintf("Voter status is %s", voter.Status),
		}, nil
	}

	// Step 4: Check if voter has already voted (nullification check)
	now := time.Now()
	blindSig := as.cryptoSuite.DemoCredential(voter.VoterID, req.KioskID, now)
	signatureHash, ok := as.cryptoSuite.CheckDemoCredential(blindSig, req.KioskID, now)
	if !ok {
		return nil, fmt.Errorf("credential unavailable")
	}
	existing, err := as.nullificationDB.QueryNullificationLedger(ctx, signatureHash)
	if err != nil {
		return &AuthResponse{
			Status:       "REJECTED",
			ErrorMessage: "Database error during eligibility check",
		}, fmt.Errorf("failed to check nullification ledger: %w", err)
	}

	if existing != nil {
		return &AuthResponse{
			Status:       "REJECTED",
			ErrorMessage: "DUPLICATE_VOTE_ATTEMPT",
		}, nil
	}

	// Return success response
	nonce, err := crypto.GenerateRandomBytesBase64(16)
	if err != nil {
		return &AuthResponse{
			Status:       "REJECTED",
			ErrorMessage: "Failed to generate nonce",
		}, fmt.Errorf("failed to generate nonce: %w", err)
	}

	return &AuthResponse{
		Status:                "VERIFIED",
		BlindSignatureBlinded: blindSig,
		Nonce:                 nonce,
	}, nil
}
