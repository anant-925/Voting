# Production Gaps and Remaining Work

**Status:** Sprint D-E Complete — POC Implementation Ready  
**Date:** 2026-04-21

---

## Overview

This document lists all remaining work, known limitations, and production readiness gaps discovered during Sprints A-E implementation. Items are categorized by risk level and implementation effort.

---

## 🔴 CRITICAL — Security & Compliance

### SEC-001: TLS/HTTPS Configuration
**Priority:** CRITICAL  
**Impact:** All over-the-wire traffic currently UNENCRYPTED  
**Effort:** 2-4 hours

- [ ] Generate self-signed certificates for development (`infra/tls/`)
- [ ] Configure server in `backend/main.go` to listen on `:8443` (HTTPS)
- [ ] Disable HTTP fallback; redirect `:8080` → `:8443`
- [ ] Update frontend `API_ENDPOINT` to use `https://` with proper certificate pinning
- [ ] Validate with `curl -v https://localhost:8443/health`

**Production:** Use Let's Encrypt via cert-manager in Kubernetes

---

### SEC-002: CORS (Cross-Origin Resource Sharing)
**Priority:** CRITICAL  
**Impact:** Frontend cannot communicate cross-origin; **403 Forbidden errors**  
**Effort:** 1-2 hours

- [ ] Import `"github.com/rs/cors"` package
- [ ] Wrap HTTP handlers with CORS middleware in `backend/main.go`
- [ ] Configure allowed origins, methods, headers:
  ```go
  c := cors.New(cors.Options{
    AllowedOrigins: []string{"https://voting-kiosk.local"},
    AllowedMethods:   []string{"GET", "POST", "OPTIONS"},
    AllowedHeaders:   []string{"Content-Type", "X-CSRF-Token"},
  })
  ```
- [ ] Test frontend requests from different origin

**File:** `backend/main.go` (register CORS middleware before routes)

---

### SEC-003: CSRF Token Validation
**Priority:** CRITICAL  
**Impact:** Vulnerability to Cross-Site Request Forgery  
**Effort:** 3-4 hours

- [ ] Implement CSRF token generation in `backend/services/auth.go`
- [ ] Return CSRF token in `AuthResponse` struct
- [ ] Validate CSRF token on all state-changing endpoints (POST /api/v1/votes/submit)
- [ ] Store token in session (backend) and session store (frontend)
- [ ] Add `X-CSRF-Token` header validation middleware

**Files:**
- `backend/services/auth.go` — token generation
- `backend/handlers/vote_handler.go` — middleware enforcement
- `frontend/web/src/services/api.ts` — already wired (line 34)

---

### SEC-004: Rate Limiting & DDoS Protection
**Priority:** HIGH  
**Impact:** Vote submission endpoint could be flooded  
**Effort:** 2-3 hours

- [ ] Add rate limiter middleware (e.g., `github.com/ulule/limiter`)
- [ ] Configure per-IP limits:
  - `/api/v1/auth/verify` → 5 req/min per IP
  - `/api/v1/votes/submit` → 1 req/min per IP (ballot has 1 vote max)
  - `/api/v1/public/verify-receipt` → 10 req/min per IP
- [ ] Return `429 Too Many Requests` on limit exceeded
- [ ] Log rate limit violations for security monitoring

**File:** `backend/handlers/middleware.go` (new)

---

### SEC-005: Input Validation & Sanitization
**Priority:** HIGH  
**Impact:** SQL injection, buffer overflow if inputs not validated  
**Effort:** 2-3 hours

- [ ] Add length checks on all string inputs:
  - `AadhaarVID`: max 20 chars
  - `PhotoHash`: exactly 64 chars (SHA256)
  - `BiometricHash`: exactly 64 chars
  - `BlindedIdentityToken`: max 256 bytes
- [ ] Validate base64 encoding on `vote_encrypted` and `vote_nonce`
- [ ] Add numeric range checks on `LivenessScore` (0.0–1.0)
- [ ] Sanitize timestamps to prevent injection

**Files:**
- `backend/handlers/vote_handler.go` — add validation before service call
- `backend/services/auth.go` — validate auth request fields

---

### SEC-006: PII Logging Prevention
**Priority:** HIGH  
**Impact:** Aadhaar numbers, voter data could leak to logs  
**Effort:** 1-2 hours

- [ ] Search for `// TODO(security)PII logging` comments in codebase
- [ ] Remove or redact logging of:
  - `AadhaarVID` (log as `vid_***` instead)
  - `PhotoHash` / `BiometricHash` (log only first 8 chars)
  - `BlindedIdentityToken` (never log; only log hash)
