# AI-Based Secure & Inclusive Voting System for India
## System Architecture & Design Specification

**Document Version:** v1.0  
**Date:** April 2026  
**Prepared for:** Election Commission of India / Pilot Implementation  

---

## 1. SYSTEM ARCHITECTURE OVERVIEW

### 1.1 High-Level System Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        VOTING KIOSK / TERMINAL                          │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │  Frontend Layer (React/Electron or Flutter)                       │ │
│  │  - Multilingual UI (22 languages)                                 │ │
│  │  - Accessibility: Voice, Screen-reader, Motor-accessible UI       │ │
│  │  - Voter Instruction & Ballot Rendering                          │ │
│  └────────────────────────────────────────────────────────────────────┘ │
│                              ↓                                           │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │  Local Authentication Subsystem (Offline-Capable)                 │ │
│  │  ┌──────────────────────────────────────────────────────────────┐ │ │
│  │  │ 1. Biometric Capture (Fingerprint + Iris)                  │ │ │
│  │  │ 2. Liveness Detection (AI model - local inference)          │ │ │
│  │  │ 3. Local Form 60 / Aadhaar VID Verification (cached)       │ │ │
│  │  │ 4. Duress Detection (behavioral AI)                         │ │ │
│  │  └──────────────────────────────────────────────────────────────┘ │ │
│  │                              ↓                                       │ │
│  │  ┌──────────────────────────────────────────────────────────────┐ │ │
│  │  │ Cryptographic Identity Processing                           │ │ │
│  │  │ - Hash voter biometric → Identity Token (ephemeral)         │ │ │
│  │  │ - Blind signature request (Chaum protocol)                  │ │ │
│  │  │ - Local nullification check: has token been used?           │ │ │
│  │  └──────────────────────────────────────────────────────────────┘ │ │
│  └────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                              ↓↑ (async sync)
                    [HTTPS + mTLS + Offline Queue]
                              ↓↑
┌─────────────────────────────────────────────────────────────────────────┐
│                    CENTRAL VOTING AUTHORITY (NIC/MeitY)                 │
│                                                                          │
│ ┌──────────────┐  ┌──────────────┐  ┌──────────────┐ ┌──────────────┐  │
│ │ Auth Service │  │ Identity Svc │  │ Nullification│ │ Audit Engine │  │
│ │              │  │ (Zero-Know)  │  │  Ledger     │  │              │  │
│ │ - Aadhaar    │  │              │  │ (Immutable) │  │ - ZKP Verify │  │
│ │   VID lookup │  │ - Blind sig  │  │              │  │ - Receipt    │  │
│ │ - EPIC/EDB   │  │   generation │  │ Redis Cache │  │   Generation │  │
│ │   verify     │  │ - ZKP verify │  │ + Crypto    │  │ - Ledger     │  │
│ │ - Duress     │  │   (Schnorr)  │  │   Hash Chain│  │   Attestation│  │
│ │   signals    │  │              │  │              │  │              │  │
│ └──────────────┘  └──────────────┘  └──────────────┘ └──────────────┘  │
│         ↓                ↓                ↓                 ↓           │
│ ┌─────────────────────────────────────────────────────────────────────┐ │
│ │                    PostgreSQL Voter Database                        │ │
│ │  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐  │ │
│ │  │ EDB / Rolls  │  │ Auth Logs    │  │ Pre-Registration         │  │ │
│ │  │              │  │ (timestamped)│  │ (Migrant Voter Intent)   │  │ │
│ │  │ - Voter ID   │  │              │  │ (2-week window)          │  │ │
│ │  │ - Aadhaar VID│  │              │  │                          │  │ │
│ │  │   (tokenized)│  │ - NO PII     │  │ GEO-FENCE REGISTRY       │  │ │
│ │  │ - Photo (ECI)│  │   retention  │  │                          │  │ │
│ │  │ - Address    │  │              │  │ - Authorized nodes:      │  │ │
│ │  │ - Booth      │  │              │  │   o Post offices         │  │ │
│ │  │   assignment │  │              │  │   o Bank branches        │  │ │
│ │  │              │  │              │  │   o CSC kiosks           │  │ │
│ │  │              │  │              │  │   o Police stations      │  │ │
│ │  └──────────────┘  └──────────────┘  └──────────────────────────┘  │ │
│ └─────────────────────────────────────────────────────────────────────┘ │
│                              ↓↑                                          │
│                    ┌────────────────────┐                                │
│                    │ AI Fraud Detection │                                │
│                    │ - Enrollment model │                                │
│                    │ - Real-time scorer │                                │
│                    │ - Booth anomalies  │                                │
│                    │ - GNN fraud rings  │                                │
│                    └────────────────────┘                                │
│                              ↓                                           │
│                    ┌────────────────────┐                                │
│                    │ Vote Aggregation   │                                │
│                    │ Service (EVM Sync) │                                │
│                    │                    │                                │
│                    │ - Collect votes by │                                │
│                    │   constituency     │                                │
│                    │ - Match to physical│                                │
│                    │   EVMs (redundancy)│                                │
│                    │ - VVPAT for audit │                                │
│                    └────────────────────┘                                │
│                              ↓                                           │
│                    ┌────────────────────┐                                │
│                    │  Hyperledger Fabric│                                │
│                    │  Permissioned      │                                │
│                    │  Ledger (MeitY)    │                                │
│                    └────────────────────┘                                │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
                              ↓↑
┌─────────────────────────────────────────────────────────────────────────┐
│         EXTERNAL IDENTITY AUTHORITIES (Controlled APIs)                 │
│  ┌─────────────────┐  ┌──────────────────┐  ┌──────────────────┐        │
│  │ UIDAI           │  │ ECI PhotoID DB   │  │ DigiLocker       │        │
│  │ (Auth API only) │  │ (EPIC database)  │  │ (Document Vault) │        │
│  │                 │  │                  │  │                  │        │
│  │ - VID lookup    │  │ - Photo match    │  │ - V.ID proof     │        │
│  │ - Auth (FP+Iris)│  │ - Booth location │  │ - Address proof  │        │
│  │ - NO storage    │  │ - Status         │  │ - Form 60 proof  │        │
│  └─────────────────┘  └──────────────────┘  └──────────────────┘        │
└─────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Voter Journey (Happy Path)

```
PHASE 1: PRE-ELECTION (2 weeks before)
├─ Migrant Voter Pre-Registration
│  └─ Voter logs into portal (mobile + web)
│     ├─ Provides Aadhaar VID / EPIC / Passport
│     ├─ Declares intent to vote remotely
│     ├─ Selects authorized voting node (geo-fenced)
│     ├─ System sends OTP-less Aadhaar auth
│     └─ Pre-registration confirmed, added to remote voter list
│
PHASE 2: ELECTION DAY - AT KIOSK (Physical Polling Node or Authorized Remote Node)
├─ Step 1: Voter Arrival at Kiosk
│  ├─ Kiosk displays multilingual welcome
│  ├─ Voter selects language + accessibility needs
│  └─ "Please provide identity" prompt
│
├─ Step 2: Identity Authentication (Biometric)
│  ├─ Fingerprint capture (2 fingers if primary fails)
│  ├─ Iris scan (both eyes)
│  ├─ Liveness check: AI model on kiosk
│  │  └─ Detects: spoofed biometric, coercion signals, deepfake video
│  └─ Confidence score: if <threshold, require secondary proof
│
├─ Step 3: Cross-Verification (Offline or Online)
│  ├─ IF online:
│  │  ├─ Send encrypted bio-hash → Central Auth Service
│  │  ├─ Service queries UIDAI VID (cached Aadhaar linkage)
│  │  ├─ Service queries ECI Photo DB + Booth assignment
│  │  ├─ Generate zero-knowledge proof: "voter is eligible, not yet voted"
│  │  └─ Return signed attestation
│  │
│  └─ IF offline (no connectivity):
│     ├─ Use cached voter roll (synced daily)
│     ├─ Check local nullification cache
│     ├─ Proceed to voting (offline queue stored locally)
│     └─ Sync when connectivity restored
│
├─ Step 4: Ballot Rendering & Voting
│  ├─ Display ballot for voter's constituency
│  │  ├─ Candidate faces, names, symbols (multilingual)
│  │  ├─ Voice-guided option for low-literacy
│  │  └─ Summary review before lock-in
│  │
│  ├─ Voter selects candidate
│  └─ Confirmation: "Your choice is [candidate]. Confirm? (Yes/No)"
│
├─ Step 5: Vote Encryption & Blind Signing
│  ├─ Voter's selection encrypted locally:
│  │  └─ Enc(vote) = E_pubkey(constituency_id || candidate_id || timestamp)
│  │
│  ├─ Identity token from biometric + VID:
│  │  └─ Identity_token = H(biometric || Aadhaar_VID || timestamp)
│  │     (ephemeral, never stored post-vote)
│  │
│  ├─ Blind signature request (Chaum protocol):
│  │  ├─ Voter's device: creates random blinding factor
│  │  ├─ Voter's device: BlindedMsg = blind(Identity_token)
│  │  ├─ Sends to remote blind-signer (HSM-protected)
│  │  └─ Receives: Signature_blind
│  │
│  └─ Voter unblind: Signature = unblind(Signature_blind)
│     └─ Now holds: (Enc(vote), Signature) — voted proof without ID linkage
│
├─ Step 6: Nullification Check & Consumption
│  ├─ Query nullification ledger:
│  │  └─ Has Identity_token been spent? (Redis cache → PostgreSQL)
│  │
│  ├─ IF no prior vote:
│  │  ├─ Mark Identity_token as CONSUMED in ledger
│  │  ├─ Cryptographic hash chain entry (immutable log)
│  │  ├─ Return receipt: Receipt_hash = H(Identity_token || Signature || timestamp)
│  │  └─ Proceed to vote storage
│  │
│  └─ IF token already consumed:
│     └─ REJECT: "You have already voted. Multiple votes not permitted."
│
├─ Step 7: Vote Storage & Audit Trail
│  ├─ Store on kiosk (offline mode):
│  │  └─ Enc(vote) stored locally, timestamped, cryptographically signed
│  │
│  ├─ Send to central server (online mode):
│  │  ├─ Transmit: Enc(vote) + Signature (no Identity_token attached)
│  │  ├─ Central server stores: (vote_id, Enc(vote), Signature, timestamp, kiosk_id)
│  │  ├─ NO linkage possible: Enc(vote) is semantically secure
│  │  └─ Append to Hyperledger Fabric ledger (immutable)
│  │
│  └─ Sync offline votes when connectivity restored
│
├─ Step 8: Receipt & Verification
│  ├─ Voter receives printable receipt with:
│  │  ├─ Receipt_ID (unique, voter keeps for personal verification)
│  │  ├─ QR code: H(Receipt_ID)
│  │  ├─ Text: "Your vote for constituency [name] has been recorded."
│  │  ├─ Text: "You may verify at www.eci-verify.eci.gov.in with this ID."
│  │  └─ NO INDICATION: candidate name, booth location, or any PII
│  │
│  └─ Verification portal (public, post-election):
│     ├─ Voter enters Receipt_ID + Personal PIN (optionally set before voting)
│     ├─ System: "Your vote has been counted in the official tally."
│     ├─ System: "Your vote was recorded at [timestamp]."
│     └─ NO DETAIL: vote content remains private
│
└─ Step 9: Voter Departs
   └─ Session data wiped from kiosk
      ├─ Biometric data: deleted (never persisted)
      ├─ Session keys: revoked
      └─ Audit log entry: "Voting session completed successfully"
```

