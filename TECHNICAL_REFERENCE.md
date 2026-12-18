# TECHNICAL IMPLEMENTATION QUICK REFERENCE

**Audience:** Backend/Frontend/DevOps engineers implementing the voting system  
**Use This:** Check before writing code to ensure alignment with architecture

---

## SECTION 1: CRITICAL DO'S & DON'Ts

### ❌ ABSOLUTE NO-NOS (Will Cause System Failure)

| Category | ❌ DO NOT | Why | Consequence |
|---|---|---|---|---|
| **Biometric Storage** | Store raw fingerprint/iris data anywhere (except kiosk RAM) | Constitutes PII; violates privacy-by-design; Puttaswamy violation | Legal challenge; data breach liability |
| **Aadhaar Storage** | Persist raw Aadhaar numbers in database | Violates Aadhaar Act 2016 + Puttaswamy judgment | Fine ₹5 Lakhs per violation; system decertification |
| **Vote Content** | Encrypt vote with same key used for voter identity blinding | Breaks semantic security; allows identity-vote linkage | Voter privacy destroyed; coercion becomes proof-able |
| **Nullification Ledger** | Delete entries after election | Ledger must be immutable for post-election audit | Audit trail destroyed; fraud coverup possible |
| **API Testing in Prod** | Test UIDAI / ECI APIs against live voter database | Will flag legitimate voters as fraudulent; disfranchisement | Massive voter complaints; legal liability |
| **Cryptographic Shortcuts** | Use hardcoded keys, predictable IVs, non-CSPRNG randomness | Catastrophic security failure | Entire voting system compromised |
| **Offline Voting Merge** | Merge offline-queued votes without dedup check | Same voter can vote multiple times offline | Mass fraud possible |

---

### ✅ CRITICAL DO'S

| Category | ✅ MUST DO | Why | Impact |
|---|---|---|---|---|
| **Key Rotation** | Rotate session keys after every vote; daily master key rotation | Limits exposure if key leaked | Time-bounded compromise |
| **Audit Logging** | Log every auth attempt, vote acceptance, rejection with timestamp | Essential for post-election forensics | Enables fraud investigation |
| **Nullification Sync** | Synchronize nullification ledger every 60 seconds between Redis cache + PostgreSQL | Prevents cached stale state leading to double-votes | Real-time dedup guarantee |
| **HSM-Only Signing** | All cryptographic signatures must use HSM; no keys on general servers | Prevents insider key theft | Private keys stay in secure hardware |
| **Offline Graceful Degrade** | If connectivity lost, kiosk queues votes locally; vote rejection = local discard (not server-side error) | Voters don't lose votes due to network glitch | Resilience in rural / 2G areas |
| **mTLS Everywhere** | All service-to-service and kiosk-to-server communication: TLS 1.3 + client certificates | Prevents MITM/spoofing attacks | Network security |

---

## SECTION 2: API CONTRACTS

### 2.1 Auth Service (Kiosk → Central)

**Endpoint:** `POST /api/v1/auth/verify`

```json
{
  "REQUEST": {
    "voter_biometric_hash": "sha256(fingerprint||iris)",
    "aadhaar_vid_token": "VID_token_from_UIDAI",
    "liveness_score": 0.98,
    "kiosk_id": "uuid",
    "timestamp": "2026-05-20T10:30:00Z"
  },
  
  "RESPONSE (Success)": {
    "status": "VERIFIED",
    "eligible": true,
    "identity_token_blinded": "m'_from_blind_sig_protocol",
    "challenger_nonce": "random_for_ZKP",
    "server_attestation": "{signed_JWT}"
  },
  
  "RESPONSE (Fraud Flag)": {
    "status": "FLAGGED",
    "reason": "anomaly_score_7.2",
    "recommendation": "ESCALATE_TO_MAGISTRATE",
    "kiosk_action": "PROMPT_FOR_FORM60"
  },
  
  "RESPONSE (Double Vote Attempt)": {
    "status": "REJECTED",
    "reason": "VOTER_ALREADY_VOTED",
    "kiosk_action": "DISPLAY_ERROR_SCREEN"
  }
}
```

**Security:**
- Request/response: AES-256-GCM encrypted inside TLS tunnel
- Biometric hash: salted with random nonce (never same hash for same person)
- Aadhaar VID: must NOT leak raw Aadhaar; only tokenized form

---

### 2.2 Nullification Service (Check if Voter Already Voted)

**Endpoint:** `GET /api/v1/nullification/check`

