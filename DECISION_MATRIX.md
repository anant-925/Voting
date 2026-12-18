# ECI DECISION MATRIX & TRADE-OFFS

**Purpose:** Quick reference for Election Commission Board to navigate key design decisions  
**Use This To:** Identify which decisions require CEC approval vs. which are technical/implementation details

---

## TIER 1: ARCHITECTURE DECISIONS (CEC-Level Approval Required)

### Decision 1: EVMs as Canonical Record OR Digital System as Co-Equal?

| Option | Approach | Pros | Cons | Recommendation |
|---|---|---|---|---|
| **A: EVM Canon (Recommended)** | Digital system = auth/fraud layer; EVM remains official vote record; digital votes tallied separately & correlated with EVM results for audit | - Maintains public trust in familiar EVM technology<br>- Protects against digital system total failure<br>- Easy to audit: compare digital vs. EVM tallies<br>- Constitutional continuity | - Adds operational complexity (two vote recording systems)<br>- Higher cost (digital + EVM infrastructure) | ✅ **RECOMMEND THIS** |
| **B: Digital System Replaces EVM** | Single digital solution; no physical EVM backup; votes recorded purely digitally | - Simpler operations (one system)<br>- Lower cost<br>- Faster vote counting | - Technology risk: any digital system failure halts election<br>- Public perception risk: "where's the physical record?"<br>- No physical audit trail for public trust<br>- Violates current ECI election conduct rules | ❌ Not recommended |
| **C: Parallel Systems (EVM + Digital, Independent)** | Run both systems simultaneously; votes recorded independently; compare results | - Extreme redundancy; easy to detect tampering<br>- Maximum transparency | - Massive cost & operational complexity<br>- If results differ, unclear which is correct<br>- Voter confusion | ❌ Not recommended |

**ECI APPROVAL:** Choose Option A (EVM Canon) or B (Digital Replaces) — foundational decision affecting entire architecture.

---

### Decision 2: Aadhaar Mandatory / Optional / Preferred?

| Option | Approach | Pros | Cons | Compliance | Recommendation |
|---|---|---|---|---|---|
| **A: Aadhaar Mandatory** | All voters MUST use Aadhaar-based biometric auth | - Simplest (single auth factor)<br>- Fastest deduplication (existing Aadhaar DB) | - Violates Puttaswamy ruling (Aadhaar cannot be sole factor)<br>- Excludes ~80M citizens without Aadhaar<br>- Creates accessibility gap (elderly, marginalized)<br>- Legal challenge likely | ❌ Violates Constitution | ❌ Not recommended |
| **B: Aadhaar Preferred, Form 60 Fallback (Recommended)** | Aadhaar VID primary path; if unavailable/refused, use Form 60 + EPIC + offline verification | - Complies with Puttaswamy<br>- Includes all voters<br>- Aadhaar faster where available<br>- No legal exposure | - Dual-path adds UI/backend complexity<br>- Form 60 verification slower (needs magistrate)| ✅ Puttaswamy-compliant | ✅ **RECOMMEND THIS** |
| **C: Aadhaar Entirely Optional** | All voters use Form 60 / EPIC / passport (no Aadhaar integration) | - Maximum privacy<br>- Simplest (one auth path)<br>- Minimal tech complexity | - Loses Aadhaar's biometric uniqueness<br>- Harder to detect ghost voters<br>- Registration gaps still possible | ✅ Compliant but suboptimal | Optional |

**Key Compliance Note:** Puttaswamy (2018) ruled Aadhaar cannot be "mandating"; must have alternative for all citizens.

**ECI APPROVAL:** Choose Option B (Preferred with Fallback) — balances security, inclusivity, legality.

---

### Decision 3: HSM Key Escrow — Who Holds Decryption Keys?

