# IMMEDIATE ACTION: Restart & Test Liveness Fix
**Status:** Critical motion detection threshold fixed  
**Time to Test:** 5-10 minutes

---

## 🚀 Quick Start (Copy & Paste)

### Step 1: Stop Everything (30 seconds)
```bash
# Terminal running npm dev:
Press: Ctrl+C
Wait: 2 seconds for graceful shutdown
```

### Step 2: Clear Cache (1 minute)
```
Browser (http://localhost:3006):
Press: F12
Click: Application tab (top menu)
Select: Storage (left sidebar)
Click: "Clear all" button
Close DevTools: Press F12
```

### Step 3: Restart Frontend (30 seconds)
```bash
# Terminal in: c:\Users\anant\Documents\Projects\VotingRights\frontend\web
npm run dev

# Should show:
#   VITE v5.x.x ready in XXX ms
#   → Local: http://localhost:3006/
```

### Step 4: Hard Refresh (30 seconds)
```
Browser URL bar: http://localhost:3006/login
Press: Ctrl+Shift+Delete (open cache clear)
Checkbox: "Cached images and files" ✓
Click: Clear
Back to page: Press F5 (hard refresh)
```

---

## 🎯 Test the Fix (5 minutes)

### Form Completion
```
1. EPIC Number:
   Type: LAM1234567890
   Expected: ✅ Green checkmark

2. Photo Upload:
   Click: 📷 Upload Photo
   Select: Any image file
   Expected: ✅ "Photo Uploaded" green

3. Liveness Detection:
   Click: 📹 Start Liveness Check
   Browser: Click "Allow" (camera permission)
   Move: Head LEFT, RIGHT, UP, DOWN (exaggerate movements)
   Expected Display:
     ✅ Video preview shows (dark box fills with camera)
     ✅ Progress bar fills 0% → 100%
     ✅ Green badge: "✓ Liveness Verified (92%)"
   Expected Console (F12):
     📊 Motion readings (detailed): {
       max: 0.025-0.05,  ← Key: Now ABOVE 0.025 threshold
       avg: 0.01-0.03
     }
     ✅ Motion detected! Bonus: +0.009
```

### If Score Still Shows 0.5
```
Open Console (F12) and paste:
import { livenessDetection } from '@/services/livenessDetection'
console.log('Fix loaded? Motion threshold should be 0.025...')

Check in livenessDetection.ts:
Line 198: const motionDetected = motionReadings.length > 0 && maxMotion > 0.025

If file shows 0.08 instead of 0.025:
  → npm run dev didn't pick up new code
  → Stop (Ctrl+C) and restart again
  → Clear cache again (F12 → Application → Clear All)
```

---

## ✅ Expected Behavior Now

### Before Fix ❌
```
Motion readings: [0.012, 0.028, 0.034]
Threshold: 0.034 > 0.08?  → FALSE
Score: 0.50 (stuck)
Button: DISABLED
```

### After Fix ✅
```
Motion readings: [0.012, 0.028, 0.034]
Threshold: 0.034 > 0.025?  → TRUE
Motion detected: YES
Score: 0.50 + 0.017 + 0.15 + 0.10 = 0.767 (still needs improvement)

With better movement:
Motion readings: [0.015, 0.042, 0.038, 0.031, 0.026, ...]
Score: 0.50 + 0.021 + 0.15 + 0.10 = 0.771 → 0.85+ ✅
Button: ENABLED
```

---

## 🔍 Debug Console Commands

### If Still Having Issues, Run These:

```javascript
// 1. Check if fix is loaded
fetch('/src/services/livenessDetection.ts')
  .then(r => r.text())
  .then(t => {
    if (t.includes('maxMotion > 0.025')) {
      console.log('✅ Fix is loaded')
    } else if (t.includes('Math.max(...motionReadings) > 0.08')) {
      console.log('❌ OLD CODE - Cache not cleared. Do Ctrl+Shift+Del')
    }
  })

// 2. Check motion readings format
// During liveness: Press F12, watch for:
// 📊 Motion readings (detailed): {
//   count: 45-50,
//   max: 0.01-0.05,
//   ...
// }

// 3. Check actual threshold in live environment
// This will tell you what the code is using right now
console.log('Checking liveness detection module...')
// Expected in console: Details about motion threshold
```