```
URL Params:
  - signature_hash: hash(blind_signature)
  - timestamp: vote_timestamp

RESPONSE (Not Yet Voted):
{
  "status": "ELIGIBLE",
  "consumed": false,
  "action": "PROCEED_TO_BALLOT"
}

RESPONSE (Already Voted):
{
  "status": "DUPLICATE_ATTEMPT",
  "consumed": true,
  "consumed_at": "2026-05-20T10:25:00Z",
  "action": "REJECT_VOTE"
}

Fallback (Offline):
{
  "status": "OFFLINE",
  "action": "CHECK_LOCAL_CACHE",
  "cache_freshness": "300s_old"
}
```

**Latency Requirement:** p99 < 50ms (sub-second authorization)  
**Cache:** Redis with 5-minute expiry + fallback to PostgreSQL

---

### 2.3 Vote Submission (Kiosk → Central)

**Endpoint:** `POST /api/v1/votes/submit`

```json
{
  "vote_id": "uuid_generated_by_kiosk",
  "vote_encrypted": "base64(AES_GCM_ciphertext)",
  "voter_blind_signature": "signature_from_HSM",
  "kiosk_id": "uuid",
  "timestamp_cast": "2026-05-20T10:30:00Z",
  "receipt_pin_hash": "bcrypt_hash(user_optional_pin)"
}
```

**Validation (Server-side):**
1. Verify vote_encrypted is valid AES-GCM (correct MAC tag)
2. Verify voter_blind_signature is valid (HSM public key)
3. Check nullification: is signature_hash in consumed_set?
4. If eligible: add to consumed_set; write to PostgreSQL; emit event

**Response:**
```json
{
  "status": "RECORDED",
  "vote_id": "vote_uuid",
  "receipt_id": "hash(vote_id||timestamp)",
  "ledger_commit_hash": "h_123456",
  "hyperledger_block": "block_2048"
}
```

---

### 2.4 Voter Receipt Verification (Post-Election, Public Portal)

**Endpoint:** `GET /api/v1/public/verify-receipt`

```
URL Params (URL-safe, voter-friendly):
  - receipt_id: public identifier
  - receipt_pin: optional PIN for extra security

RESPONSE:
{
  "receipt_found": true,
  "counted": true,
  "message": "Your vote was recorded and counted on May 20, 2026 at 10:30 AM."
  // NO DATA RETURNED: vote content, vote location, constituency details, etc.
}
```

**Privacy Note:** No vote content, no kiosk location, no voter identity — only confirmation vote exists in tally.

---

## SECTION 3: DATABASE SCHEMA (Key Tables)

### PostgreSQL

```sql
-- VOTER ROLLS (Electoral Database)
CREATE TABLE voter_roll (
    voter_id UUID PRIMARY KEY,
    epic_number VARCHAR(16) UNIQUE NOT NULL,
    aadhaar_vid_token VARCHAR(64) UNIQUE,  -- NEVER raw Aadhaar
    photo_hash VARCHAR(64) NOT NULL,  -- hash of face for matching
    booth_id INTEGER REFERENCES booths(booth_id),
    age_group INT CHECK (age_group IN (1,2,3,4)),  -- 18-25, 26-40, 41-60, 60+
    registration_timestamp TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) DEFAULT 'ACTIVE'  -- ACTIVE, DISPUTED, DECEASED
);
CREATE INDEX idx_epic ON voter_roll(epic_number);
Create INDEX idx_aadhaar_vid ON voter_roll(aadhaar_vid_token);

-- VOTES (Encrypted, Immutable)
CREATE TABLE votes (
    vote_id UUID PRIMARY KEY,
    vote_encrypted BYTEA NOT NULL,  -- semantic security: never same plaintext
    vote_signature_hash VARCHAR(64) NOT NULL UNIQUE,  -- for dedup
    kiosk_id UUID NOT NULL,
    timestamp_cast TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_kiosk_time ON votes(kiosk_id, timestamp_cast);

-- NULLIFICATION LEDGER (Immutable, tamper-evident)
CREATE TABLE nullification_ledger (
    ledger_id BIGSERIAL PRIMARY KEY,
    signature_hash VARCHAR(64) NOT NULL,
    action VARCHAR(20),  -- 'CONSUMED', 'FLAGGED', 'REJECTED'
    timestamp_utc TIMESTAMPTZ NOT NULL,
    reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_sig_hash ON nullification_ledger(signature_hash);

-- AUTH LOGS (PII-minimal, for audit only)
CREATE TABLE auth_logs (
    log_id BIGSERIAL PRIMARY KEY,
    kiosk_id UUID NOT NULL,
    biometric_hash_first_6_chars VARCHAR(6),  -- NO FULL HASH; just for stat tracking
    fraud_score FLOAT,
    result VARCHAR(20),  -- VERIFIED, FLAGGED, REJECTED
    timestamp_utc TIMESTAMPTZ NOT NULL,
    reason TEXT
);
```