- [ ] Validate logs contain no voter identity
- [ ] Set log level to `INFO` (not `DEBUG`) in production

**Files:** grep for `fmt.Printf` and `log.Printf` in `backend/`

---

### SEC-007: HSM Integration (Mock → Real)
**Priority:** HIGH  
**Impact:** Blind signatures currently use test keypair, not production HSM  
**Effort:** 4-6 hours

- [ ] Implement HSM client:
  - `backend/crypto/hsm_client.go` — interface to HSM (Thales HSM, CloudHSM, etc.)
  - Load production key from HSM instead of hardcoded keypair
- [ ] Test blind signature verification with real HSM key
- [ ] Add HSM health check to `HandleHealthCheck`
- [ ] Implement key rotation procedure

**Reference:** SYSTEM_ARCHITECTURE.md §1.2 (HSM requirements)

---

## 🟠 HIGH PRIORITY — Backend Infrastructure

### INFRA-001: Database Connection Pooling (Production Config)
**Priority:** HIGH  
**Impact:** Resource exhaustion under load  
**Effort:** 1-2 hours

- [ ] Review `backend/persistence/connection_pool.go` defaults:
  - `MaxConnections`: 50 (should be 100+ for production cluster)
  - `MinConnections`: 10 (warm pool)
  - `HealthCheckInterval`: 30s
- [ ] Add environment variable overrides (`.env` or config file)
- [ ] Load config from `backend/config/database.go`
- [ ] Test pool exhaustion scenario (simulate 100 concurrent requests)

**Files:**
- `backend/persistence/connection_pool.go` — review limits
- `backend/config/database.go` — add production values

---

### INFRA-002: Redis Cluster (Distributed Caching)
**Priority:** HIGH  
**Impact:** Single Redis instance is SPOF (single point of failure)  
**Effort:** 3-4 hours

- [ ] Upgrade from single Redis to Redis Sentinel or Redis Cluster:
  - 3-node Redis Sentinel for failover
  - OR Redis Cluster (6 nodes: 3 primary, 3 replica)
- [ ] Update connection logic in `backend/persistence/query_cache.go`:
  ```go
  // Current: redis.NewClient(&redis.Options{Addr: "localhost:6379"})
  // Production: redis.NewFailoverClient(&redis.FailoverOptions{..., Addrs: []string{"sentinel1", "sentinel2", "sentinel3"}})
  ```
- [ ] Configure connection pooling with Sentinel
- [ ] Test failover: stop Redis instance → verify automatic reconnection

**Files:**
- `backend/persistence/query_cache.go` — update redis client init
- `infra/docker-compose.yml` — add Sentinel config (OR use Kubernetes StatefulSet)

---

### INFRA-003: Backup & Disaster Recovery
**Priority:** HIGH  
**Impact:** Data loss if PostgreSQL fails  
**Effort:** 2-3 hours

- [ ] Implement automated PostgreSQL backups:
  - Daily full backup + hourly transaction log backups
  - Store backups in S3 or similar object storage
- [ ] Test restore procedure: restore from backup → verify data integrity
- [ ] Document RTO/RPO targets:
  - RTO (Recovery Time Objective): < 1 hour
  - RPO (Recovery Point Objective): < 30 minutes
- [ ] Set up backup monitoring alerts

**Files:**
- `infra/backup/backup_script.sh` (new) — daily backup job
- `infra/docker-compose.yml` — add backup sidecar

---

### INFRA-004: Monitoring & Observability
**Priority:** HIGH  
**Impact:** Blind to production issues (errors, latency, failures)  
**Effort:** 4-6 hours

- [ ] Add structured logging (switch from `fmt.Printf` to `logrus` or `zap`):
  ```go
  import "github.com/sirupsen/logrus"
  logrus.WithFields(logrus.Fields{"vote_id": voteID, "timestamp": ts}).Info("vote recorded")
  ```
- [ ] Add metrics export (Prometheus):
  - Vote submission latency (p50, p95, p99)
  - Nullification cache hit rate
  - Database connection pool utilization
  - Request error rates by endpoint
- [ ] Add request tracing (OpenTelemetry or Jaeger):
  - Propagate trace ID through request → database → response
- [ ] Set up dashboards (Grafana)
- [ ] Configure alerts for:
  - API latency > 500ms
  - Error rate > 1%
  - Database connection pool > 80%

**Files:**
- `backend/middleware/logging.go` (new) — structured logging middleware
- `backend/middleware/metrics.go` (new) — Prometheus metrics
- `backend/middleware/tracing.go` (new) — trace propagation