---

## 2. DATA FLOW & PRIVACY MODEL

### 2.1 Data Taxonomy & Residency

| Data Class | Content | Storage Location | Retention Policy | Access Control |
|---|---|---|---|---|
| **Biometric** | Fingerprints, iris scans | Kiosk RAM only (never persistent) | Deleted immediately post-auth | Local processing only |
| **Aadhaar VID** | Tokenized virtual ID | PostgreSQL (tokenized only) | Until election close + 5 years (ECI audit) | Auth service, audit service |
| **Electoral Photo Identity** | EPIC face photo | ECI database (linked copy) | Permanent (electoral authority record) | Photo match module only, audit |
| **Vote (Encrypted)** | Enc(constituency \|\| candidate \|\| timestamp) | PostgreSQL + Hyperledger Fabric | Until official result + 5 years | Vote aggregation, audit service only |
| **Vote (Plaintext)** | Raw candidate choice | NOWHERE IN SYSTEM | N/A (never created post-encryption) | N/A |
| **Nullification Token** | H(biometric \|\| Aadhaar_VID \|\| ts) | Redis (fast) + PostgreSQL (durable) | Until election close (then archived) | Nullification service, audit service |
| **Auth Logs** | Timestamp, kiosk_id, auth_result, fraud_score | PostgreSQL | 5 years (post-election) | Audit service, law enforcement legal order |
| **Audit Receipt** | H(vote_id \|\| timestamp), voter_pin | PostgreSQL (hashed) | Until election close + 1 year | Public verification portal (anonymized) |
| **Drift Signals** | Behavioral coercion indicators, anomaly scores | Redis (immediate), PostgreSQL (batch) | 7 days rolling archive | Fraud detection, audit lead only |
| **IP Address / Kiosk Location** | Network metadata | Firewall logs (upstream, not voting system) | 90 days (standard) | IT/CERT-In per legal order only |

### 2.2 Privacy Model: Cryptographic Separation

```
VOTER:          Alice
REGISTRATION:   Aadhaar_VID_Alice, EPIC#12345, Registered Booth: Station_X
ELECTION DAY:   Alice at Remote Kiosk_B (authorized postal facility)

VOTING KIOSK (PHASE 1-2: Identity Processing)
├─ Input: Alice's fingerprint, Aadhaar VID
├─ Ephemeral processing:
│  ├─ Biometric_Hash = SHA-256(FP + Iris) → used for liveness check only
│  ├─ Identity_Token = H(FP || Aadhaar_VID || timestamp_secret)
│  └─ Passed to auth service, then DELETED from kiosk RAM
│
└─ Output: Auth_Attestation (signed ZKP: "identity verified, eligible, not yet voted")

CENTRAL AUTH SERVICE (PHASE 3: Blind Signing)
├─ Receives: Blinded(Identity_Token)
├─ HSM operation: Signs blinded value
├─ Returns: Signature_Blinded
├─ Receives back: nothing (voter unblinds locally)
│  └─ No retention of Identity_Token or its association to vote
└─ Audit log: "(timestamp, kiosk_id, fraud_score)" — NOT linked to identity

VOTING KIOSK (PHASE 4: Ballot + Vote Encryption)
├─ Input: Voter selection = "Candidate_X"
├─ Encrypt locally:
│  └─ Vote_Encrypted = AES_GCM(key=vote_session_key, data = {
│       constituency: "Station_X",
│       candidate_id: 42,
│       timestamp: timestamp_vote,
│       nonce: random_nonce
│     })
│
├─ Create signed ballot:
│  └─ Ballot_Packet = {
│       vote_id: random_uuid,
│       vote_encrypted: Vote_Encrypted,
│       signature: Sign(Vote_Encrypted + vote_id + timestamp_vote),
│       receipt_pin: voter_optional_pin,
│     }
│
└─ Send to central server (along with Signature from Phase 3)
   └─ DISCONNECTION: Identity_Token ≠ known to this packet

CENTRAL NULLIFICATION SERVICE (PHASE 5: Consumption Check)
├─ Receives: Signature (proof of blind-signed identity, but NOT identity itself)
├─ Queries ledger: Is_Signature in consumed_set()?
├─ Decision:
│  ├─ If NO: Add Signature to consumed_set (Redis cache + persistent log)
│  ├─ If YES: Reject (duplicate vote)
│  └─ Decision log: "(timestamp, signature_hash, decision)" — NO PII
│
└─ Return to kiosk: vote_acceptance_token (advisory, not identity-linked)

VOTE STORAGE (PHASE 6)
├─ Database record:
│  └─ votes {
│       id: UUID,
│       vote_encrypted: blob,
│       signature_hash: hash_of_blind_sig (for dedup only),
│       kiosk_id: node_uuid,
│       timestamp: ts,
│       constituency_id: <from encrypted vote — only decrypted at count>
│     }
│
├─ NO FIELD: voter_identity, aadhaar, epic, booth_source
├─ Hyperledger entry: hash-chain commitment
└─ Cryptographically auditable w/o decryption

VOTE COUNTING (POST-ELECTION, Authorized Personnel Only)
├─ Decrypt only during official count (in sealed room, with witnesses)
├─ Decryption key: n-of-m secret shares, m ≥ ECI + opposition + observer nominees
├─ Decrypt all votes:
│  └─ Vote_Plaintext = AES_GCM_decrypt( key_reconstructed, Vote_Encrypted )
│
├─ Tally by constituency
└─ Destroy plaintext votes; retain only aggregated counts + digital audit trail

VOTER VERIFICATION PROTOCOL (POST-ELECTION)
├─ Public portal (unauthenticated):
│  └─ Input: Receipt_ID + Optional_Personal_PIN
│     ├─ Query: votes WHERE receipt_hash = H(Receipt_ID) AND pin_hash = H(PIN)
│     ├─ Output: "Found (1 entry, confirmed counted)"
│     └─ Can NOT reveal: vote content, kiosk, time
│
├─ Rationale:
│  └─ Voter confirms vote was recorded, but learns NOTHING about content
│     (satisfies secret ballot; prevents coercion proof)
│
└─ Auditor portal (ECI-authenticated):
   ├─ Full ledger access
   ├─ Decrypted vote tallies
   ├─ Can reconstruct: "This kiosk received N votes, all counted in constituency C"
   └─ Can NOT link: individual votes to identities

THREAT: Voter Coercion Attack
├─ Attacker demands: "Show me proof you voted for Candidate_X"
├─ Voter's defense:
│  └─ Cannot provide proof: receipt_id doesn't reveal vote content
│  ├─ Voter can claim: "I voted for Candidate_Y"
│  ├─ Attacker cannot verify or falsify (no decrypt key)
│  └─ System design: vote secrecy enforced cryptographically, not policy
│
└─ Residual risk: Voter's kiosk session could be video-recorded
                  → Mitigated by privacy booth, visible-ballot-at-all-times rule
```

### 2.3 Encryption & Cryptographic Schemes