### Redis

```
Key: "voter:consumed:{signature_hash}"
Value: "consumed"
TTL: 5 days (5*86400s)

Key: "kiosk:quota:{kiosk_id}:{day}"
Value: vote_count
TTL: 24h (rolling daily count)

Key: "fraud:anomaly:{booth_id}:{hour}"
Value: vote_distribution_json
TTL: 7 days
```

---

## SECTION 4: CRYPTOGRAPHY SPECIFICATIONS

### 4.1 Vote Encryption

```
Algorithm: AES-256-GCM
Plaintext: {
  "constituency_id": 123,
  "candidate_id": 42,
  "timestamp": 1234567890,
  "padding": "random_8_bytes"
}
IV/Nonce: 96 bits, CSPRNG-generated (NO REUSE!)
Auth Tag: 128 bits (GCM internal)
AAD (Additional Authenticated Data): vote_id || kiosk_id
Output: ciphertext || auth_tag || IV

Key Management:
- Master key: in HSM (never exported)
- Session key: per-kiosk, rotated daily, derived via KDF(HSM_key, kiosk_id, day_counter)
```

**Library:** `libsodium.crypto_aead_aes256gcm_*` or `OpenSSL EVP_*`

---

### 4.2 Blind Signatures (Identity Decoupling)

```
Scheme: Schnorr blind signature (or RSA blind signature if legacy)

Kiosk (Voter Device):
1. Generate random: r ∈ [1, n-1]
2. Create message to blind: m = H(voter_identity_token)
3. Blind: m' = m * r^e (mod n)  [RSA notation]
4. Send m' to HSM

HSM (Central Authority):
5. Sign: σ' = (m')^d (mod n)
6. Return σ' to kiosk
7. DO NOT retain m' or m (forget it immediately)

Kiosk (Unbind):
8. Unblind: σ = σ' * r^(-1) (mod n)
9. Now holds: valid signature on originally-hidden m
10. σ proves "I am a valid voter" without revealing identity to anyone (even HSM)

Verification (Later):
11. Server: verify(σ) = true? → indicates "valid identity"
12. No linkage: σ alone tells you nothing about voter's identity or vote

Key Property:
- HSM never learns the unblinded message (voter identity)
- Kiosk has proof of authenticity (signature)
- Nullification service can check: "has σ been used?" without knowing whose σ
```

**Library:** `libsodium` (Ed25519 variant) or `OpenSSL BIGNUM + BN_*`

---

### 4.3 Zero-Knowledge Proof (Eligibility Without Identity)

```
ZK Statement:
"I know an identity_token such that:
 1. hash(identity_token) = known_public_value
 2. identity_token has NEVER been voted before (in nullification ledger)"

Schnorr ZKP Flow:
Prover (Central Auth Service):
  1. Commitment: a = g^r (mod p); send a
  2. Verifier sends random challenge: c
  3. Response: z = r + c*identity_token (mod q)
  4. Prover sends: (a, c, z)

Verifier (Nullification Service):
  5. Check: g^z = a * public_key^c (mod p)
  6. If true: "I know the identity_token satisfies the constraints"
  7. If false: reject

Soundness:
- Prover cannot fake proof (commitment binds them)
- Verifier learns nothing about identity_token value
- Repeated proofs don't leak info (randomness essential)
```

**Library:** `ZoKrates` (circuit-based) or hand-implemented `libsodium` (scalar math)

---

### 4.4 Key Derivation & Rotation

```
Session Key Generation (Per Kiosk, Per Day):
  session_key = HKDF-SHA256(
    IKM = HSM_master_key,
    salt = sha256(kiosk_id || date),
    info = "vote_session_key",
    L = 32  // 256 bits for AES-256
  )
  Note: Different key every day; if leaked, only one day's votes exposed

HSM Private Key Rotation:
  - Primary: every 5 days (during low-voting hours)
  - Backup key generated; previous key added to archive
  - Old key: deleted with cryptographic certainty (secure wipe)
  - Backup: stored in Shamir n-of-m in secure safes (3 locations)

TLS Certificate Rotation:
  - Every 90 days (or on compromise)
  - Kiosk certificate: issued by NIC CA; pinned in kiosk firmware
  - Server certificate: public infrastructure (standard HTTPS)
```

---

## SECTION 5: DEPLOYMENT CHECKLIST

### Pre-Election (3 Weeks Before)