| Option | Model | Pros | Cons | Decision Authority |
|---|---|---|---|---|
| **A: ECI Alone** | Single custodian (ECI chief or designated officer) holds HSM key escrow for vote decryption | - Simple hierarchy<br>- Fast decision-making<br>- No external delays | - Single point of failure (if ECI head ill/unavailable)<br>- High public distrust (concern of rigging)<br>- Zero transparency to other stakeholders | ⚠️ Risky politically |
| **B: ECI + Opposition Party (2-of-2 Quorum)** | ECI + largest opposition party both must agree to unlock keys | - Checks & balances<br>- Builds cross-party confidence<br>- Prevents unilateral manipulation | - Veto risk (opposition refuses legitimately)<br>- Political stalemate possible<br>- Adds complexity | ✅ Moderate (good balance) |
| **C: ECI + Opposition + Independent Observer (3-of-3 Quorum, Recommended)** | ECI + opposition party + independent judicial/civil society observer all must agree | - Highest legitimacy<br>- Prevents collusion (need 2/3)<br>- Public confidence maximized<br>- Supports claim of transparency | - Slowest decision-making<br>- Coordination complexity<br>- Finding neutral "independent" observer challenging | ✅ **RECOMMEND THIS** |
| **D: Shamir Secret Sharing (n-of-m)** | Key split into m shards; any n shards can reconstruct (e.g., 5-of-8: distribute to 8 custodians, any 5 can unlock) | - Most Byzantine-fault-tolerant<br>- Resilient to 3 custodians being unavailable<br>- Highest security mathematically | - Most complex operationally<br>- Custody chain hardest to audit<br>- Risk if shards lost | 🎯 For post-election audits |

**ECI APPROVAL:** Choose Option C (3-of-3: ECI + Opposition + Observer) for vote decryption access.

**Technical Detail:** Use Shamir Secret Sharing for HSM key storage (Option D), but approval (unlock decision) requires 3-of-3 human quorum.

---

### Decision 4: Remote Voting Scope — Where Can Migrant Voters Vote?

| Option | Scope | Pros | Cons | Recommendation |
|---|---|---|---|---|
| **A: Authorized Nodes Only (Recommended)** | Migrant voters can vote at pre-approved node types (post offices, banks, CSC centers, police stations) within India | - Controls fraud: known, supervised locations<br>- Manageable: ~50,000 authorized nodes across India<br>- Pre-registration vetting ensures deliberate migrant voters, not random abuse<br>- Operator training feasible | - Requires pre-registration (~2 weeks prior)<br>- Less spontaneous access than Option B | ✅ **RECOMMEND THIS** |
| **B: Any Kiosk Anywhere** | Migrant voter can walk into ANY polling booth nationally & vote | - Maximum convenience<br>- No pre-registration burden<br>- Opens voting to last-minute unexpected absences | - Fraud risk: uncontrolled verification loci<br>- Operator training burden (1M+ kiosks)<br>- Hard to audit which "migrant" vs. "regular" voter<br>- Potential for coordinated attacks at scale | ❌ Too risky |
| **C: State-Level Only** | Migrant can vote anywhere within their state (but not interstate) | - Compromise: more access than Option A, less chaos than B<br>- State governments can oversee | - Arbitrary constraint (what about student studying in different state?)<br>- Creates perverse incentive for workers to stay in registered state<br>- Defeats purpose of enabling mobile workforce | ❌ Not recommended |

**ECI APPROVAL:** Choose Option A (Authorized Nodes Only) with pre-registration window.

**Operational Detail:** Pilot will identify which node types (postal, banking, CSC) are most reliable for voter supervision and training.

---

### Decision 5: Fraud Tolerance vs. Disenfranchisement Trade-Off

| Option | Fraud Threshold | False Positive Rate | False Negative Rate (Fraud Leak) | Impact | Recommendation |
|---|---|---|---|---|---|
| **A: Aggressive Fraud Blocking (Strict)** | Block 5% of voters if flagged as suspicious | ~1% false positive (50K voters incorrectly blocked) | ~0.0001% fraud leak (1 fraudster per 1M votes) | More fraud prevented; more legitimate voter appeals | ⚠️ Risky politically (voters angry) |
| **B: Moderate (Recommended)** | Block <0.5% of voters if flagged | ~0.1% false positive (5K illegitimately blocked) | ~0.01% fraud leak (1 fraudster per 10K votes) | Balance between fraud prevention & voter trust | ✅ **RECOMMEND THIS** |
| **C: Permissive (Loose)** | Block <0.01% of voters | ~0.01% false positive (500 voters blocked) | ~0.1% fraud leak (1 fraudster per 1K votes) | Trust voters; minimal appeals; higher fraud tolerance | ⚠️ Fraud risk in close elections |

**Calibration Method:** Train model on Phase 1 pilot; measure actual false positive rate on 250K real voters; adjust thresholds for Phase 2.