---

### INFRA-005: Configuration Management
**Priority:** MEDIUM  
**Impact:** Hardcoded values make deployment painful  
**Effort:** 1-2 hours

- [ ] Migrate from hardcoded constants to environment variables:
  - `API_ENDPOINT` → env `VOTING_API_ENDPOINT`
  - `DATABASE_URL` → env `VOTING_DATABASE_URL`
  - `REDIS_URL` → env `VOTING_REDIS_URL`
  - `MOCK_API_MODE` → env `VOTING_MOCK_API_MODE` (default: false)
- [ ] Use `.env` file for local development (git-ignored)
- [ ] Validate required env vars on startup; exit if missing

**Files:**
- `backend/config/config.go` (new) — centralized config loading
- `frontend/web/src/shared/constants.ts` — read from window config

---

## 🟠 HIGH PRIORITY — Frontend Completeness

### FE-001: Multilingual Support (80 Languages)
**Priority:** HIGH  
**Impact:** Kiosk locked to English only  
**Effort:** 4-6 hours (plus 20-40 hours for translation)

- [ ] Add i18n framework (`react-i18next`)
- [ ] Extract all UI strings to translation files:
  - `frontend/web/locales/en.json`
  - `frontend/web/locales/hi.json`
  - `frontend/web/locales/ta.json`
  - ...80 total languages
- [ ] Add language selector to `LoginScreen`
- [ ] Persist language preference to localStorage
- [ ] Test RTL layouts for Arabic, Urdu (WCAG 2.1 §1.3.2)

**Files:**
- `frontend/web/src/i18n/i18n.ts` (new) — i18n config
- `frontend/web/locales/` (new) — translation files (managed externally)

---

### FE-002: Offline Sync Robustness
**Priority:** HIGH  
**Impact:** Votes queued offline might never sync  
**Effort:** 2-3 hours

- [ ] Enhance `offlineQueueStore.syncQueue()` (already completed in D2):
  - ✅ Retry logic with exponential backoff ✓
  - [ ] Persistence: save queue to localStorage on every change
  - [ ] Load queue from localStorage on app startup
  - [ ] Notify user of pending votes on reconnection
- [ ] Add queue persistence:
  ```typescript
  // In offlineQueueStore
  useEffect(() => {
    localStorage.setItem('pendingVotes', JSON.stringify(pendingVotes))
  }, [pendingVotes])
  ```
- [ ] Test scenario: Submit vote → close app → restart → verify sync

**Files:**
- `frontend/web/src/stores/offlineQueueStore.ts` — add localStorage persistence
- `frontend/web/src/screens/LoginScreen.tsx` — on mount, check localStorage queue

---

### FE-003: Error Recovery UI
**Priority:** MEDIUM  
**Impact:** Users stuck if network fails mid-submission  
**Effort:** 2 hours

- [ ] Add retry buttons to error screens:
  - Vote submission failed → "Retry" button
  - Receipt verification failed → "Try Again" button
- [ ] Auto-retry failed operations with exponential backoff
- [ ] Display error codes to support team (e.g., "ERR_NETWORK_TIMEOUT")

**Files:**
- `frontend/web/src/components/ErrorBoundary.tsx` — add retry logic

---

### FE-004: Accessibility Audit (WCAG 2.1 Level AA)
**Priority:** MEDIUM  
**Impact:** Non-compliance with accessibility standards  
**Effort:** 3-4 hours

- [ ] Run axe DevTools accessibility audit on all screens
- [ ] Fix remaining issues:
  - Missing alt text on images
  - Insufficient color contrast (ratio < 4.5:1 for text)
  - Missing ARIA labels on form inputs
  - Tab order issues
- [ ] Test with screen reader (NVDA on Windows)
- [ ] Test keyboard-only navigation (all buttons reachable via Tab)

**Files:** All `.tsx` screens in `frontend/web/src/screens/`

---

## 🟡 MEDIUM PRIORITY — Testing & Documentation

### TEST-001: Backend Integration Tests
**Priority:** MEDIUM  
**Impact:** No real database testing; gaps between unit and production  
**Effort:** 3-4 hours

- [ ] Set up test PostgreSQL container (docker-compose)
- [ ] Write integration tests (use real DB, not mocks):
  - `TestVoteSubmissionWithRealDatabase` — end-to-end vote path
  - `TestNullificationLedgerAtomicity` — transaction rollback scenario
  - `TestReceiptVerificationWithMissingDates` — boundary conditions
