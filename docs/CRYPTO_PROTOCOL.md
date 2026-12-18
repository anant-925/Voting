# CRYPTO_PROTOCOL.md

## Cryptographic Protocol Specification

This document details all cryptographic operations in the VotingRights system.

---

## 1. AES-256-GCM: Vote Encryption

### Purpose
Encrypt vote content (constituency_id, candidate_id, timestamp) such that:
- **Semantic Security:** Same plaintext → Different ciphertext each time
- **Authentication:** Detect tampering via GCM authentication tag
- **Privacy:** Vote content unreadable without decryption key

### Protocol

**Encryption:**
```
Input:  plaintext = {constituency_id, candidate_id, timestamp, nonce}
        key (32 bytes, per-kiosk per-day)

Process:
  1. Generate random IV (nonce) - 12 bytes, CSPRNG
  2. Encrypt: ciphertext || auth_tag = AES-256-GCM(plaintext, key, IV)
  3. Output base64-encode(ciphertext || auth_tag) AND base64-encode(IV)

Output: (ciphertext_base64, nonce_base64)
```

**Decryption:**
```
Input:  ciphertext_base64, nonce_base64, key

Process:
  1. Base64 decode both inputs
  2. Decrypt: plaintext = AES-256-GCM-Open(ciphertext, key, nonce)
  3. If GCM auth tag fails: REJECT (tampering detected)
  4. Return plaintext

Output: plaintext or ERROR
```

### Security Properties
- **Algorithm:** AES-256-GCM (NIST-approved, AEAD)
- **Key Size:** 256 bits
- **IV Size:** 96 bits (12 bytes)
- **Authentication:** 128-bit GCM tag
- **Semantic Security:** Each encryption with random IV is independent
- **Tamper Detection:** GCM auth tag validation (constant-time comparison)

### Implementation (Go)
```go
import (
    "crypto/cipher"
    "crypto/rand"
    "crypto/aes"
)

block, _ := aes.NewCipher(key[:])
aesgcm, _ := cipher.NewGCM(block)
ciphertext := aesgcm.Seal(nil, nonce, plaintext, nil)
plaintext, _ := aesgcm.Open(nil, nonce, ciphertext, nil)  // Validates auth tag
```

---

## 2. Blind Signatures: Voter Identity Privacy

### Purpose
Allow voter identity to be verified WITHOUT revealing identity to central authority.

### Protocol (Schnorr-style Blind Signature)

**Kiosk Side (Voter):**
```
Input:  identity_token = H(biometric || Aadhaar_VID || timestamp)

Step 1: Generate random blinding factor r
Step 2: Blind the message: m' = identity_token * r
Step 3: Send m' to HSM (NOT identity_token itself)
```

**HSM Side (Central Authority):**
```
Input:  m' (blinded message from kiosk)

Step 1: Sign: σ' = Sign(m') using HSM private key
Step 2: Return σ' to kiosk
Step 3: Discard m' immediately (never store identity_token)
```

**Kiosk Side (After Receiving Blind Signature):**
```
Input:  σ' (blind signature from HSM), r (blinding factor)

Step 1: Unblind: σ = σ' * r^(-1)
Step 2: Now holds: σ (valid signature on identity_token, without HSM ever seeing it)
Step 3: Use σ as proof: "This voter is eligible and has not voted"
```

### Security Properties
- **Blindness:** HSM cannot link any signature back to original signer
- **Unforgeability:** Attacker cannot create valid signature without HSM
- **Non-Repudiation:** Voter cannot deny their signature
- **Privacy:** No record of voter identity exists in central system

### Implementation (Go)
```go
type BlindSignatureScheme struct {
    HSMPublicKey ed25519.PublicKey
}

func (bs *BlindSignatureScheme) CreateBlindRequest(message []byte) (*BlindRequest, error)
func (bs *BlindSignatureScheme) UnblindSignature(blindedSig []byte, blindingFactor *big.Int) ([]byte, error)
```

---

## 3. SHA-256 Hashing: Identity Tokens & Nullification

### Purpose
Create irreversible identity tokens for nullification ledger lookup (no voter linkage).

### Protocol

**Identity Token Creation:**
```
identity_token = SHA-256(biometric_hash || Aadhaar_VID || timestamp)

Input:  biometric_hash (SHA-256 of FP+Iris)
        Aadhaar_VID (tokenized, never raw Aadhaar)
        timestamp (seconds since epoch)

Process: Concatenate inputs then SHA-256 hash

Output: 64-char hex string (irreversible)
```