**ECI APPROVAL:** Choose Option B (Moderate) — ~5K false positives nationally, each with appeal mechanism.

---

## TIER 2: OPERATIONAL DECISIONS (ECI + NIC/Implementation Team)

### Decision 6: Coercion Signal Response — Automatic Block or Alert Poll Worker?

| Option | Behavior | Voter Autonomy | Security | Complexity |
|---|---|---|---|---|
| **A: System Auto-Blocks (Protective)** | If duress detected (hesitant selections, coerced eye movement), kiosk refuses to cast vote; offers "assistance" button | ⚠️ Reduces autonomy (voter may not want help) | ✅ High (prevents coerced vote) | Simple logic |
| **B: System Alerts Poll Worker, Voter Decides (Recommended)** | If duress signals detected, discreet notification to poll worker (vibration / screen); worker can offer help; voter chooses to proceed or accept help | ✅ Respects autonomy (voter decides) | ✅ High (worker can intervene if voter wants) | Requires poll worker training |
| **C: Silent Logging (Privacy)** | System logs duress signals but takes no action; post-election, review flagged voters for follow-up (optional) | ✅ Maximum autonomy | ⚠️ Low (fraud happens in real-time) | Complex post-election audit |

**ECI APPROVAL:** Choose Option B (Alert Poll Worker) — balances autonomy with protection.

**Training Requirement:** Poll workers need 4-hour sensitivity training on recognizing & discreetly assisting coerced voters.

---

### Decision 7: Voter Receipt Format — Printable or Digital-Only?

| Option | Delivery | Pros | Cons | Accessibility | Recommendation |
|---|---|---|---|---|---|
| **A: Printable Receipt (Thermal Printer)**  | Voter receives <2cm x 5cm printed slip | - Elderly voters prefer physical<br>- Low-literacy voters can show friends<br>- Proof of participation | - Paper waste (X million receipts)<br>- Printer maintenance at 1M+ kiosks<br>- Thermal paper environmental impact | ✅ High (all voters) | ✅ **RECOMMEND THIS** |
| **B: Digital-Only (Mobile App)** | Receipt sent to voter's registered phone; accessible via voter verification portal | - Eco-friendly<br>- No hardware maintenance<br>- Accessible anywhere, anytime | - Excludes voters without smartphones (~250M in rural India)<br>- Assumes mobile connectivity post-voting | ❌ Low (urban-only) | ❌ Not recommended |
| **C: Dual (Print + Digital)** | Both options: voter can choose | - Maximum accessibility<br>- Respects voter preference | - Double the cost (printers + SMS)<br>- Operational complexity | ✅ Very High | Premium option |

**ECI APPROVAL:** Choose Option A (Printable) for Phase 1; Option C (Dual) for Phase 2+ if budget allows.

---

### Decision 8: Pre-Registration Window Duration & Enforcement

| Option | Timeline | When Migrant Can Register | Pros | Cons | Recommendation |
|---|---|---|---|---|---|
| **A: 2-Week Window (Strict)** | Migrations declared 14-7 days before election | Forces planning; allows time for verification | Excludes last-minute travelers (illness, emergency) | Simple enforcement | ✅ **RECOMMEND THIS** |
| **B: 1-Week Window** | Migrations declared 7-2 days before | More flexibility | Rushed verification; operator stress | Moderate complexity | Optional |
| **C: No Pre-Registration (Open)** | Voter can declare migration any time | Maximum flexibility | Fraud risk: no time to verify; voter could double-vote | Complexity to prevent exploits | ❌ Not recommended |

**ECI APPROVAL:** Choose Option A (2-Week Window).

**Operational Detail:** First week pre-reg window opens; second week is verification & security audit; voting occurs on final day.

---

## TIER 3: TECHNICAL DECISIONS (Implementation Team Only, No CEC Approval Needed)

### Decision 9: Liveness Detection Modality

**Status:** ✅ Technical decision (no ECI board approval needed; ECI can approve recommended choice)

| Option | Tech | Accuracy | Cost | Power | Deployment |
|---|---|---|---|---|---|
| **A: 3D Depth Camera (Recommended)** | Snapdragon/Intel TPU + ToF depth | >99.5% (silicone resistance) | Higher (~₹5K per kiosk) | Higher (GPU) | Industrial kiosks |
| **B: 2D Texture (Fallback)** | Standard RGB camera + MobileNet | ~98.5% (vulnerable to printed spoof) | Lower (~₹1K) | Lower (CPU) | Budget kiosks |

