**Local simulation only. Never use real voter information or ballots.** See [current operating limits](DEMO_SECURITY.md) before using older setup or security notes.

# VotingRights Project: Document Index & Navigation Guide

**Last Updated:** April 20, 2026  
**Project Status:** Architecture Phase Complete; Awaiting ECI Board Approval  

---

## 📋 DOCUMENTS CREATED

### 1. **SYSTEM_ARCHITECTURE.md** (Main Document - 10,000+ lines)
**Purpose:** Comprehensive technical specification  
**Audience:** ECI leadership, system architects, implementation teams  
**Key Sections:**
- System architecture diagram (voter journey, component interactions)
- Data flow & privacy model (cryptographic separation of identity + vote)
- Threat model (7 attack vectors + mitigations)
- Tech stack justification (Go, Python, React, PostgreSQL, Hyperledger Fabric)
- Phased implementation roadmap (3 phases: Pilot 6mo → Regional 12mo → National 6mo)
- Legal compliance checklist (9 Indian statutes mapped)
- Open questions & decisions required (7.4 unresolved questions)
- Risk register & KPIs

**When to Use:** Deep-dive technical reference; stakeholder alignment; detailed threat analysis

---

### 2. **EXECUTIVE_BRIEF.md** (5-10 minute read)
**Purpose:** High-level summary for decision-makers  
**Audience:** CEC, Board members, legal advisors, government officials  
**Key Sections:**
- The problem (too permissive vs. too restrictive paradox)
- Solution in 60 seconds (3-layer approach: biometric + remote + dedup)
- Privacy guarantee (cryptographic separation explained plainly)
- Key design decisions (table format)
- What's protected (threat × mitigation table)
- Success criteria by phase
- Approvals required from ECI (7 items)
- Compliance checkboxes (9 major statutes)
- Estimated costs (₹1500-2300 Cr for full rollout)
- How this differs from existing e-voting systems

**When to Use:** CEC board meetings, stakeholder briefings, media communication

---

### 3. **DECISION_MATRIX.md** (Tier 1 + 2 Approvals)
**Purpose:** Structured decision-making tool  
**Audience:** ECI Board (for sign-offs); Implementation team (for technical alignment)  
**Key Sections:**

**TIER 1: Architectural Decisions (CEC-Level)** — 5 decisions requiring CEC approval:
1. EVMs as canonical record OR digital replaces EVM?
2. Aadhaar mandatory/optional/preferred?
3. HSM key escrow: who holds decryption keys?
4. Remote voting scope: authorized nodes only or any kiosk?
5. Fraud tolerance threshold: aggressive/moderate/permissive?

**TIER 2: Operational Decisions** — 3 decisions (ECI + implementation team):
6. Coercion signal response: auto-block or alert poll worker?
7. Receipt format: printable or digital-only?
8. Pre-registration window: 2-week strict or relaxed?

**TIER 3: Technical Decisions** — Implementation team only (no CEC approval needed)
9. Liveness detection modality (3D depth vs. 2D texture)
10. Hyperledger consensus (PBFT vs. Raft)
11. Key management (on-premises vs. managed HSM)

**Approval Sign-Off Template:** Provided for CEC board to fill out with decisions + signatures

**When to Use:** Board meetings for decision documentation; implementation kickoff

---