**Blind Signatures (Identity Decoupling):**
- Scheme: Schnorr signature protocol (adapted from Chaum)
- Usage: Voter device creates random blinding factor `r`, computes `m' = m · r^e mod n`
- HSM blind-signs: `σ' = m'^d mod n` (Signature_Blinded)
- Voter unblinds: `σ = σ' · r^(-1) mod n` → valid signature on `m`
- Property: CA never sees unblinded value; voter's device manages all unblinding
- Library: libsodium (Ed25519 variant) or OpenSSL with proper parameter selection

**Vote Encryption (Semantic Security):**
- Scheme: AES-256-GCM for vote content; RSA-2048 for session key wrapping
- Session key derivation: HKDF-SHA256 from kiosk ephemeral key + server public key
- Ciphertext: `C = AES_GCM(session_key, plaintext={constituency, candidate, ts, nonce})`
- Authentication: GCM internal authentication tag prevents tampering
- Library: OpenSSL, libsodium (NaCl boxes), or libcrypto++

**Zero-Knowledge Proofs (Eligibility Verification without Identity Leakage):**
- Scheme: Schnorr ZKP or Fiat-Shamir protocol
- Prover (Auth Service): "I know a secret `s` (identity token) such that Hash(s) = H_publically_known"
- Verifier (Nullification Service): Sends random challenge `c`
- Prover: Computes `z = s + c·r (mod order)` where `r` was committed initially
- Verifier: Checks `Hash(z - c·H) = committed_value`
- Property: Verifier learns "identity is valid and not yet voted" without learning identity
- Library: ZoKrates framework (circuit-based) or hand-rolled libsodium

**Audit Hash Chain (Tamper Detection):**
- Structure: Each entry `E_i = Hash(E_{i-1} || vote_id_i || timestamp_i || kiosk_id_i)`
- Stored in: PostgreSQL `audit_ledger` table + Hyperledger Fabric (immutable)
- Property: Any tampering of past entries invalidates all subsequent hashes
- Verification: Linear time; can be spot-checked by independent auditors

---

## 3. THREAT MODEL

### 3.1 Attacker Profiles & Threat Vectors

#### Threat 1: **Impersonation Attack (Forged Biometrics)**
**Attacker Goal:** Vote as someone else using fake fingerprints or iris scans  
**Attack Method:**
- Obtain victim's biometric (lifted fingerprint, iris photo)
- Create silicone fingerprint or printed iris pattern
- Present fake biometric at kiosk

**Mitigations:**
1. **Liveness Detection AI Model (Local)**
   - Detects: silicone texture, lack of blood flow, printed patterns, deepfake video
   - Model trained on: authentic biometric samples + spoofed variants
   - Real-time inference on kiosk edge device (GPU acceleration)
   - **Deployment:** MobileNet-based classifier, <500ms latency
   - Fallback: require secondary modality (EPIC photo match)

2. **Multi-Modal Biometric Fusion**
   - Require both fingerprint AND iris (not single factor)
   - Iris + fingerprint liveness fused; both must pass
   - False negative rate <0.1%, false positive <1% (adversarial tuned)

3. **Risk Score & Escalation**
   - If liveness confidence 50-80%: trigger EPIC photo match (secondary auth)
   - If confidence <50%: kiosk rejects; voter routed to magistrate-supervised verification
   - Log fraud attempt with timestamp/kiosk; alert regional authority

4. **Audit Flagging**
   - Mark kiosk's liveness-borderline sessions for post-election review
   - If correlation (e.g., multiple failed liveness at single kiosk): investigate operator

**Still Possible / Residual Risk:**
- Genetic twin impersonation (different fingerprint, near-identical iris)
  - Mitigation: EPIC photo match + behavioral interrogation (duress signals)

---

#### Threat 2: **Ghost Voters / Duplicate Registration**
**Attacker Goal:** Register same person under multiple identities; vote multiple times  
**Attack Method:**
- Obtain multiple Aadhaar VIDs (if system allows, or historical records)
- Register at multiple booths
- Vote at each

**Mitigations:**
1. **AI Enrollment Anomaly Detection**
   - Train model on historical voter roll deduplication data
   - Features: address clusters, photo similarity, name parsing distance, phone number patterns
   - Flag: clusters of registrations at single address, all aged 18-25, similar names
   - Decision: automated soft-flag (human review); hard-block only if high confidence + manual approval

2. **Real-Time Enrollment Validation**
   - UIDAI linkage: each Aadhaar VID must have unique biometric on file
   - ECI ensures: each EPIC has unique photo & voter ID
   - Cross-check during registration; reject duplicates

3. **Nullification Ledger**
   - Once a voter is authenticated, their identity token is marked consumed
   - Attempts to re-auth with same biometric → immediately rejected
   - Real-time cache (Redis) + durable ledger (PostgreSQL)

4. **Temporal Watermarking**
   - Each voter's fingerprint is timestamped with a salted random nonce
   - Prevents: replay of old biometric captures from network traffic

**Residual Risk:**
- Pre-registration spoofing (attacker creates ghost registrations weeks before)
  - Mitigation: ECI manual audit of new registrations, photo verification, mobile OTP challenge

---

#### Threat 3: **Coercion / Vote Buying**
**Attacker Goal:** Control how voter votes; extract proof of their vote choice  
**Attack Method:**
- Demand voter shows voting booth activity
- Require voter to vote for specific candidate & provide receipt as proof

**Mitigations:**
1. **Cryptographic Vote Secrecy**
   - Vote content: encrypted, never linked to receipt
   - Receipt: contains only receipt_ID + optional PIN; does NOT indicate vote choice
   - Voter cannot prove what they voted for, even if they wanted to

2. **Voter Receipt Design**
   - **Receipt shows:** "Your vote for constituency [name] has been recorded at [time]."
   - **Receipt does NOT show:** candidate name, booth location, or enabling extraction
   - QR code links to verification portal (post-election only)
   - Verification portal shows: "Vote confirmed counted" but NOT the vote

3. **Physical Privacy Booth**
   - No recording devices; private voting space
   - Voter cannot photograph ballot or screen
   - Poll worker observes booth entrance, not interior
   - **Redundant UI:** ballot always visible/audible to voter (no hidden content)

4. **Duress Detection (Behavioral AI)**
   - Kiosk monitors: hesitant selections, click patterns, eye-movement (if iris sensor allows)
   - If high duress score: system can alert poll worker (discreetly)
   - Voter can request privacy break or assistance
   - Decision: never automatic override; poll worker intervenes, not system

5. **Anti-Coercion Voting Option**
   - If coercion suspected, voter can request "second ballot" under supervision
   - First ballot marks consumed; second is valid vote
   - Attacker cannot verify which vote actually counted
   - Voter privacy protected; biometric duress signals + override authority preserved

**Residual Risk:**
- Out-of-kiosk coercion (before/after voting)
  - Mitigation: voter education, women's helpline, polling place observer presence

---

#### Threat 4: **Booth Capture / Controlled Kiosk**
**Attacker Goal:** Divert votes at a specific voting node; force all voters toward one candidate  
**Attack Method:**
- Corrupt poll worker; compromise kiosk software
- Pre-install malware; silently change all votes to Candidate_X

**Mitigations:**
1. **Signed Cryptographic Ballot**
   - Vote encrypted locally; signature from HSM-backed blind-signer
   - Tampering detected at central aggregation: signature validation fails
   - Compromised kiosk cannot forge authenticated votes

2. **Kiosk Integrity Monitoring**
   - Secure boot: firmware verified at startup; any modification detected
   - TPM (Trusted Platform Module) attestation: proves software state to server
   - Remote attestation: server challenges kiosk for PCR (Platform Configuration Register) hashes
   - Mismatch → kiosk marked offline; votes held in quarantine

3. **Vote Tallying Anomaly Detection**
   - Statistical model: expected vote distribution by booth (from pilot, historical data, EVM correlation)
   - Real-time flagging: if a kiosk's voting pattern (e.g., 95% for single candidate) deviates >3σ:
     - Trigger human audit
     - Temporarily suspend kiosk pending investigation
     - Affected votes marked for manual review by observers

4. **Observer Access to Audit Trail**
   - Election observers (opposition parties, NOTA supporters) have read-only access to:
     - Vote count by kiosk (not individual votes)
     - Audit hash chain commits
     - Anomaly scores (flagged sessions)
   - Cross-verification: observers can sign off on final tallies

5. **Redundancy: EVM Correlation**
   - Digital votes aggregated and compared against physical EVM tallies
   - If discrepancy >0.1%: election halted; manual recount triggered
   - System acts as authentication layer; EVM remains canonical record

**Residual Risk:**
- Compromised HSM (if key theft occurs at central authority)
  - Mitigation: n-of-m key escrow among political parties; regular audits

---

#### Threat 5: **Network Attack / Vote Injection (MITM)**
**Attacker Goal:** Intercept and modify votes in transit; inject fake votes  
**Attack Method:**
- BGP hijacking or DNS spoofing to redirect kiosk traffic
- Man-in-the-middle SSL break (if PKI compromised)
- Inject votes with forged signatures

**Mitigations:**
1. **Transport Security (mTLS + Certificate Pinning)**
   - TLS 1.3 for all kiosk-server communication
   - Client certificate pinning: kiosk pre-loaded with server cert fingerprint
   - Server cert revocation checked via OCSP stapling (no external lookups)
   - Prevents: DNS hijacking, forged CA certificates, MITM