- [ ] All kiosks deployed; TPM firmware verified
- [ ] Biometric sensors calibrated (liveness model tested)
- [ ] All keys in HSM; secret shares distributed
- [ ] PostgreSQL + Redis failover tested
- [ ] Hyperledger consensus: all 4+ peers online & synced
- [ ] Voter rolls uploaded to PostgreSQL (ECI export verified)
- [ ] Auth APIs (UIDAI, ECI Photo DB) in production; load-tested
- [ ] Observer access portals (Hyperledger explorer) configured
- [ ] Network latency tested: p99 auth time <500ms from kiosk
- [ ] Disaster recovery drill: simulate kiosk failure, offline voting sync

### Election Day

- [ ] System monitoring dashboard live (real-time vote count, anomaly scores)
- [ ] Alert team on standby (Slack/WhatsApp group)
- [ ] HSM quorum members on-call (for emergency key access if needed)
- [ ] ECI command center staffed
- [ ] Opposition observers logged into Hyperledger console (read-only)
- [ ] Emergency hotline active for kiosk issues

### Post-Election (Week 1)

- [ ] Vote decryption: quorum unlocks HSM; decrypt all ballots (physical ceremony)
- [ ] Tally finalization: count all votes by constituency
- [ ] EVM correlation audit: compare digital vs. EVM results (<0.1% tolerance)
- [ ] Audit hash chain verification: spot-check 10% of Hyperledger blocks
- [ ] Forensic review: scan for anomalies, fraud patterns
- [ ] Observer sign-off: opposition parties certify integrity
- [ ] Post-election false positive audit: review all fraud-flagged voters; measure FP rate

---

## SECTION 6: MONITORING & ALERTING

### Real-Time Dashboard Metrics

```
Metrics to Display (Every 5 Seconds):
- Total votes received: 1,234,567
- Votes per minute (trend): 1,200 vpm (capacity: 5,000 vpm)
- Auth success rate: 99.8%
- Fraud flags: 2,341 (0.19% of votes)
- Double-vote attempts: 0 (nullification working!)
- Kiosk availability: 99.7% (98,500 of 100,000 online)
- Average auth latency: 240ms (p99: 450ms)
- Vote tallies by constituency (live, anonymized)

Alerts (Critical):
- "Auth service down" → page on-call engineer
- "Nullification ledger sync >5min behind" → escalate to DB team
- "Fraud score >1% of votes" → alert ECI monitor
- "Kiosk availability <95%" → regional coordinator
- "3+ failed HSM operations" → HSM team
```

### Post-Election Analytics

```
Reports to Generate:
1. Vote count by constituency (final tally)
2. EVM correlation (digital vs. physical)
3. Fraud detection breakdown (model precision/recall)
4. Regional patterns (vote velocity by booth, anomalies)
5. Voter experience metrics (avg auth time, UI errors)
6. System reliability (uptime, outage incidents)
7. Observer sign-offs (digital audit trail)
```

---

## SECTION 7: SECURITY HARDENING

### Network Security

```
❌ BLOCKED:
- No direct HTTP (only HTTPS)
- No kiosk talks directly to database (API gateway only)
- No foreign cloud providers
- No VPN to US servers

✅ ENFORCED:
- All traffic: TLS 1.3
- mTLS: client certs on kiosk + server
- Certificate pinning: kiosk hardcoded with server cert fingerprint
- DDoS mitigation: rate limiting per IP + content filtering
- Fire all: internal MPLS backbone (NIC managed)
```

### Code Injection Prevention

```
Vote Encryption Input:
  constituency_id: integer (strict type; no string injection)
  candidate_id: integer
  All inputs validated server-side; no client-side trust

Database Queries:
  Use parameterized queries ALWAYS
  ❌ WRONG: db.query("SELECT * FROM voters WHERE epic = " + user_input)
  ✅ RIGHT: db.query("SELECT * FROM voters WHERE epic = ?", [user_input])

API Responses:
  JSON schema validation (JSONSchema.org)
  No arbitrary JSON structures; whitelist all fields
```

### Key Management

```
Who has what key:
- Master Key: HSM (n-of-m escrow: ECI + Opposition + Observer)
- Session Keys: KDF'd daily; stored in kiosk RAM (ephemeral)
- HSM Private Key: NEVER leaves HSM (operations only via HSM API)
- TLS Certs: standard PKI (issued by NIC CA)

Compromise Response:
- If session key leaked: keys rotated automatically at midnight
- If HSM key compromised: declare incident; rotate keys immediately (n-of-m quorum needed)
- If kiosk crypto key leaked: quarantine kiosk; invalidate votes from that kiosk (escalate to ECI)
```

---

## SECTION 8: COMMON IMPLEMENTATION MISTAKES (Avoid These!)