- [ ] Run with `go test ./... -tags=integration`
- [ ] Measure coverage with `go test -cover ./...`

**Files:**
- `backend/integration_test.go` (new) — integration tests
- `docker-compose.test.yml` (new) — test database config

---

### TEST-002: Frontend E2E Tests
**Priority:** MEDIUM  
**Impact:** Manual UI testing only; regression risk  
**Effort:** 4-6 hours

- [ ] Add Playwright or Cypress for E2E testing
- [ ] Write tests for critical flows:
  - User login → authentication → ballot → review → receipt
  - Invalid voter rejection flow
  - Network failure → offline queue → sync on reconnect
- [ ] Run tests in CI/CD pipeline

**Files:**
- `frontend/web/e2e/` (new) — E2E test suite

---

### TEST-003: Load Testing
**Priority:** MEDIUM  
**Impact:** No validation that system can handle peak load  
**Effort:** 2-3 hours

- [ ] Use k6 or Apache JMeter to simulate concurrent voters:
  - Ramp up to 100 concurrent users over 5 minutes
  - Maintain load for 10 minutes
  - Measure response times, error rates
- [ ] Identify bottlenecks (CPU, memory, database)
- [ ] Document performance baseline

**Files:**
- `infra/load_test.js` (new) — k6 load test script

---

### TEST-004: Security Testing
**Priority:** MEDIUM  
**Impact:** Unidentified vulnerabilities  
**Effort:** 4-6 hours

- [ ] Run OWASP ZAP or Burp Suite on API
- [ ] Test for common vulnerabilities:
  - SQL injection (parameterized queries already used ✓)
  - XSS attacks (React escaping ✓, but validate)
  - CSRF (SEC-003 TODO)
  - Broken authentication (test invalid tokens)
- [ ] Penetration testing (external security firm) — RFP phase

**Files:** None (external tools)

---

## 🟡 MEDIUM PRIORITY — Operational Readiness

### OPS-001: Deployment Pipeline (CI/CD)
**Priority:** MEDIUM  
**Impact:** Manual deployment; human error risk  
**Effort:** 4-6 hours

- [ ] Set up GitHub Actions or GitLab CI:
  - Build backend: `go build`, `go test -cover`
  - Build frontend: `npm run build`, `npm test`
  - Lint: `golangci-lint`, `eslint`
  - Security scan: `gosec`, `npm audit`
- [ ] Automated deployment to staging on PR merge
- [ ] Manual promotion to production via GitHub release

**Files:**
- `.github/workflows/build.yml` (new) — build workflow
- `.github/workflows/deploy.yml` (new) — deployment workflow

---

### OPS-002: Runbooks & Incident Response
**Priority:** MEDIUM  
**Impact:** On-call team doesn't know how to respond to issues  
**Effort:** 2-3 hours

- [ ] Create runbooks for common incidents:
  - High API latency (>500ms) — check database connection pool, Redis
  - Vote submission failures — check database connectivity, retry queue
  - HSM unavailable — fallback (if possible) or graceful degradation
- [ ] Document escalation path (who to notify)
- [ ] Set up incident tracking (e.g., PagerDuty)

**Files:**
- `docs/RUNBOOKS.md` (new) — incident response guides

---

### OPS-003: Database Migration Safety
**Priority:** MEDIUM  
**Impact:** Production migration could break voting system  
**Effort:** 2-3 hours

- [ ] All migrations must be reversible (include `.rollback.sql` files)
- [ ] Test migration on staging DB before production
- [ ] Implement zero-downtime migration pattern (if possible)
- [ ] Document migration rollback procedure

**Files:**
- `infra/database/migrations/` — ensure all have rollback files
- `docs/DATABASE_MIGRATION_GUIDE.md` (new)

---

## 🟢 LOW PRIORITY — Nice-to-Have Enhancements

### ENH-001: Voter Analytics Dashboard
**Priority:** LOW  
**Impact:** Lack of real-time election metrics  
**Effort:** 3-4 hours

- [ ] Build admin dashboard:
  - Total votes cast (real-time counter)
  - Votes by candidate (live chart)
  - Voting location heatmap
  - System health status
- [ ] Use WebSocket for real-time updates
- [ ] Restrict to admin users only

**Files:**
- `frontend/web/src/screens/AdminDashboard.tsx` (new)
- `backend/handlers/analytics_handler.go` (new)

---

### ENH-002: Thermal Printer Integration
**Priority:** LOW  
**Impact:** Receipt printing uses mock; real printer not tested  
**Effort:** 2-3 hours