2. **Cryptographic Vote Authentication**
   - Vote packet contains HMAC-SHA256 of encrypted vote
   - Server verifies: `H = HMAC(server_key, ciphertext)` matches packet value
   - Prevents: vote tampering in transit

3. **Offline Queue & Signed Batches**
   - If connectivity lost, kiosk queues votes locally
   - Each queued vote: signed by kiosk's private key (rotated daily)
   - Batch transmission on reconnection: includes all kiosk-signed votes
   - Server verifies batch signature before accepting votes

4. **Time-Series Consistency Check**
   - Server enforces: no vote can have a timestamp >1 hour in future
   - Prevents: kiosk clock manipulation attacks

5. **Distributed Vote Aggregation**
   - Votes sent to geographically distinct regional servers
   - Each regional server cross-checks vote count with others
   - If regional server's vote count diverges: triggered audit

**Residual Risk:**
- BGP hijack at AS level (nation-state actor with routing infrastructure access)
  - Mitigated by: DNSSEC, RPKI (Route Origin Validation), upstream ISP monitoring

---

#### Threat 6: **Voter Disenfranchisement (False Positive in Fraud Detection)**
**Attacker Goal:** Malicious use of fraud model; deny legitimate voters their vote  
**Attack Method:**
- Tune fraud detection threshold too aggressively
- Flag legitimate voters as fraudulent; block them

**Mitigations:**
1. **Human-in-the-Loop Decision**
   - AI flags for review; humans decide
   - Rejected voters escalated to on-site magistrate (present at polling station)
   - Magistrate verifies identity via Form 60, secondary documents
   - Fallback: manual photo verification with EPIC database

2. **Transparent Scoring**
   - If voter flagged, system explains reason: "Enrollment anomaly at your booth"
   - Voter can contest immediately; magistrate rules on spot
   - Decision logged; escalated to ECI regional office

3. **Model Calibration Against Historical Audit**
   - Use past ECI disenfranchisement data to set thresholds
   - Aim for: <0.1% false positive rate on fraud scoring
   - Held constant across all polling stations (no regional bias)

4. **Appeal Mechanism**
   - Voter denied on election day can file expedited appeal (post-election, within 7 days)
   - ECI auditor reviews case; if error, vote re-counted

5. **Regular Audits**
   - Post-election: audit all flagged-and-rejected voters; measure false positive rate
   - If rate >0.5%: model retraining; potentially invalidate that model version's decisions

---

#### Threat 7: **Insider Attack / Rogue Administrator**
**Attacker Goal:** Corrupt the voting system from within; access private keys, modify ledger  
**Attack Method:**
- System administrator with database access
- Modify vote tallies or access audit logs
- Exfiltrate private cryptographic keys

**Mitigations:**
1. **Role-Based Access Control (RBAC)**
   - Separate duties: vote processing ≠ audit log access ≠ key management
   - Database access logs: every query audited; unusual access flagged
   - No single admin has full system access

2. **Hardware Security Modules (HSMs)**
   - Private keys never stored on general servers
   - All cryptographic operations (signing, decryption) happen in HSM
   - HSM enforces access policies; keys cannot be extracted, only used

3. **Cryptographic Commitment**
   - Votes encrypted with ephemeral keys before leaving kiosk
   - Keys stored in HSM, never accessible to database administrators
   - Even if admin corrupts database, encrypted votes remain secure

4. **Immutable Audit Log**
   - Hyperledger Fabric ledger: all additions cryptographically committed
   - Admin cannot delete or reorder audit entries
   - Chain of custody: each entry hashed with previous

5. **M-of-N Separation of Duties**
   - Decryption of vote tallies requires quorum approval
   - E.g., 2-of-3 from: ECI chief / Opposition representative / Independent observer
   - Rogue admin alone cannot decrypt all votes

6. **Post-Election Forensics**
   - All system logs preserved on immutable storage (WORM — Write Once, Read Many)
   - Post-election audit: forensic analysis by CERT-In
   - Detect: unauthorized access patterns, key compromise, database modifications

**Residual Risk:**
- Rogue admin + corrupt IT director (collusion)
  - Mitigated by: multi-party threshold schemes, external forensics audits

---

### 3.2 Attack Denial / Out-of-Scope

The following attacks are acknowledged but **not in scope for the system** (mitigated by electoral process / policy, not tech):

1. **Voter Suppression (Deletion from Electoral Roll)**
   - Voters simply not registered, pre-election
   - Mitigation: ECI's annual roll verification; civil society monitoring
   - System cannot detect; human/political process

2. **Ballot Stuffing (Non-Registered Voters Voting)**
   - Attacker votes despite not being on electoral roll
   - Mitigation: biometric cross-check against UIDAI + EPIC database
   - System provides technical boundary; human enforcement required (poll workers)

3. **Election Commission Corruption / Nationalized Fraud**
   - Entire ECI hierarchy conspires to rig election
   - Mitigation: International observers, opposition party access, source code transparency
   - System cannot defend; political/constitutional process

4. **Computational Break of Cryptography**
   - Adversary breaks RSA-2048 or discovers ECDSA collision
   - Assumption: cryptography remains secure per current standards
   - Mitigation: post-election audit of physical EVMs against digital tallies; transition to post-quantum crypto in future

5. **Voter Coercion Outside System**
   - Family pressure, political intimidation before election
   - Mitigation: voter education, women's safety measures, polling place observer presence
   - System cannot detect or prevent; social/political measures

---

## 4. TECH STACK JUSTIFICATION

### 4.1 Backend Runtime: Go or Rust

**Choice:** **Go** (primary), **Rust** (optional for crypto module)

**Rationale:**

| Criterion | Go | Rust | Alternative (Rejected) |
|---|---|---|---|
| **Memory Safety** | GC'd (acceptable for auth svc latency) | Manual/owned (zero-copy, lower GC pause) | Java/C# — higher latency, large runtime |
| **Concurrency** | Goroutines (M:N, very efficient) | Async/await + tokio (lower overhead than Go) | Node.js — single-threaded, bottleneck |
| **Cryptography Library Support** | libsodium, OpenSSL bindings mature | libsodium, RustCrypto well-maintained | Python — too slow for auth service |
| **Deployment Footprint** | Static binary, <100MB | Static binary, <50MB | Java — JVM overhead in kiosk |
| **Team Familiarity (India IT)** | High (used in government, startups) | Growing; niche expertise | C/C++ — security bugs, recruitment harder |
| **Zero-Knowledge Proof Integration** | Go-based ZoKrates available | Rust native libraries (Arkworks) | Scala — overkill |

**Go Selected For:**
- Auth service, vote aggregator, nullification ledger API
- Fast startup, low memory for kiosk local processing
- Strong net, crypto/sha256, encoding/json stdlib

**Rust Optional For:**
- Blind signature HSM driver (crypto-critical path)
- Liveness detection inference engine (memory-constrained kiosk)
- Rewrite if performance audit shows Go inadequate

**Deployment:** `GOOS=linux GOARCH=amd64` cross-compile for NIC Cloud VM fleet; `GOOS=windows` for kiosk X86 devices.

---

### 4.2 Machine Learning: Python (PyTorch + scikit-learn)

**Choice:** **Python 3.11** + **PyTorch 2.x** (liveness, anomaly) + **scikit-learn** (fraud enrollment model)

**Rationale:**

| Model Task | Framework | Why |
|---|---|---|
| **Liveness Detection (Biometric Spoofing)** | PyTorch mobile / TensorFlow Lite exported | Real-time inference; <500ms on Snapdragon 8 gen1 (kiosk GPU) |
| **Fraud Ring Detection (GNN)** | PyTorch Geometric | Graph neural networks; existing voter registration adjacency matrix input |
| **Booth Anomaly / Vote Distribution** | scikit-learn (Isolation Forest) | Unsupervised anomaly; simple, interpretable |
| **Enrollment Deduplication Model** | XGBoost | Gradient boosting; Feature importance plot for audit |

**Models to Train:**

1. **Liveness Classifier**
   - Input: 3D depth + texture map from kiosk camera
   - Architecture: MobileNetV3 (depth) + Conv2D (texture)
   - Output: P(genuine biometric) ∈ [0, 1]
   - Training data: real fingerprints (NIST FRVT dataset), synthetic spoofed (generated silicone scans)
   - Deployment: QNN (Qualcomm Neural Network) on-device; <200MB model file

2. **Enrollment Anomaly Detector**
   - Input: voter_roll row (age, address, phone, photo embedding)
   - Feature engineering:
     - Address geocoding → cluster detection
     - Phone number → carrier, region
     - Face embedding (pre-trained ResNet50) → similarity to other voters
     - Temporal: registration date, age distribution
   - Algorithm: Isolation Forest (unsupervised)
   - Output: anomaly_score ∈ [0, 1] per voter; per-booth aggregate
   - Threshold: auto-calibrated to 0.1% false positive rate

3. **Graph Neural Network (Fraud Ring Detection)**
   - Input: voter registration graph
     - Nodes: voters (features: age, address, phone, photo)
     - Edges: shared address, shared phone, similar photos
   - Architecture: GraphSAGE or GCN
   - Task: node classification — predict if node is suspicious
   - Output: node fraud likelihood
   - Post-process: find connected components of high-risk nodes (potential fraud rings)
   - Deployment: batch job (daily pre-election, real-time during voting if latency allows)