1. **❌ Storing voter identity with vote**
   - Wrong: `INSERT votes (vote_encrypted, voter_id, ...) VALUES (...)`
   - Right: `INSERT votes (vote_encrypted) VALUES (...)`  [NO voter_id]

2. **❌ Reusing encryption key across all votes**
   - Wrong: `key = fixed_key; ciphertext = encrypt(vote, key)`
   - Right: `session_key = derive_key_for_day(); ciphertext = encrypt(vote, session_key)`

3. **❌ Forgetting to unblind signature**
   - Wrong: Kiosk stores `blind_signature` directly
   - Right: `unblind(blind_signature)` → use for nullification check

4. **❌ Not checking nullification in time**
   - Wrong: Check nullification ledger, then 2 seconds later send vote to DB
   - Right: Check nullification, immediately mark consumed, atomically write vote (lock DB row briefly)

5. **❌ Logging full biometric data**
   - Wrong: `audit_log.biometric = full_fingerprint_hash`
   - Right: `audit_log.biometric_sample = first_6_chars_of_hash`  [sufficient for tracking; not full re-identification]

6. **❌ Trusting election day fix**
   - Wrong: Deploy new code hotfix during voting (may cause inconsistency)
   - Right: Lock code 3 weeks before election; NO changes during voting

7. **❌ Offline voting without queuing**
   - Wrong: Reject vote if offline (voter loses vote)
   - Right: Queue vote locally; sync when online

8. **❌ Observer portal with live results**
   - Wrong: Show real-time vote counts by candidate (psychological effect on turnout)
   - Right: Show vote counts by constituency/kiosk (anonymized); results only post-election

---

## SECTION 9: TESTING REQUIREMENTS

### Pre-Deployment Tests (Mandatory)

```gherkin
Scenario: Prevent Double Voting (Core Requirement)
  Given a voter "Alice" with biometric fingerprint
  When Alice votes at kiosk_1 at 10:00 AM
  And Alice's identity token marked consumed in nullification ledger
  And Alice tries to vote at kiosk_2 at 10:05 AM with same biometric
  Then system rejects: "You have already voted"
  And vote is not recorded

Scenario: Encrypt Vote; Prevent Decryption Without Quorum
  Given encrypted vote V1 in PostgreSQL
  When I query database raw data
  Then vote_encrypted is unreadable (AES-256-GCM ciphertext)
  And decryption requires HSM quorum (3-of-3: ECI + Opposition + Observer)

Scenario: Liveness Detection (Spoofed Biometric)
  Given silicone fingerprint or printed iris image
  When attacker presents to kiosk
  Then liveness_model.predict(biometric) < 0.5 (fails)
  And kiosk prompts for Form 60 secondary verification

Scenario: Offline Voting Queue & Sync
  Given kiosk loses internet connectivity
  When voter casts vote
  Then vote stored locally in SQLite; not sent to central server
  And when connectivity restored
  Then all queued votes synced to central DB with proper dedup
```

### Load Testing

```
Capacity: System must handle 1,000 votes/min per region
  - Auth latency: p99 < 500ms
  - Vote submission latency: p99 < 1 second
  - Nullification check: p99 < 50ms

Test Tool: Apache JMeter / Gatling
  - Simulate 500K voters over 16 hours
  - Monitor PostgreSQL, Redis, Hyperledger consensus stability
  - Check no vote loss or corruption
```

---

## QUICK REFERENCE: File Locations (During Development)

```
/backend
  /auth_service         (Go service)
  /vote_aggregator      (Go service)
  /nullification_service (Go service)
  
/ml
  /liveness_detector    (PyTorch model + inference script)
  /enrollment_anomaly   (XGBoost model)
  /booth_anomaly        (Isolation Forest)
  
/frontend
  /kiosk_ui             (React + Electron)
  /mobile_preregistration (Flutter)
  /verification_portal  (Next.js)
  
/crypto
  /vote_crypto          (Go + libsodium bindings)
  /blind_signer_driver  (Go + HSM PKCS#11)
  /zk_circuits          (ZoKrates)
  
/infrastructure
  /terraform            (NIC cloud provisioning)
  /postgresql           (schema migrations)
  /hyperledger          (Fabric network config + chaincode)
  
/audit
  /forensics_toolkit    (post-election analysis scripts)
  /monitor_dashboard    (Grafana, Prometheus configs)
```

---

**Questions?** Refer to SYSTEM_ARCHITECTURE.md for detailed explanations.  
**Need clarification?** Contact the System Architect before implementing.  

**REMEMBER:** This voting system impacts 900 million voters. Engineering excellence is non-negotiable.