**Recommendation for ECI:** Use 3D depth as primary; 2D texture as fallback in budget-constrained regions.

---

### Decision 10: Hyperledger Consensus: PBFT vs. Raft

**Status:** ✅ Technical decision (Fabric default: PBFT; can switch to Raft if simpler ops desired)

| Option | Algorithm | Byzantine Fault Tolerance | Simpler |
|---|---|---|---|
| **A: PBFT (Default Fabric)** | Practical Byzantine Fault Tolerance | Resilient even if 1/3 of nodes corrupted | ⚠️ Complex |
| **B: Raft** | Leader-based consensus | Resilient if <1/2 nodes fail (no Byzantine protection) | ✅ Simple |

**Recommendation:** Use Fabric default PBFT for national scale; Raft for Pilot if operational simplicity critical.

---

### Decision 11: Key Management: Local HSM vs. Cloud HSM

**Status:** ✅ Technical; constrained by data residency (must be on-prem at NIC)

| Option | Deployment | Security | Cost |
|---|---|---|---|
| **A: On-Premises HSM (NIC Headquarters)** | Thales Luna in NIC data center | Maximum physical control | ~₹2 Cr |
| **B: Managed HSM (MeitY-hosted)** | HSM managed by MeitY on NIC cloud | Good balance | ~₹50 L |

**Recommendation:** Option B (Managed HSM on MeitY cloud) — government maintains control; cost-effective.

---

## APPROVAL SIGN-OFF TEMPLATE

**For ECI Board:**

```
DECISION MATRIX APPROVAL SIGN-OFF

Decision 1: EVMs as Canonical Record?
   [ ] Option A: EVM Canon (Digital System = Auth Layer)
   [ ] Option B: Digital System Replaces EVM
   [ ] Other: ________________
   CEC Sign-off: __________________ Date: _______

Decision 2: Aadhaar Mandatory / Optional / Preferred?
   [ ] Option A: Mandatory (NOT RECOMMENDED — Puttaswamy violation)
   [ ] Option B: Preferred with Form 60 Fallback (RECOMMENDED)
   [ ] Option C: Entirely Optional
   CEC Sign-off: __________________ Date: _______

Decision 3: HSM Key Escrow Quorum?
   [ ] Option A: ECI Alone
   [ ] Option B: ECI + Opposition (2-of-2)
   [ ] Option C: ECI + Opposition + Observer (3-of-3, RECOMMENDED)
   [ ] Option D: Shamir Secret Sharing for technical storage
   CEC Sign-off: __________________ Date: _______

Decision 4: Remote Voting Scope?
   [ ] Option A: Authorized Nodes Only (RECOMMENDED)
   [ ] Option B: Any Kiosk Nationally
   [ ] Option C: State-Level Only
   CEC Sign-off: __________________ Date: _______

Decision 5: Fraud Tolerance Threshold?
   [ ] Option A: Aggressive (Strict)
   [ ] Option B: Moderate, ~0.1% FP / 0.01% FN (RECOMMENDED)
   [ ] Option C: Permissive (Loose)
   CEC Sign-off: __________________ Date: _______

ARCHITECTURAL APPROVAL:
Election Commission CEC: _________________________ Date: _________
Chief Secretary / Principal Secretary (IT): ________________ Date: _________
Legal Advisor (Election Commission): ______________________ Date: _________
```

---

## NEXT MILESTONE: Pilot Constituency Selection

**Once Tier 1 decisions approved, ECI should identify Pilot Constituency with:**

- ✅ Diverse demographics (age, religion, literacy, income)
- ✅ Significant migrant population (students, workers, temp residents)
- ✅ Mixed urban/rural areas
- ✅ Non-metro (to test rural connectivity / 2G networks)
- ✅ Willing state government cooperation
- ✅ ~500K eligible voters (large enough to represent truth; small enough to manage)

**Example:** Indore constituency (MP), Nashik (MH), Bhubaneswar (OR), or similar.

---

*Use this matrix to streamline ECI Board discussions. Each decision row has a CEC signature block for approval.*
