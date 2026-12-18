# VotingRights — Quick Troubleshooting & Full Setup Guide

**Date:** 2026-04-21  
**Status:** Frontend running but login issue. Backend setup instructions provided.

---

## ⚠️ PROBLEM: Stuck on Login Screen

### Root Cause Analysis

The LoginScreen **requires manual user input** to proceed:

1. **EPIC Number** (12+ characters) — voter ID format: `LAM1234567890`
2. **Photo Upload** — click "Upload Photo" and select an image file
3. **Liveness Detection** — click "Start Liveness Check" and move your head naturally

The form will only activate the "Verify & proceed" button when **ALL three steps are complete**.

---

## ✅ STEP-BY-STEP: Test Frontend in Mock Mode (5 minutes)

### Prerequisites
- Frontend running: `http://localhost:3006` ✓ (already done)
- Modern browser (Chrome, Firefox, Edge, Safari)
- Webcam access enabled

### Step 1: Open Frontend
```
Open browser: http://localhost:3006/login
```

### Step 2: Enter EPIC Number
```
Field: "Your EPIC Number"
Example: LAM1234567890  (or any 12-char alphanumeric)
Action: Type and press Tab to validate
Status: Should show ✓ "Valid EPIC number" in green
```

### Step 3: Upload Photo
```
Button: "📷 Upload Photo"
Action: Click → Select any .jpg/.png from your computer
Status: Button should change to "✓ Photo Uploaded" (green)
```

### Step 4: Start Liveness Detection
```
Button: "📹 Start Liveness Check"
Action: Click → Browser requests camera → ALLOW IT
Camera view: Will show in video preview box
Movements: Move your head naturally (left/right/up/down) for 5 seconds
Status: Should show:
  - "✓ Natural movement detected" (green)
  - "✓ Eyes activity detected" (green)
  - Liveness score: 85-95%
```

### Step 5: Submit Form
```
Button: "✓ Verify & proceed"
Action: Click (should now be enabled)
Expected: Redirects to /ballot screen
Screen: Shows candidate list
```

---

## 🔴 TROUBLESHOOTING: Common Issues

### Issue 1: "Camera access denied"
**Cause:** Permission not granted  
**Fix:**
1. Check browser permissions (top-right icon 🔒)
2. Click "Allow" for camera access
3. Reload page (`http://localhost:3006`)
4. Try again

### Issue 2: "Complete all steps to proceed" (button greyed out)
**Cause:** One or more fields missing  
**Fix:** Verify ALL THREE:
- [ ] EPIC number visible as "✓ Valid EPIC number" (green text)
- [ ] Photo button shows "✓ Photo Uploaded" (green)
- [ ] Liveness button shows "✓ Liveness Verified (85%)" (green)

### Issue 3: "Liveness score too low" or not detecting movement
**Cause:** Insufficient head movement or poor lighting  
**Fix:**
1. Ensure good lighting (not backlit)
2. Move your head **clearly** (not just eyes)
3. Try again: click "Start Liveness Check" button re-appears
4. Move head left, right, up, down for full 5 seconds

### Issue 4: Stuck after clicking "Verify & proceed"
**Cause:** Mock API authentication in progress  
**Fix:**
1. Wait 2-3 seconds (simulating network latency)
2. Button should show "✓ Verified"
3. Redirects to ballot automatically
4. If stuck >5 seconds: open DevTools (F12 → Console) and report errors

### Issue 5: Browser console shows errors
**How to check:**
```
1. Press: F12 (or Ctrl+Shift+I on Windows)
2. Click: Console tab
3. Look for red 🔴 errors
4. Copy error message and share it
```

---

## 🚀 FULL SETUP: Backend + Database (30-45 minutes)

### Prerequisites
- **Node.js**: ✓ Already have (frontend running)
- **Go**: Need to install (`https://golang.org/dl/` → Windows amd64)
- **Docker Desktop**: Need to install (`https://www.docker.com/products/docker-desktop`)
- **Git**: Already have (repo available)

### Step 1: Install Docker Desktop (Windows)

```bash
# Download and install
https://www.docker.com/products/docker-desktop

# Verify installation
docker --version
docker run hello-world  # Should print "Hello from Docker!"
```