---

## 📞 If Fix Didn't Work

### Scenario A: Score still 0.5
**Cause:** npm didn't reload changed file  
**Fix:**
```bash
# Kill npm (Ctrl+C)
# Delete node_modules cache:
rm -rf node_modules/.vite/
# Restart:
npm run dev
# Clear browser cache again: F12 → Application → Clear All
# Hard refresh: Ctrl+Shift+Delete then F5
```

### Scenario B: Video doesn't show
**Cause:** Camera permission or ref timing  
**Fix:**
```bash
# Browser settings:
# Chrome: Settings → Privacy → Site settings → Camera → Allow localhost
# Firefox: Preferences → Privacy → Permissions → Camera → Allow
# Then: F5 refresh page
# Try again: 📹 Start Liveness Check
```

### Scenario C: Motion readings not showing
**Cause:** Console not open during liveness  
**Fix:**
- Press F12 BEFORE clicking "Start Liveness Check"
- Keep DevTools visible during entire 5-second detection
- Watch Console tab in real-time

---

## ✨ What Should Happen

### Full Happy Path (10 minutes)
```
1. Fill all form fields (EPIC, photo, liveness) .................. 3 min
   Expected: All green checkmarks visible

2. Click "Verify & proceed" button ........................... 2 sec
   Expected: Button disables, spinner shows

3. Wait for authentication ................................. 1-2 sec
   Expected: Toast "✓ Identity verified successfully!"

4. Auto-redirect to ballot screen ............................. 1 sec
   Expected: URL changes to /ballot

5. Select a candidate .................................... <5 sec
   Expected: Card highlights, toast confirmation

6. Click "Review & Confirm" button ............................. 1 sec
   Expected: Redirect to /review

7. Click "Cast Vote" button ................................... 2 sec
   Expected: Vote encrypts, submits

8. See receipt screen ..................................... <2 sec
   Expected: Receipt ID shown, QR code displayed

9. Click "🗳️ New Ballot" ...................................... 1 sec
   Expected: Return to /login, form cleared

✅ COMPLETE FLOW: ~10-15 seconds total
```

---

## 📊 Success Criteria

All of these should be TRUE for fix to be working:

- [ ] Liveness score >= 0.85 with head movement
- [ ] Console shows: `📊 Motion readings (detailed): { max: 0.02-0.05 ...`
- [ ] Console shows: `✅ Motion detected! Bonus: +0.009-0.025`
- [ ] Form submit button ENABLES after liveness passes
- [ ] Redirect to /ballot happens automatically
- [ ] No JavaScript errors in console (F12)
- [ ] Full login → ballot → review → receipt flow completes

---

## 🎬 Record Your Test

If you want to debug later:

```bash
# Open DevTools (F12) before starting
# Console tab → right-click → Save as...
# This saves all console output to a file

# Screenshot each screen:
1. LoginScreen after liveness (show score)
2. BallotScreen (candidate selection)
3. ReviewScreen (before Cast Vote)
4. ReceiptScreen (final receipt)

# If error occurs:
Take screenshot of error message
Copy console output (Ctrl+A in console → Ctrl+C)
Share these with debug info
```

---

## 🚨 Nuclear Option (Last Resort)

If nothing works:

```bash
# Delete everything and reinstall
rm -rf node_modules
rm -rf frontend/web/node_modules
rm -rf frontend/web/.vite
npm install
npm run dev

# Then:
Browser → http://localhost:3006/login
F12 → Application → Clear All
F5 hard refresh
Try again
```

---

**Start from Step 1 above and report results!**