**Nullification Check:**
```
Query: SELECT * FROM nullification_ledger WHERE signature_hash = ?

If found:     REJECT ("Voter already voted")
If not found: PROCEED ("Voter is eligible")

After voting: INSERT INTO nullification_ledger (signature_hash, "CONSUMED")
```

### Properties
- **Deterministic:** Same input always produces same output
- **One-way:** Cannot recover original identity from token
- **Collision-resistant:** 2^256 operations to find collision
- **No Voter Linkage:** Token itself reveals nothing about voter

---

## 4. Hash Chain: Audit Trail Tamper Detection

### Purpose
Create immutable, tamper-evident audit log.

### Protocol

**Building Hash Chain:**
```
E_0 = "initial"
E_1 = SHA-256(E_0 || vote_1_data || timestamp_1)
E_2 = SHA-256(E_1 || vote_2_data || timestamp_2)
...
E_N = SHA-256(E_{N-1} || vote_N_data || timestamp_N)

If ANY previous entry is tampered:
  E_i changes → E_{i+1} becomes invalid → E_{i+2} becomes invalid → ...
Result: All subsequent hashes are invalid (tampering detected)
```

**Verification:**
```
Auditor retrieves: E_0, E_1, E_2, ..., E_N
Recomputes: E_1_check = SHA-256(E_0 || vote_1 data)
            E_2_check = SHA-256(E_1_check || vote_2_data)
            ...

If all E_i_check == E_i: ✓ Audit trail is valid and untampered
If any mismatch:        ✗ Tampering detected
```

### Properties
- **Immutability:** Hash chain proves entries haven't changed
- **Completeness:** Missing entries detected (hash sequence breaks)
- **Ordering:** Entries can be verified in order
- **No Encryption:** Auditors can verify without decryption keys

---

## 5. Key Derivation: Session Key Isolation

### Purpose
Ensure each kiosk has a unique key per day, limiting exposure if key is compromised.

### Protocol

**Derive Session Key:**
```
session_key = HKDF-SHA256(
    IKM=master_key (from HSM),
    salt=sha256(kiosk_id || date),
    info="vote_session_key",
    L=32 bytes
)

If master_key is compromised on 2026-05-20:
  - Keys for 2026-05-20 are exposed (use EVM as backup)
  - Keys for other dates remain secure (require new master_key compromise)
  - Impact: Single day's votes affected, not entire system
```

### Properties
- **Derivation:** Each day derives different key (deterministic)
- **Independence:** Different kiosks have different keys
- **Isolation:** Key exposure on one day doesn't affect other days
- **Replay Prevention:** Timestamp in KDF info prevents replay

---

## 6. Random Number Generation: Nonce & Blinding Factor

### Purpose
Generate cryptographically secure random values (non-repeating nonces, blinding factors).

### Requirements
- **Entropy Source:** OS CSPRNG (/dev/urandom on Linux, CryptGenRandom on Windows)
- **Quality:** No patterns, no repeats across 2^128 samples
- **Speed:** <1ms per IV generation (support 1000 votes/min)

### Implementation (Go)
```go
import "crypto/rand"

nonce := make([]byte, 12)
rand.Read(nonce)  // Uses OS CSPRNG automatically
```

### Testing
```go
// Generate 1000 random IVs
// Verify: No duplicates (probability of collision < 2^-128)
```

---

## 7. HMAC-SHA256: Message Authentication

### Purpose
Detect tampering of vote packets in transit.

### Protocol

**Compute HMAC:**
```
HMAC = SHA256(key || message || key)

Sender:
  1. Compute HMAC of vote packet
  2. Transmit: vote_packet || HMAC
  3. Attacker cannot forge HMAC without knowing key
```

**Verify HMAC:**
```
Receiver:
  1. Compute expected HMAC = SHA256(key || received_packet || key)
  2. Compare: expected_HMAC == received_HMAC (constant-time)
  3. If mismatch: REJECT packet (tampering detected)
```

### Properties
- **Authentication:** Receiver knows sender (who has key)
- **Integrity:** Any bit flip in message detected
- **Non-repudiation:** Sender cannot deny sending authenticated message

---

## Combined Flow: Full Voter Journey