**If Docker installation fails on Windows:**
- Check: Settings → Apps → Windows features → Enable "Hyper-V"
- Restart computer
- Retry Docker installation

### Step 2: Install Go (Windows)

```bash
# Download
https://golang.org/dl/
# Get: go1.21.0.windows-amd64.msi (or newer)

# Install: Double-click MSI → Next → Finish

# Verify installation (open NEW terminal)
go version     # Should print: go version go1.21.0 windows/amd64
```

### Step 3: Start Infrastructure (PostgreSQL + Redis)

```bash
# Terminal 1: Navigate to project
cd C:\Users\anant\Documents\Projects\VotingRights
cd infra/docker

# Start services
docker compose up -d

# Wait for services to be healthy
docker compose ps

# Expected output:
# NAME        STATUS
# postgres    Up (healthy)
# redis       Up (healthy)
```

**If this fails:** Run these in separate terminals:
```bash
# Terminal: PostgreSQL
docker run -d --name voting-postgres \
  -e POSTGRES_USER=voting \
  -e POSTGRES_PASSWORD=voting_secure_password \
  -e POSTGRES_DB=voting_poc \
  -p 5432:5432 \
  postgres:15-alpine

# Terminal: Redis
docker run -d --name voting-redis \
  -p 6379:6379 \
  redis:7-alpine
```

### Step 4: Verify Database Connectivity

```bash
# Terminal: Check PostgreSQL
psql -h localhost -U voting -d voting_poc -c "SELECT version();"
# If asked for password: voting_secure_password

# Terminal: Check Redis
redis-cli -h localhost ping
# Expected: PONG
```

### Step 5: Run Backend Server

```bash
# Terminal 2: Navigate to backend
cd C:\Users\anant\Documents\Projects\VotingRights\backend

# Set environment variables (Windows PowerShell)
$env:DATABASE_URL = "postgres://voting:voting_secure_password@localhost:5432/voting_poc"
$env:REDIS_URL = "redis://localhost:6379"
$env:HTTP_PORT = "8080"
$env:MOCK_API_MODE = "false"

# Download dependencies
go mod download

# Run server
go run main.go

# Expected output:
# Configuration loaded: DB=postgres://..., Redis=redis://..., Port=8080
# PostgreSQL connected
# Redis connected
# Server listening on :8080
```

**If using CMD (not PowerShell):**
```cmd
set DATABASE_URL=postgres://voting:voting_secure_password@localhost:5432/voting_poc
set REDIS_URL=redis://localhost:6379
set HTTP_PORT=8080
set MOCK_API_MODE=false

go run main.go
```

### Step 6: Create Database Schema

```bash
# Backend will auto-run migrations on startup
# If migrations fail, manually run:

cd infra/database/migrations

# Check if you have psql installed, or use this Node script:
node migrate.js
```

### Step 7: Verify Backend is Running

```bash
# Terminal 3: Test API health
curl -i http://localhost:8080/health

# Expected response:
# HTTP/1.1 200 OK
# {"status":"ok","version":"1.0.0","timestamp":"2026-04-21T10:30:00Z"}
```

### Step 8: Update Frontend to Use Real Backend

```bash
# Frontend is running in mock mode
# To switch to real backend:

# Stop frontend: Ctrl+C in its terminal

# Open file: frontend/web/src/shared/constants.ts
# Change line 1:
# FROM: export const MOCK_API_MODE = true
# TO:   export const MOCK_API_MODE = false

# Save file and restart:
cd frontend/web
npm run dev

# Frontend will now call: http://localhost:8080 (real backend)
```

---

## 📋 Verification Checklist

### Frontend Only (Mock Mode)
```
[ ] http://localhost:3006 loads
[ ] Login screen appears
[ ] Can enter EPIC number
[ ] Can upload photo
[ ] Can start liveness detection
[ ] Navigation to ballot works
[ ] Can select candidate
[ ] Vote submission succeeds (shows receipt)
[ ] Can verify receipt
[ ] Offline mode works (DevTools → Network → Offline)
```