4. **Vote Distribution Anomaly Detector**
   - Input: (timestamp, kiosk_id, constituency_id) streams
   - Historical baseline: average vote distribution by constellation (constituency × kiosk type)
   - Detector: Isolation Forest or EWMA control chart
   - Alert: P(vote pattern | kiosk, time) < 0.05
   - Output: flagged kiosks for audit

**Data Pipeline:**
```
Raw voter rolls (ECI)     Voter photos (EPIC)
         ↓                        ↓
 [Data Anonymization]  [Face Embedding Pipeline]
         ↓                        ↓
 Feature Extraction ←───────────→ Photo features
         ↓
 [Training Notebooks] (Jupyter)
         ↓
 Trained model artifacts (.pth, .joblib)
         ↓
 [ONNX Export] (standardized format for deployment)
         ↓
 Production serving: FastAPI + TorchServe
```

**Privacy in ML:**
- All voter names/IDs stripped before model training
- Features used: address anonymized (via geocoding), age (binned), photo embedding (hash, no storage)
- No backpropagation through voter identities — federated learning not required (data already aggregated)

---

### 4.3 Frontend: React + Electron (Kiosk UI) or Flutter (Mobile)

**Choice:** **Electron + React** for kiosk; **Flutter** for voter pre-registration mobile/web

**Rationale:**

| UI Layer | Technology | Reason |
|---|---|---|
| **Polling Booth Kiosk** | Electron (Chromium) + React 18 | Cross-platform (Windows, Linux, even macOS); reliable; offline-capable via service workers; offline state mgmt Redux |
| **Mobile Pre-Registration (Voter App)** | Flutter | iOS + Android from single codebase; native performance; offline support (local SQLite) |
| **Web Portal (Verification + Admin)** | Next.js (React) / SvelteKit (SSR) | Fast SSR; SEO for public portal; GraphQL API layer |

**UI/UX Design Goals:**
1. **Accessibility (WCAG 2.1 AAA)**
   - Color contrast ≥7:1
   - Font size ≥18px (in kiosk mode)
   - Screen reader support (ARIA labels)
   - Voice guidance (text-to-speech)
   - Motor accessibility: large buttons, minimal fine motor required

2. **Multilingual (22 Indian Languages)**
   - React i18n library (next-intl)
   - All UI strings externalized to JSON locale files
   - Right-to-left support (Urdu, Persian)
   - Font loading: Google Fonts (Indic language support)

3. **Offline Capability (Kiosk)**
   - Service Worker caches UI bundle (initial 50MB)
   - Redux persist: local state to IndexedDB
   - Background sync: queue votes locally until connectivity restored
   - PWA manifest: install as standalone app

4. **Ballot Rendering (Progressive Disclosure)**
   - Screen 1: Language + Accessibility preferences
   - Screen 2: Candidate list (faces, symbols, names in chosen language)
   - Screen 3: Voice playback option ("Your choice: [candidate name]")
   - Screen 4: Confirmation ("Press GREEN to confirm or RED to change")
   - Screen 5: Receipt printout trigger

**Component Libraries:**
- **MUI (Material-UI)** for accessible React components
- **Framer Motion** for smooth offline animations (no jank)
- **Expo** (Flutter equivalent) for rapid prototyping

---

### 4.4 Cryptography Libraries: libsodium + ZoKrates + OpenSSL

**Choice:** **libsodium** (primary), **OpenSSL** (backup for HSM integration), **ZoKrates** (ZKP circuits)

| Crypto Primitive | Library | Reason |
|---|---|---|
| **AES-256-GCM (vote encryption)** | libsodium (NaCl boxes) or OpenSSL | Atomic; constant-time; no padding oracle |
| **ECDSA / EdDSA (voting signatures)** | libsodium (Ed25519) | Fast; small keys; side-channel resistant |
| **Blind Signatures (Schnorr)** | OpenSSL RSA + custom Schnorr | Custom impl required; libsodium no direct support |
| **Hash Functions** | libsodium (SHA-256, BLAKE2) | Crypto-standard; fast |
| **Zero-Knowledge Proofs** | ZoKrates (circuits) | Compile ZK statements to arith. circuits; generate proofs|
| **Random Number Generation** | libsodium (randombytes) | CSPRNG; OS entropy-backed |

**ZKP Example (Eligibility Proof):**
```zokrates
// Circuit: voter_is_eligible_and_not_voted
def main(private identity_token_secret, public identity_token_public, private nullification_check_result) -> bool {
    // ZKP statement: "I know identity_token_secret such that Hash(secret) = public"
    // Without revealing secret itself
    h = sha256pack(identity_token_secret);
    check h == identity_token_public;
    // Statement: nullification check returned NOT_YET_VOTED (0)
    check nullification_check_result == 0;
    return true;
}
```

Deployed via ZoKrates CLI:
```bash
zkc compile circuit.zok
zkc setup  # Generate proving/verification keys
zkc compute-witness -a <args>
zkc generate-proof # Outputs proof JSON
# Server verifies proof: verify(vk, proof) -> true/false
```

---

### 4.5 Audit Ledger: Hyperledger Fabric (Permissioned)

**Choice:** **Hyperledger Fabric 2.x** (permissioned blockchain)

**Why Not Public Blockchain (Bitcoin/Ethereum)?**
- Privacy risk: all votes visible on-chain; election dynamics exposed
- Throughput: Bitcoin ~7 tx/s, Ethereum ~15 tx/s; need 1000+ tx/s for national scale
- Cost: Ethereum gas fees astronomical for millions of votes
- Regulatory: ECI wants control, not decentralized consensus