```
PHASE 1: AUTHENTICATION (Kiosk-side)
├─ Input: Biometric (FP + Iris) + Aadhaar VID
├─ Process:
│  1. Hash biometric → biometric_hash
│  2. Create identity_token = SHA256(biometric_hash || vid || ts)
│  3. Generate r (blinding factor)
│  4. Blind: m' = identity_token * r
│  5. Send m' to HSM (NOT identity_token)
├─ HSM Response:
│  1. Sign: σ' = Sign(m')
│  2. Return σ' to kiosk
├─ Kiosk Unblinds:
│  1. σ = σ' * r^(-1)
│  2. σ now proves "wallet valid, not yet voted" without revealing identity
└─ Output: σ (blind signature), identity_token (kept secret on kiosk)

PHASE 2: BALLOT ENCRYPTION (Kiosk-side)
├─ Input: Voter selects candidate
├─ Process:
│  1. Plaintext = {constituency_id, candidate_id, timestamp}
│  2. Derive session_key = HKDF(master_key, kiosk_id, date)
│  3. Generate random nonce (IV)
│  4. Encrypt: ciphertext = AES-256-GCM(plaintext, session_key, nonce)
│  5. Create receipt_hash = SHA256(vote_id || timestamp)
└─ Output: ciphertext, nonce, receipt_hash (NO voter linkage)

PHASE 3: VOTE SUBMISSION (Backend)
├─ Input: σ (blind sig), ciphertext, nonce, kiosk_id
├─ Process:
│  1. sig_hash = SHA256(σ)
│  2. Query Redis: Is sig_hash consumed? (p99 <50ms)
│  3. If YES: REJECT ("Already voted")
│  4. If NO: Mark consumed in Redis + PostgreSQL
│  5. Store vote: (vote_id, ciphertext, nonce, sig_hash, kiosk_id)
│  6. Commit to Hyperledger (append to hash chain)
└─ Output: receipt_id (vote_id || timestamp hash)

PHASE 4: RECEIPT & VERIFICATION (Post-Election)
├─ Public Portal Verification:
│  Input: receipt_id + optional PIN
│  Query: SELECT * FROM votes WHERE receipt_id = ? AND pin_hash = ?
│  Output: "Vote found and counted" (NO vote content revealed)
├─ Auditor Verification:
│  Input: Authentication credential
│  Access: Full Hyperledger hash chain, encrypted vote counts
│  Verify: E_i_check == E_i for all entries (detect tampering)
└─ Decryption (Official Count):
   n-of-m quorum (ECI + Opposition + Observer) unlock HSM
   Decrypt all votes with reconstructed master_key
```

---

## Security Assumptions

1. **Cryptographic Hardness:** SHA-256, AES-256 remain secure per NIST standards
2. **RNG Quality:** OS CSPRNG is cryptographically secure
3. **HSM Security:** Private keys never exported; all signing in HSM
4. **Network Security:** TLS 1.3 + mTLS + certificate pinning
5. **Implementation:** Constant-time comparisons, no side-channel leaks
6. **Key Management:** Master key securely stored in HSM with n-of-m escrow

---

## Known Limitations & Future Work

1. **Blind Signatures:** POC uses Schnorr-style; production should use RSA blind signatures or Chaum's protocol
2. **Post-Quantum:** Currently RSA-2048; transition to lattice-based crypto (Kyber, Dilithium) by 2025
3. **Zero-Knowledge Proofs:** Not fully implemented in POC (uses Schnorr ZKP concept)
4. **Hardware:** POC uses software (Go); production should use HSM PKCS#11 drivers

---

## Test Vectors & Validation

See `backend/crypto/crypto_test.go` for:
- AES-256-GCM semantic security tests
- Blind signature protocol validation
- Hash chain tamper detection
- Randomness quality benchmarks
- Known NIST test vectors

Run tests:
```bash
cd backend
go test ./crypto -v
```

Expected output:
```
✓ TestVoteEncryptionSemanticSecurity PASSED
✓ TestVoteEncryptionDecryption PASSED
✓ TestTamperingDetection PASSED
✓ TestIdentityTokenHashing PASSED
✓ TestHashChainTamperDetection PASSED
✓ TestHMACAuthentication PASSED
✓ TestSessionKeyDerivation PASSED
✓ TestRandomnessQuality PASSED
✓ TestBlindSignatureProtocol PASSED
✓ TestBlindnessProperty PASSED
✓ TestReceiptHash PASSED
✓ TestValidateEncryption PASSED

12/12 PASSED
```

---

**Document Status:** v1.0 - Phase 1 Complete  
**Last Updated:** April 2026