### Full Stack (Backend + Database)
```
[ ] Docker containers running: docker compose ps
[ ] PostgreSQL accessible: psql connection works
[ ] Redis accessible: redis-cli ping → PONG
[ ] Backend running: http://localhost:8080/health → 200 OK
[ ] Frontend configured: MOCK_API_MODE = false in constants.ts
[ ] Frontend calls backend: DevTools Network tab shows requests to localhost:8080
[ ] End-to-end flow works: Login → Ballot → Review → Receipt
[ ] Offline queue persisted: vote appears in localStorage after offline submission
[ ] Database stores votes: SELECT COUNT(*) FROM votes;
```

---

## 🧪 Quick Testing (After Full Setup)

### Test 1: Happy Path (Online)
```bash
# Terminal with backend running
# Browser: http://localhost:3006

1. Login screen → Fill form → Verify
2. Ballot → Select candidate → Next
3. Review → Click "Cast Vote"
4. Receipt → Shows receipt ID + QR code
5. Verify receipt → Enter receipt ID → "✓ Vote Counted"

Expected: All screens show, vote stored in database
```

### Test 2: Offline Sync
```bash
1. Browser: Open DevTools (F12)
2. Network tab → throttle to "Offline"
3. Go to ballot → Select vote → Submit
4. Vote appears in localStorage: `pendingVotes` array
5. Go online again
6. Auto-sync triggers, vote disappears from localStorage
7. Database shows the vote: SELECT * FROM votes;
```

### Test 3: Check Database
```bash
# Terminal: Connect to PostgreSQL
psql -h localhost -U voting -d voting_poc

# Check votes
SELECT COUNT(*) as total_votes FROM votes;

# Check nullifications (deduplication)
SELECT COUNT(*) as deduplication_checks FROM nullifications;

# Example query
SELECT vote_id, kiosk_id, timestamp_cast FROM votes LIMIT 5;
```

---

## 🛠️ Windows-Specific Issues & Fixes

### Issue: "Docker command not found"
```bash
# Fix 1: Restart computer (Hyper-V may need restart)
# Fix 2: Add Docker to PATH
#   Settings → Advanced system settings → Environment Variables
#   Add: C:\Program Files\Docker\Docker\resources\bin
# Fix 3: Use Docker Desktop app directly (GUI)
#   Start → Docker Desktop → wait for "Docker is running"
```

### Issue: "go command not found"
```bash
# Fix: Open NEW terminal after Go installation
#   Old terminal won't see updated PATH
# Verify: go version
```

### Issue: "Port 5432 already in use"
```bash
# Kill existing PostgreSQL
netstat -ano | findstr :5432
taskkill /PID <PID> /F

# Or use different port:
docker run -d -p 5433:5432 ... postgres
# Then update DATABASE_URL to :5433
```

### Issue: "Cannot connect to Docker daemon"
```bash
# Docker Desktop not running
# Fix: Start Docker Desktop app (takes 30-60 seconds)
# Then retry docker commands
```

---

## 📞 Support

### If still stuck:
1. **Share browser console errors** (F12 → Console → copy red messages)
2. **Share backend output** (go run main.go → copy full output)
3. **Share docker status** (docker compose ps output)
4. **Environment details:**
   - Windows version (Settings → System → About)
   - Go version (go version)
   - Docker version (docker --version)
   - Node version (node --version)

---

## 🎯 What's Next After Full Setup

Once backend + database are running:

1. **Run Tests**
   ```bash
   # Terminal: Backend tests
   cd backend
   go test ./services -v
   go test ./handlers -v
   ```

2. **Load Testing**
   ```bash
   # Simulate 100 concurrent voters
   # See: infra/load_test.js (requires k6 or JMeter)
   ```

3. **Security Hardening**
   - Implement TLS/HTTPS (SEC-001)
   - Add CORS configuration (SEC-002)
   - Add CSRF tokens (SEC-003)
   - See: PRODUCTION_GAPS.md for 23 items

---

**Frontend Status:** ✅ Running (requires manual input to complete login)  
**Backend Status:** ⏸️ Needs installation (Docker + Go + PostgreSQL)  
**Next Action:** Follow "FULL SETUP" section above to proceed