### 4. **TECHNICAL_REFERENCE.md** (Developer Quick Guide)
**Purpose:** Implementation guidance for engineers  
**Audience:** Backend/frontend/DevOps engineers, crypto specialists  
**Key Sections:**
- Section 1: DO'S & DON'Ts (absolute no-nos + critical must-do's)
- Section 2: API contracts (auth service, nullification, vote submission, receipt verification)
- Section 3: Database schema (PostgreSQL + Redis key/value patterns)
- Section 4: Cryptography specs (AES-256-GCM, Blind signatures, ZKP, key rotation)
- Section 5: Deployment checklist (pre-election, election day, post-election)
- Section 6: Monitoring & alerting (dashboard metrics, alerts, analytics)
- Section 7: Security hardening (network, code injection, key management)
- Section 8: Common mistakes to avoid (8 specific implementation pitfalls)
- Section 9: Testing requirements (scenario tests + load testing)

**When to Use:** During development; code review; security audit

---

## 🗂️ HOW TO USE THESE DOCUMENTS

### For ECI Leadership Approval

**Step 1: Read Executive Brief (20 min)**
- Understand the 60-second solution
- See compliance checkboxes
- Grasp estimated costs

**Step 2: Review Decision Matrix (40 min)**
- Examine each Tier 1 decision
- Understand trade-offs
- Prepare for board meeting

**Step 3: Deep-Dive System Architecture (2+ hours, optional)**
- Threat model review (if security-focused)
- Privacy model details (if legal-focused)
- Tech stack justification (if CTO-level review)

**Step 4: CEC Board Approval**
- Use Decision Matrix's sign-off template
- Capture board decisions on all 5 Tier 1 items
- Proceed to Phase 1 if approved

---

### For Implementation Teams

**Step 1: Read Technical Reference (1 hour)**
- Absorb the DO'S & DON'Ts
- Review API contracts
- Note common mistakes

**Step 2: Deep Dive System Architecture (4+ hours)**
- Understand full voter journey
- Study threat model (design security in from start)
- Review tech stack rationale (understand why choices made)

**Step 3: Code Implementation**
- Architecture → Design documents → Implementation
- Refer back to Technical Reference during code review
- Cross-check against Security Hardening section

**Step 4: Testing**
- Use Test Requirements section (MUST-PASS tests)
- Perform load testing to capacity
- Run security audit

---

### For Legal/Compliance Review

**Step 1: Read Executive Brief (Section on Compliance)**
- See mapped Indian statutes

**Step 2: Section 6 of System Architecture**
- Legal Compliance Checklist (detailed mapping)
- DPIA (Data Protection Impact Assessment)

**Step 3: Contact Team If Questions**
- Revisit Tier 1 decisions for policy alignment
- Flag any statute conflicts found

---

### For Security Auditors (CERT-In)

**Step 1: Read Threat Model (Section 3 of System Architecture)**
- 7 attack vectors enumerated
- Mitigations described
- Out-of-scope threats listed

**Step 2: Read Technical Reference Section 7**
- Network security hardening
- Code injection prevention
- Key management procedures

**Step 3: Conduct Penetration Testing**
- Use test requirements as baseline
- Attempt each threat vector
- Report findings per security audit RFP

---

## 🔑 KEY TAKEAWAYS

| Topic | Key Point |
|---|---|
| **Privacy** | Vote content & voter identity are **cryptographically separated & unrecoverable**. Even system admins can't link voter to vote. |
| **Security** | Biometric liveness + real-time dedup + HSM key escrow + anomaly detection. Defense-in-depth against fraud & impersonation. |
| **Accessibility** | Migrant voters can vote from ANY authorized node nationally. Multilingual, voice-guided, motor-accessible. Resolves "too restrictive" problem. |
| **Trust** | EVMs remain canonical. Digital system acts as authentication + fraud detection layer. All votes correlated; observers have ledger access. |
| **Scalability** | 3-phase rollout: 1 constituency (Pilot) → 100 constituencies (Regional) → 543 constituencies (National). Proven in pilot before national. |
| **Legality** | Complies with Puttaswamy ruling (Aadhaar optional), RoPA 1951, IT Act 2000, DPIA requirements, secret ballot principle. |
| **Cost** | ₹1500-2300 Cr for full national rollout over 5 years (~$180-280M USD). Pilot < ₹100 Cr; Regional Phase ₹300-500 Cr. |

---

## 📊 DOCUMENT CROSS-REFERENCE

```
Need to understand...          → Read where...
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Privacy model?                 → SYSTEM_ARCHITECTURE Section 2 + EXECUTIVE_BRIEF
Threat model?                  → SYSTEM_ARCHITECTURE Section 3
Tech stack rationale?          → SYSTEM_ARCHITECTURE Section 4
Implementation phases?         → SYSTEM_ARCHITECTURE Section 5 (or EXECUTIVE_BRIEF)
Legal requirements?            → SYSTEM_ARCHITECTURE Section 6 (or EXECUTIVE_BRIEF)
Decisions requiring approval?  → DECISION_MATRIX (all Tier 1)
API contracts?                 → TECHNICAL_REFERENCE Section 2
Database design?               → TECHNICAL_REFERENCE Section 3
Cryptography details?          → TECHNICAL_REFERENCE Section 4
Security hardening?            → TECHNICAL_REFERENCE Section 7
Implementation mistakes to avoid? → TECHNICAL_REFERENCE Section 8
Testing checklist?             → TECHNICAL_REFERENCE Section 9
Voter journey walkthrough?     → SYSTEM_ARCHITECTURE Section 1.2
Cost estimates?                → EXECUTIVE_BRIEF (or SYSTEM_ARCHITECTURE Section 4.9)
```

---

## 📅 IMMEDIATE TIMELINE

| Milestone | Owner | Timeline |
|---|---|---|
| **ECI Board Presentation** | Project Lead | Week 1 (Present Executive Brief + Decision Matrix) |
| **Board Approves TIER 1 Decisions** | CEC | Week 2 |
| **Team Hiring** | HR + CTO | Week 2-3 (50-70 engineers: backend, ML, frontend, crypto, DevOps) |
| **NIC Infrastructure Provisioning** | IT/NIC | Week 3-4 (VMs, storage, Hyperledger setup) |
| **UIDAI API Integration** | Dev Team | Week 4-6 (sandbox testing) |
| **Code Sprint 1: Auth + Vote Crypto** | Backend Team | Week 3-8 |
| **Code Sprint 2: Kiosk UI + Biometric** | Frontend + ML | Week 6-10 |
| **Code Sprint 3: Audit Ledger + Nullification** | Crypto Team | Week 8-12 |
| **Integration Testing** | QA | Week 12-16 |
| **Security Audit (CERT-In)** | External | Week 16-20 |
| **Pilot Election (1 Constituency)** | Operations | Month 6 |
| **Post-Pilot Audit & Assessment** | ECI + Team | Week 24-26 |

---

## 🚀 NEXT STEPS

1. **Print & Distribute** these documents to ECI Board members
2. **Schedule CEC Board Presentation** (use EXECUTIVE_BRIEF as deck outline)
3. **Facilitate Board Discussions** (use DECISION_MATRIX for structured decisions)
4. **Capture Board Approvals** (use Decision Matrix sign-off template)
5. **Initiate Hiring** (once approvals received)
6. **Begin Phase 1 Implementation** (Week 0: set up infrastructure, Week 1-2: team onboarding)

---

## 📞 DOCUMENT AUTHORS & CONTACT

**System Architect:** [AI Design Team]  
**Legal Reviewer:** [TBD — ECI Legal]  
**Security Lead:** [TBD — CERT-In Liaison]  

**For Questions or Clarifications:**
- Technical depth: Contact System Architect
- Legal/Compliance: Contact ECI Legal
- Security details: Contact CERT-In Liaison

---

## 📄 VERSION HISTORY

| Version | Date | Changes |
|---|---|---|
| v1.0 | 2026-04-20 | Initial submision: 4-document suite (Architecture, Brief, Matrix, Reference) |

---

**Status:** 🟡 **DRAFT - AWAITING ECI BOARD REVIEW**  
**Next Milestone:** CEC Approval for Phase 1 Kickoff  
**Estimated Impact:** 900 million Indian voters; 2026-2027 election cycle

---

*Classification: Internal → Stakeholder Review*  
*Do not circulate outside government without explicit authorization*