- [ ] Test with real thermal printer hardware
- [ ] Add printer status check to health endpoint
- [ ] Handle printer offline gracefully (queue receipts, alert user)

**Files:**
- `frontend/web/src/services/printer.ts` — add real printer support

---

### ENH-003: Multi-Language Audio Guidance
**Priority:** LOW  
**Impact:** Voice guidance is English-only  
**Effort:** 2-3 hours + translation

- [ ] Implement TTS (Text-to-Speech) in user's selected language
- [ ] Use Web Speech API or cloud TTS service (Google Cloud Speech-to-Text)
- [ ] Test with multiple languages and accents

**Files:**
- `frontend/web/src/services/audio.ts` — add multilingual TTS

---

### ENH-004: Blockchain Audit Trail (Optional)
**Priority:** LOW  
**Impact:** Nice-to-have for transparency; adds complexity  
**Effort:** 6-8 hours

- [ ] Optional integration with Hyperledger Fabric or similar
- [ ] Commit vote hashes to immutable ledger (post-election)
- [ ] Public audit trail verification endpoint

**Files:**
- `backend/services/blockchain_audit.go` (new)

---

## Summary Table

| Category | ID | Title | Priority | Effort |
|---|---|---|---|---|
| **Security** | SEC-001 | TLS/HTTPS | 🔴 CRITICAL | 2-4h |
| | SEC-002 | CORS | 🔴 CRITICAL | 1-2h |
| | SEC-003 | CSRF Protection | 🔴 CRITICAL | 3-4h |
| | SEC-004 | Rate Limiting | 🟠 HIGH | 2-3h |
| | SEC-005 | Input Validation | 🟠 HIGH | 2-3h |
| | SEC-006 | PII Logging Prevention | 🟠 HIGH | 1-2h |
| | SEC-007 | HSM Integration | 🟠 HIGH | 4-6h |
| **Infrastructure** | INFRA-001 | Connection Pooling Config | 🟠 HIGH | 1-2h |
| | INFRA-002 | Redis Cluster | 🟠 HIGH | 3-4h |
| | INFRA-003 | Backup & DR | 🟠 HIGH | 2-3h |
| | INFRA-004 | Monitoring | 🟠 HIGH | 4-6h |
| | INFRA-005 | Configuration Mgmt | 🟠 HIGH | 1-2h |
| **Frontend** | FE-001 | Multilingual Support | 🟠 HIGH | 4-6h |
| | FE-002 | Offline Sync | 🟠 HIGH | 2-3h |
| | FE-003 | Error Recovery | 🟡 MEDIUM | 2h |
| | FE-004 | Accessibility Audit | 🟡 MEDIUM | 3-4h |
| **Testing** | TEST-001 | Integration Tests | 🟡 MEDIUM | 3-4h |
| | TEST-002 | E2E Tests | 🟡 MEDIUM | 4-6h |
| | TEST-003 | Load Testing | 🟡 MEDIUM | 2-3h |
| | TEST-004 | Security Testing | 🟡 MEDIUM | 4-6h |
| **Operations** | OPS-001 | CI/CD Pipeline | 🟡 MEDIUM | 4-6h |
| | OPS-002 | Runbooks | 🟡 MEDIUM | 2-3h |
| | OPS-003 | DB Migration Safety | 🟡 MEDIUM | 2-3h |
| **Enhancements** | ENH-001 | Analytics Dashboard | 🟢 LOW | 3-4h |
| | ENH-002 | Thermal Printer | 🟢 LOW | 2-3h |
| | ENH-003 | Multilingual Audio | 🟢 LOW | 2-3h |
| | ENH-004 | Blockchain Audit | 🟢 LOW | 6-8h |

---

## Next Steps

### Immediate (Before Public Release)
1. ✅ Complete Sprint D-E (this document)
2. Implement SEC-001 through SEC-007 (security critical items)
3. Implement INFRA-001 through INFRA-005 (infrastructure)
4. Run TEST-004 (security testing)
5. UAT (User Acceptance Testing) with election officials

### Before Pilot Election
6. Implement FE-001 through FE-004 (frontend completeness)
7. Run TEST-001, TEST-002, TEST-003 (coverage & performance)
8. Implement OPS-001, OPS-002, OPS-003 (operational readiness)

### Post-Pilot (Lessons Learned)
9. Implement ENH-001 through ENH-004 (enhancements)
10. Scale to full deployment

---

**Document Owner:** VotingRights Implementation Team  
**Date Created:** 2026-04-21  
**Last Updated:** 2026-04-21  
**Next Review:** After pilot election