**Why Hyperledger Fabric?**
- **Permissioned:** only authorized nodes (NIC, ECI regional hubs, observers) can validate blocks
- **Privacy:** channels can partition data (e.g., regional votes on regional channel; results channel)
- **Chaincode Logic:** smart contracts in Go/Java/Node.js; audit logic embedded
- **Throughput:** 1000+ transactions/sec (vs. Bitcoin's 7)
- **Compliance:** proven in Indian banking (RBI sandbox); trusted by regulators

**Fabric Topology:**
```
Peer Nodes (4 regions):
├─ NIC_Central (orderer)
├─ ECI_North (peer)
├─ ECI_South (peer)
├─ ECI_East (peer)
└─ ECI_West (peer)

Observer Nodes (read-only):
├─ Opposition_Party_A (peer)
├─ Opposition_Party_B (peer)
└─ Independent_Monitors (peer)

Channels:
├─ vote_submissions (kiosk → ledger, private to NIC + ECI)
├─ nullification_log (nullification decisions, private to NIC + Auditors)
└─ results_audit (final tallies, readable by all observers post-election)
```

**Chaincode (Vote Acceptance Smart Contract):**
```go
// Chaincode: vote_processor.go
func (s *SmartContract) SubmitVote(ctx contractapi.TransactionContextInterface, 
                                   voteEncrypted string, 
                                   voteSignature string, 
                                   kiosksID string) error {
    // 1. Verify signature format (HSM-signed)
    if !verifySignature(voteSignature) {
        return errors.New("invalid vote signature")
    }
    
    // 2. Check nullification: has this signature been used?
    nullifiedKey := "nullified_" + hashSig(voteSignature)
    nullified, err := ctx.GetStub().GetState(nullifiedKey)
    if nullified != nil {
        return errors.New("voter already voted (duplicate attempt)")
    }
    
    // 3. Record vote in ledger
    voteRecord := Vote{
        VoteID:        generateUUID(),
        VoteEncrypted: voteEncrypted,
        Signature:     voteSignature,
        KioskID:       kiosksID,
        Timestamp:     time.Now().Unix(),
    }
    voteJSON, _ := json.Marshal(voteRecord)
    err = ctx.GetStub().PutState(voteRecord.VoteID, voteJSON)
    if err != nil {
        return err
    }
    
    // 4. Mark signature as consumed (nullify)
    err = ctx.GetStub().PutState(nullifiedKey, []byte("consumed"))
    if err != nil {
        return err
    }
    
    // 5. Emit event for aggregator
    ctx.GetStub().SetEvent("VoteRecorded", voteJSON)
    
    return nil
}

func (s *SmartContract) VerifyAuditTrail(ctx contractapi.TransactionContextInterface, 
                                        fromBlock int64) error {
    // Auditor function: verify chain integrity from block N
    // Returns: hash chain is valid, no tampering detected
    // ...
    return nil
}
```

**Resilience:**
- Ordering service (NIC) runs in HA config (3+ orderers)
- Peer consensus: majority-of-peers agree on block validity
- Ledger replication: each peer maintains full copy; byzantine fault tolerance

---

### 4.6 Database: PostgreSQL + Redis

**Choice:** **PostgreSQL 15** (durable) + **Redis 7.x** (fast cache)

| Layer | Tech | Purpose |
|---|---|---|
| **Voter Rolls (Electoral Database)** | PostgreSQL | ACID transactions; durable on disk; complex queries (geo-join, dedup) |
| **Nullification Cache (Real-Time)** | Redis | Sub-millisecond lookup: "has voter_id been consumed?" |
| **Vote Storage (Encrypted)** | PostgreSQL | Immutable, timestamped records; full-text search for audit |
| **Session State (Kiosk-Local)** | SQLite (on kiosk) | Offline voting queue; no network dependency |

**PostgreSQL Schema (Highlights):**

```sql
-- Voter rolls (ECI Electoral Database)
CREATE TABLE voter_roll (
    voter_id UUID PRIMARY KEY,
    voter_name_enc BYTEA,  -- encrypted; decrypted only for photo match
    epic_number VARCHAR(16) UNIQUE,
    aadhaar_vid_token VARCHAR(64) UNIQUE,  -- tokenized, not raw Aadhaar
    photo_hash VARCHAR(64),  -- SHA-256 of EPIC photo (no raw image stored)
    booth_id INTEGER REFERENCES booths(booth_id),
    age_group INTEGER,  -- binned: 18-25, 26-40, 41-60, 60+
    registration_date DATE,
    state VARCHAR(2),  -- state code
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_epic ON voter_roll(epic_number);
CREATE INDEX idx_aadhaar_vid_token ON voter_roll(aadhaar_vid_token);
CREATE INDEX idx_booth ON voter_roll(booth_id);
CREATE INDEX idx_anomaly_flag ON voter_roll(created_at DESC) WHERE anomaly_flag = true;

-- Vote storage (Post-encryption only)
CREATE TABLE votes (
    vote_id UUID PRIMARY KEY,
    vote_encrypted BYTEA NOT NULL,  -- AES-256-GCM ciphertext
    vote_signature_hash VARCHAR(64) NOT NULL,  -- Hash of blind signature (for dedup)
    kiosk_id UUID NOT NULL REFERENCES kiosks(kiosk_id),
    timestamp_cast TIMESTAMPTZ NOT NULL,
    constituency_id INTEGER,  -- extracted from encrypted vote at count-time only
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_kiosk ON votes(kiosk_id, timestamp_cast);
CREATE INDEX idx_vote_sig_hash ON votes(vote_signature_hash) WHERE vote_signature_hash IS NOT NULL;

-- Nullification ledger (immutable audit log)
CREATE TABLE nullification_ledger (
    ledger_id BIGSERIAL PRIMARY KEY,
    identity_token_hash VARCHAR(64) NOT NULL,
    action VARCHAR(20),  -- 'CONSUMED' or 'FLAGGED'
    timestamp_utc TIMESTAMPTZ NOT NULL,
    kiosk_id UUID,
    action_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_identity_token ON nullification_ledger(identity_token_hash);
CREATE INDEX idx_timestamp ON nullification_ledger(timestamp_utc DESC);

-- Audit hash chain (tamper-detection)
CREATE TABLE audit_hash_chain (
    chain_id BIGSERIAL PRIMARY KEY,
    prev_hash VARCHAR(64) NOT NULL,  -- previous block's hash
    current_hash VARCHAR(64) NOT NULL,  -- this block's hash
    block_data JSONB,  -- { vote_count, ledger_entries, ... }
    block_number BIGINT UNIQUE,
    timestamp_utc TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_chain_sequence ON audit_hash_chain(block_number DESC);

-- Pre-registration for migrant voters
CREATE TABLE migrant_voter_preregistration (
    preregistration_id UUID PRIMARY KEY,
    voter_id UUID UNIQUE REFERENCES voter_roll(voter_id),
    declared_intent TIMESTAMP,  -- must be 2-14 days before election
    authorized_kiosk_id UUID REFERENCES kiosks(kiosk_id),
    status VARCHAR(20),  -- 'PENDING', 'VERIFIED', 'VOTED', 'EXPIRED'
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Redis Usage (Real-Time Nullification):**

```python
# During voting, kiosk queries:
nullified_key = f"voter:consumed:{voter_identity_token_hash}"
result = redis.get(nullified_key)  # nil or "consumed"

# If eligible, mark consumed:
redis.set(nullified_key, "consumed", ex=86400*5)  # 5-day expiry; synced to DB

# Fallback query (on Redis miss / offline):
cursor.execute("SELECT * FROM nullification_ledger WHERE identity_token_hash = %s 
                ORDER BY timestamp_utc DESC LIMIT 1", (hash,))
```

---

### 4.7 Identity APIs: UIDAI Authentication API + DigiLocker + ECI Photo DB

**UIDAI Aadhaar Integration:**
- **API Type:** OAuth 2.0 + KYC/Auth endpoints (per UIDAI spec)
- **No storage:** Aadhaar number never persisted; only Virtual ID (VID) tokenized
- **Usage:**
  1. Kiosk submits: `{aadhaar_vid, biometric_iris_data, liveness_check_result}`
  2. UIDAI returns: `{match_confidence, unique_id_token}` (if match successful)
  3. System stores: unique_id_token (not Aadhaar number)

**DigiLocker Integration:**
- Voter pre-registers; DigiLocker links EPIC / passport / Form 60
- Kiosk can fetch (with voter consent) proof documents
- Backup identity verification if Aadhaar fails

**ECI Photo Database (EPIC Integration):**
- NIC hosts encrypted copy of electoral photos
- Kiosk submits kiosk-captured face photo
- Central photo match module compares: cosine similarity on face embeddings
- Threshold: >95% match confidence for secondary authentication

---

### 4.8 Infrastructure: NIC Cloud / MeghRaj (Indian Cloud)

**Deployment Target:** National Informatics Centre (NIC) Cloud / MeghRaj (MeitY)

**Why NIC/MeghRaj (Not AWS/GCP/Azure)?**
- Data residency: constitution mandates election data remains in India
- Compliance: RBI/MeitY approval; no US CLOUD Act applicability
- Cost: subsidized for government; existing SLA infrastructure
- Control: ECI maintains full operational authority

**Infrastructure Stack:**

```
KVM Hypervisors (NIC Data Centers)
    ↓
[Virtual Machines]
├─ Auth Service (3 VMs, load-balanced)
├─ Vote Aggregator (3 VMs)
├─ Nullification Service (3 VMs)
├─ PostgreSQL Primary (HA with replica)
├─ Redis Cluster (6 nodes for HA)
├─ Hyperledger Fabric Network (4 peer nodes + orderer)
└─ ML Inference Server (GPU-accelerated, separate)

Load Balancer (HAProxy / Nginx)
    ↓
[Storage]
├─ PostgreSQL replicas (block storage, snapshot-based backup)
├─ Hyperledger state DB (LevelDB or CouchDB replicated)
└─ WORM archive (immutable vote backups)

Network:
├─ Private MPLS network (NIC internal)
├─ Encrypted VPN tunnels from kiosks to NIC (OpenVPN + mTLS)
├─ DNSSEC for DNS queries
└─ DDoS mitigation: Cloudflare-like (government-hosted)
```

---

### 4.9 Hardware Security Modules (HSM)

**HSM Deployment:**
- Thales Luna or Gemalto SafeNet (NIST FIPS 140-2 Level 3 minimum)
- Installed at NIC headquarters + 2 hot-standby locations (disaster recovery)
- Keys:
  - Vote encryption master key
  - Blind signature signing key
  - Audit hash chain commitment key
  - TLS server certificate key

**Operations:**
- Key generation: n-of-m secret shares shared among ECI leadership
- Key usage: No individual can command decryption; requires quorum (e.g., 3-of-5)
- Audit logging: all HSM operations timestamped, signed, logged to Hyperledger

---

## 5. PHASED IMPLEMENTATION ROADMAP

### Phase 1: Pilot (Months 1-6) — Single Constituency

**Scope:** 1 constituency, 100-200 polling booths, 500K eligible voters, ~250K expected turnout

**Deliverables:**

1. **Core Backend (Months 1-2)**
   - Auth service (Aadhaar VID + EPIC validation)
   - Vote encryption & decryption pipeline
   - PostgreSQL + Redis setup (pilot data only, no PII retention)
   - Hyperledger Fabric network (3-node test network)
   - Cryptographic signing/verification

2. **Kiosk UI (Months 2-3)**
   - Multilingual ballot (Hindi, English, local language)
   - Accessibility features (voice, screen reader, motor)
   - Biometric capture (local inference, no liveness yet)
   - Offline-mode support

3. **ML Models (Training) (Months 2-4)**
   - Liveness detection model: train on NIST dataset + synthetic spoofing
   - Enrollment anomaly detector: train on sample voter roll
   - Booth anomaly detector: mock data generation
   - Model evaluation: cross-validation, calibration

4. **Election Trial Run (Month 5)**
   - Deploy to 10 test kiosks
   - Internal staff voting simulation
   - 2-3 days dry run
   - Collect logs, latency metrics, UI feedback

5. **Post-Pilot Audit (Month 6)**
   - End-to-end verification: all votes tallied correctly
   - Cryptographic audit: Hyperledger chain integrity verified
   - Security assessment: external agency (CERT-In) audit
   - Issue resolution for Phase 2

**Success Criteria:**
- Zero fraudulent votes in 250K test election
- Liveness model false positive <1%, false negative <0.1%
- Auth service p99 latency <500ms
- Kiosk UI accessibility score >95% (WCAG)
- Identity consumption ledger: 100% deduplication (no double-votes)

---

### Phase 2: Regional Rollout (Months 7-18) — 100 Constituencies, 2 States

**Scope:** 2 states, 100 constituencies, 50M voters, ~25M turnout

**New Deliverables:**

1. **Scaled Backend (Months 7-10)**
   - Multi-region PostgreSQL replication (master-slave across state data centers)
   - Hyperledger network: 8 peer nodes (one per region)
   - CDN for kiosk UI distribution (reduce latency)
   - Load testing: simulate 25M votes over 16 hrs

2. **Migrant Voter Pre-Registration Portal (Months 8-9)**
   - Mobile app (Flutter) + web portal (Next.js)
   - 2-week pre-registration window before election
   - Geo-fenced authorized kiosk selection
   - OTP-less Aadhaar verification

3. **AI Fraud Detection (Full Deployment) (Months 9-12)**
   - Enrollment model: train on 50M voters (2-state roll)
   - Liveness model: tuned on pilot results; deployed to all kiosks
   - Real-time fraud scoring: thresholds calibrated post-pilot
   - Booth anomaly detector: baseline statistics computed

4. **Observer & Auditor Portals (Months 10-12)**
   - Read-only access to vote counts (by constituency)
   - Hyperledger block explorers for observers
   - Audit tools: verify hash chain, retrieve encrypted votes for recount
   - Multi-language support (state languages)

5. **Regulation & Compliance (Months 7-18)**
   - ECI approval: CEC signs off on architecture
   - CERT-In security audit: penetration testing, threat modeling
   - Legal review: Puttaswamy compliance (Aadhaar in system)
   - UIDAI data-sharing agreement finalized

6. **Regional Trial Elections (Month 15)**
   - Actual election in 5 pilot constituencies
   - Full voter turnout
   - Opposition observer presence
   - Post-election audit & certification

**Success Criteria:**
- 25M votes tallied accurately; zero fraud incidents
- System availability >99.5% over 16-hour election window
- Fraud detection model: <0.5% false positive rate on real voters
- Migrant voter: 10-15% of voters enable remote voting; zero duplicates

---

### Phase 3: National Rollout (Months 19-24) — All 543 Lok Sabha Constituencies

**Scope:** All India, 900M eligible voters, ~600M turnout

**New Deliverables:**

1. **Infrastructure Scaling (Months 19-20)**
   - 10-region Hyperledger network (one per state group)
   - PostgreSQL sharding: voter roll sharded by state_district_booth (horizontal scaling)
   - Redis cluster: 30+ nodes for nullification cache
   - Kiosk deployment: 1M+ kiosks across India

2. **Post-Quantum Cryptography (Months 21-22)**
   - Transition RSA-2048 → Lattice-based (e.g., Kyber, Dilithium) for future-proofing
   - Hybrid mode: RSA + post-quantum in parallel (2024-2025)

3. **Disaster Recovery & Failover (Months 20-22)**
   - Hot-standby data centers (each region has backup)
   - Automatic failover: if region goes offline, votes routed to adjacent region
   - Blockchain consensus: Byzantine fault tolerance (>n/3 nodes can be offline)

4. **Continuous Monitoring & Forensics (Months 21-24)**
   - Real-time anomaly dashboards (ECI & CERT-In)
   - Election night command center setup
   - Post-election forensic analysis pipeline

**Success Criteria:**
- 600M votes, zero fraudulent votes
- >99.9% system availability
- Election completed in scheduled 16-hour window
- Post-election audit: ECI certifies integrity
- International observers sign off: election conducted fairly & transparently

---

## 6. LEGAL COMPLIANCE CHECKLIST

### 6.1 Indian Legislation & Regulatory Compliance

| Statute / Framework | Requirement | Implementation | Compliance Status |
|---|---|---|---|
| **Representation of the People Act, 1951** | "One person, one vote"; no disenfranchisement without due process | Nullification ledger: cryptographically enforced deduplication; appeals mechanism for flagged voters | ✓ By design |
| **Conduct of Election Rules, 1961** | EVMs remain canon; voting must be secret | Digital votes encrypted; voter receipt reveals nothing; EVM correlation in audit | ✓ Phased |
| **The Aadhaar Act, 2016** | Aadhaar optional; cannot be sole identity; no mandated storage | Form 60, EPIC, passport accepted; Virtual ID tokenized only; raw Aadhaar never stored | ✓ By design |
| **Puttaswamy Ruling (2018)** | Aadhaar cannot be mandating; right to privacy; proportionality | Opt-in biometric; anonymous voting; no voter tracking; data minimization | ✓ Explicit |
| **Information Technology Act, 2000** | Data protection; cybersecurity standards; incident reporting | NIST CSF compliance; HSM key management; encryption TLS 1.3; incident log to CERT-In | ✓ Infrastructure |
| **Digital Personal Data Protection Act, 2023** | Consent; data minimization; retention limits; user rights | Voter consent model (implicit consent for voting, explicit for pre-reg); ephemeral PII processing; data deletion post-use | ✓ Phased compliance |
| **Electoral Commission of India (ECI) Guidelines** | Vote verification; observer access; open audit | Hyperledger accessible to observers; audit portals (ECI-authenticated); end-to-end verifiability | ✓ Architecture |
| **MeitY Cloud Policy** | Data residency in India | NIC/MeghRaj deployment only; no US cloud providers; MPLS backbone | ✓ Infrastructure |
| **CERT-In Mandatory Standards** | Incident response; disclosure; vulnerability mgmt | Bug bounty program; penetration testing contracts; post-election forensic audit | ✓ Planned |

### 6.2 ECI Operational Compliance

| Operational Requirement | Voting System Compliance |
|---|---|
| Elections conducted on fixed date (ECI directive) | System deployment complete 3 weeks pre-election; no hotfixes after voting starts |
| Election Commission autonomous from government | System admin access segregated; ECI has key escrow; oversight board approval for any changes |
| Voting devices accessible to all candidates' observers | Kiosk logs (anonymized) readable by observers via Hyperledger explorer |
| Transparent & auditable vote count | Hash chain commitment; all votes immutable in ledger; re-verification possible by ECI |
| No vote selling / coercion prevention | Encrypted votes prevent coercion proof; behavioral duress detection; fallback manual voting if flagged |
| Voter privacy (secret ballot) | Vote content cryptographically separated from identity; receipt reveals nothing |
| Accessibility for differently-abled voters | WCAG AAA compliance; voice guidance; motor-accessible UI; Braille voter guides |

### 6.3 Data Protection Impact Assessment (DPIA)

**Compliance:** Conduct formal DPIA per Digital Personal Data Protection Act, 2023

| Processing Activity | Purpose | Legal Basis | Risks Mitigated |
|---|---|---|---|
| Biometric capture (fingerprint + iris) | Identity verification | Voter consent (implicit during voting act) | Spoof detection + liveness check; ephemeral storage |
| Aadhaar VID lookup | Eligible voter confirmation | Voter consent + electoral authority power | VID tokenization; no Aadhaar retention |
| Photo matching (EPIC database) | Identity cross-verification | Electoral authority's own record | Photo match scores; no personal facial recognition database |
| Vote encryption & storage | Vote counting & audit | Electoral authority's statutory duty | Semantic security (vote content never knowable); ledger immutability |
| Behavioral signal capture (duress) | Coercion detection | Accessibility (voter safety) | Signals deleted post-voting; never stored for voter profiling |
| Authentication logs | Fraud detection & audit trail | Electoral authority's statutory duty | PII minimized; only timestamp, kiosk_id, outcome; no names/identities linked |

---

## 7. OPEN QUESTIONS & DECISIONS REQUIRED

### 7.1 Unresolved Technical Decisions

1. **Liveness Detection Modality**
   - ❓ Use 3D depth camera (Samsung Tof) or 2D texture-based (MobileNet)?
   - 🎯 Trade-off: 3D more robust (silicone spoof detection) vs. 2D lower power consumption & cost
   - **Decision Needed:** ECI input on kiosk hardware budget & robustness requirements

2. **Nullification Ledger Consensus**
   - ❓ Hyperledger Fabric PBFT consensus or simpler Raft?
   - 🎯 Trade-off: PBFT more Byzantine-fault-tolerant vs. Raft simpler to operate
   - **Decision Needed:** ECI risk tolerance for node compromise; operational complexity acceptance

3. **Voter Receipt Format**
   - ❓ Printable receipt (thermal printer at kiosk) or digital-only (mobile app)?
   - 🎯 Trade-off: Printable more accessible (elderly, low-literacy); digital more eco-friendly
   - **Decision Needed:** ECI accessibility priorities & infrastructure assumptions

4. **Pre-Registration Enforcement**
   - ❓ Migrant voter pre-registration mandatory 2 weeks prior, or relaxed?
   - 🎯 Trade-off: Mandatory → fraud reduction, complex logistics; Optional → more inclusive, admin overhead
   - **Decision Needed:** ECI policy on migrant voter workflow; balance inclusivity vs. security

5. **Offline Voting Policy**
   - ❓ Allow offline voting if connectivity temporarily lost, or require online always?
   - 🎯 Trade-off: Offline resilient in rural areas (2G networks); requires careful sync/dedup
   - **Decision Needed:** Network assumptions for pilot; fallback strategy if kiosk loses sync

6. **HSM Key Escrow**
   - ❓ n-of-m secret shares to whom? (ECI alone, ECI + opposition, ECI + independent observers)?
   - 🎯 Trade-off: ECI alone = simpler, low transparency; Multi-party = high transparency, complex logistics
   - **Decision Needed:** ECI governance model; multi-party consensus for key access

---

### 7.2 Unresolved Legal/Policy Decisions

1. **Aadhaar Mandate vs. Optional**
   - ❓ System design assumes Aadhaar as optional (compliance with Puttaswamy). Acceptable?
   - 🎯 Alternative identity: EPIC + Form 60 + passport
   - **Decision Needed:** ECI legal framework; confirm non-mandatory Aadhaar in regulations

2. **Voter Privacy vs. Audit Transparency**
   - ❓ How much voter identity linkage is acceptable for fraud investigation post-election (e.g., GIS trace)?
   - 🎯 Trade-off: Full anonymity (privacy) vs. ability to investigate fraud (transparency)
   - **Decision Needed:** ECI policy on post-election forensics; privacy law alignment

3. **Observer Access Scope**
   - ❓ Should opposition party observers have real-time access to anonymized vote counts, or only post-election?
   - 🎯 Trade-off: Real-time = transparency, but could influence reporting; Post-election = less contentious
   - **Decision Needed:** ECI election conduct guidelines; observer protocol

4. **Disenfranchisement Appeal Timeline**
   - ❓ Voter flagged on election day → rejected. Appeal process? Timeline for resolution?
   - 🎯 Current: 7-day post-election appeal; may not affect result if election already certified
   - **Decision Needed:** ECI appeals procedure; legal remedy for false positives

5. **Data Retention & Destruction**
   - ❓ Post-election, when are encrypted votes destroyed? (Current: 5 years per ECI audit requirement)
   - 🎯 Do shadow copies on backup tapes remain encrypted, or destroyed entirely?
   - **Decision Needed:** ECI retention policy; DPIA implications

---

### 7.3 Unresolved Operational Decisions

1. **Kiosk Deployment Model**
   - ❓ One kiosk per 1000 voters (current average)? Or increased density (per 500 voters)?
   - 🎯 Trade-off: Density → longer queues but easier access; Sparse → less congestion but travel burden
   - **Decision Needed:** ECI operational assessment of kiosk cost vs. voter convenience

2. **Kiosk Operator Training**
   - ❓ Poll workers trained on software, or dedicated tech staff?
   - 🎯 Trade-off: Poll workers (existing) vs. new tech team; training complexity
   - **Decision Needed:** ECI HR/training capacity; timeline

3. **Fraud Threshold Calibration**
   - ❓ How should fraud score thresholds be set? (Current proposal: <0.1% false positive baseline)
   - 🎯 Risk: if too high → disfranchises legitimate voters; too low → fraud passes through
   - **Decision Needed:** Historical audit data on disenfranchisement rates; acceptable fraud leak tolerance

4. **Election Night Verification**
   - ❓ Real-time vote tally published during voting, or only post-voting?
   - 🎯 Trade-off: Real-time = transparency; risk of psychological effect on turnout if early tallies favor one candidate
   - **Decision Needed:** ECI policy on results timeline

5. **Technology Transition Plan (If Pilot Fails)**
   - ❓ What is the rollback procedure if system fails mid-election?
   - 🎯 Fallback: full revert to EVM-only voting (physical ballots)
   - **Decision Needed:** ECI contingency plan; failover SLA

---

### 7.4 Unresolved Design Questions

1. **Vote Aggregation Synchronization**
   - ❓ Should offline votes queue locally and sync in batches, or require real-time streaming?
   - 🎯 Batching → simpler offline support, but higher dedup complexity; Streaming → real-time but net-dependent
   - **Decision Needed:** Network assumptions; pilot data on connectivity

2. **Biometric Template Storage & Revocation**
   - ❓ Kiosk-side biometric processing: are biometric templates stored for daily reuse, or generated fresh each vote?
   - 🎯 Reuse → faster repeat voting (accessibility), but storage risk; Fresh → ephemeral, but slower
   - **Decision Needed:** Security vs. performance trade-off; biometric template protection standard

3. **Cross-Booth Voting (Migrant Voter)**
   - ❓ Can migrant at remote kiosk access ANY kiosk in India, or restricted to pre-declared nodes?
   - 🎯 Any = maximum accessibility; Pre-declared = fraud control; Hybrid = middle ground
   - **Decision Needed:** ECI geo-fencing policy; migrant workflow

4. **Coercion Signal Thresholding**
   - ❓ If duress signals detected, should system block vote or alert poll worker (human decides)?
   - 🎯 Block = protective but paternalistic; Alert = respect autonomy, but requires staff intervention
   - **Decision Needed:** Voter autonomy vs. protection; poll worker SLA

5. **EVM Correlation Tolerance**
   - ❓ Digital votes aggregate vs. EVM tally: acceptable discrepancy? (Current: <0.1% or <500 votes)
   - 🎯 Tight tolerance = high confidence digital system works, but may trigger audits for minor variance; Loose = operational ease but less re-assurance
   - **Decision Needed:** ECI certification criteria

---

## 8. RISK REGISTER & MITIGATION

| Risk | Probability | Impact | Mitigation | Severity |
|---|---|---|---|---|
| **Aadhaar Database Breach** (pre-election) | Low (UIDAI is fortified) | Extreme (voter de-anonymization) | Air-gapped integration; cached VID tokens only; UIDAI audit logs | 🔴 Critical |
| **Hyperledger Consensus Failure** | Very Low (tested tech) | Extreme (election halted) | 3+ independent orderers with failover; Byzantine safety proofs | 🔴 Critical |
| **Liveness Model Adversarial Attack** | Medium (sophisticated attack) | High (fraudulent votes cast) | Adversarial training; frequent model audits; secondary photo match; human review escalation | 🟠 High |
| **Vendor Lock-in (HSM Manufacturer)** | Medium (limited options) | High (expensive migration) | Dual-source HSM strategy; interface standardization (PKCS#11); escrow source code | 🟠 High |
| **Poll Worker Collusion** | Medium (human factor) | High (booth capture) | Observer presence; audit logs; statistical anomaly detection; rotating staff | 🟠 High |
| **Voter Coercion Outside System** | High (social/political) | High (vote coercion) | Voter education campaign; women's safety measures; observer vigilance | 🟠 High |
| **Data Center Fire / Loss** | Low (redundancy planned) | Extreme (data loss) | Geographically separated replicas; tape offsite; blockchain immutability | 🔴 Critical |
| **Quantum Key Crack (Future)** | Very Low (timeline >10 yrs) | Extreme (all votes revealed) | Post-quantum crypto transition (planned 2024); lattice-based keys | 🟡 Medium |
| **Kiosk Hardware Failure** | Low (industrial devices) | Medium (votes lost if offline unsupported) | Redundant kiosks in each booth; local encryption & queueing for fault tolerance | 🟡 Medium |
| **False Positive Fraud Flag** | Medium (model overcalibration) | High (legitimate voter disenfranchised) | Appeal mechanism; magistrate override; post-election audit of false positives | 🟠 High |

---

## 9. SUCCESS METRICS & KPIs

| KPI | Target | Measurement |
|---|---|---|
| **System Availability** | >99.5% (during 16-hr voting window) | Uptime monitoring; post-election report |
| **Vote Accuracy** | 100% (zero fraudulent votes) | EVM correlation + audit recount |
| **Liveness False Positive Rate** | <1% | Model testing on pilot voters |
| **Liveness False Negative Rate** | <0.1% | Spoofed biometric challenge tests |
| **Enrollment Deduplication** | 100% (zero ghost voters) | Post-election audit of nullification ledger |
| **Voter Experience Time (Avg)** | <5 minutes (per vote) | Kiosk timing logs |
| **Accessibility Score** | >95% (WCAG AAA) | Third-party audit; user surveys |
| **Mobile App Download** | >10M (pre-registration) | Play Store / App Store metrics |
| **Migrant Voter Participation** | 10-15% (of total voters) | Pre-registration + vote correlation |
| **Appeal Resolution Time** | <7 days post-election | ECI admin logs |
| **Audit Trail Integrity** | 100% (no tampering detected) | Hash chain verification |
| **Observer Satisfaction** | >80% satisfaction survey | Post-election feedback |

---

## 10. NEXT STEPS & Immediate Actions (Months 1-3)

1. **Secure ECI Approval** — Present architecture to Election Commission; obtain CEC sign-off
2. **UIDAI Coordination** — Finalize API contracts; obtain sandbox credentials
3. **Hire Core Team** — Backend leads, crypto engineer, ML engineer, frontend architect, DevOps
4. **Infrastructure Setup** — Provision NIC/MeghRaj VMs; install PostgreSQL, Redis, Hyperledger
5. **Vendor Selection** — HSM procurement; shortlist kiosk hardware
6. **Security Audit RFP** — Engage CERT-In-empaneled agency for threat modeling
7. **Legal Review** — ECI legal dept. sign-off on Puttaswamy compliance
8. **Pilot Recruitment** — Identify single constituency for Phase 1

---

**Document Prepared By:** [AI System Design Team]  
**Review Status:** Draft for ECI Stakeholder Review  
**Classification:** Internal → Stakeholder Circulation

---

*End of System Architecture & Design Specification v1.0*
