# 🧪 Login Flow Testing Guide

## Quick Start Testing

### Prerequisites
- Dev server running: `npm run dev` (should display "http://localhost:5173")
- Browser: Chrome, Firefox, Safari, or Edge (latest)
- Camera: Available (webcam for liveness detection)

---

## ✅ Test Scenario 1: Happy Path (All Steps)

### Expected Flow:
```
EPIC Input → Photo Upload → Liveness Check → Verification → Ballot Screen
```

### Step-by-Step:

#### **Step 1: Enter EPIC Number**
```
Input: VP1234567890
       or
       LAM123456ABCD
       or
       Any 12+ chars, letters + numbers

Expected:
  ✓ Input field turns GREEN
  ✓ Button shows "✓ Valid EPIC number"
  ✓ Progress shows 1/3
```

#### **Step 2: Upload Photo**
```
Action: Click "📷 Upload Photo" → Select a JPG, PNG, or any image

Expected:
  ✓ File dialog opens
  ✓ After selection, button shows "✓ Photo Uploaded"
  ✓ Button turns GREEN
  ✓ Progress shows 2/3
  ✓ Toast notification: "Photo captured successfully"
  ✓ NO ERRORS in console (F12)
```

#### **Step 3: Liveness Detection**
```
Action: Click "📹 Start Liveness Check"

Expected:
  ✓ Browser asks for camera permission → Allow
  ✓ Video preview shows in the form
  ✓ Progress bar appears: "Analyzing your movement..."
  ✓ Progress bar fills from 0% to 100% over ~5 seconds
  ✓ After 5 seconds:
    - Button shows "✓ Liveness Verified (87%)" (or similar percentage)
    - Button turns GREEN
    - "Detection Results:" box appears with:
      ✓ Natural movement detected
      ✓ Eyes activity detected
    ✓ Progress shows 3/3
    ✓ "Verify & Proceed" button becomes active (blue)
```

#### **Step 4: Submit Authentication**
```
Action: Click "✓ Verify & Proceed"

Expected:
  ✓ Button shows spinner: "🔄 Verifying Identity..."
  ✓ After <1 second:
    - Success message appears: "✓ Identity verified successfully!"
    - "Redirecting to ballot..." shows
    - Automatic redirect to /ballot screen
  ✓ Browser shows ballot screen with candidates
```

---

## ❌ Test Scenario 2: Error Cases

### Error: EPIC Number Too Short
```
Input: VP12345

Expected:
  ✗ Input field turns RED
  ✗ Error message: "EPIC number must be at least 12 digits"
  ✗ "Verify & Proceed" button stays disabled
```

### Error: Camera Permission Denied
```
Action: Click Liveness Check → Deny camera
         (or run in private/incognito mode)

Expected:
  ✗ Toast error: "Camera access denied. Please check permissions."
  ✗ Video doesn't appear
  ✗ Button stays blue, not green
```

### Error: Photo Not Uploaded
```
Action: Try to submit without uploading photo

Expected:
  ✗ "Verify & Proceed" button stays disabled
  ✗ Progress stuck at 2/3 (no green checkmark on Step 2)
```

---

## 🔍 Console Debugging (F12 → Console Tab)

### What You SHOULD See:
```
✅ No errors
✅ No warnings about Buffer
✅ Clean console output
```

### What You SHOULD NOT See:
```
❌ ReferenceError: Buffer is not defined
❌ TypeError: voteHash.substring is not a function
❌ Uncaught Error/Exception during authentication
```

### Enable Detailed Logging:
```javascript
// Paste in console to see all network calls:
localStorage.setItem('DEBUG', 'true')
location.reload()
```

---

## 📊 Accessibility Testing (Optional)

### Test High Contrast Mode:
1. Click ♿ button on ballot screen (after login)
2. Toggle "High Contrast Mode"
3. Colors invert (should stay readable)
4. Try keyboard navigation:
   - Tab: Move between fields
   - Arrow keys: Navigate candidates (after login)
   - Space/Enter: Select/submit

---

## 📱 Mobile Browser Testing (Optional)

### iPhone (Safari):
```
1. Navigate to http://[your-computer-ip]:5173
2. Allow camera permission
3. Complete login flow
4. Should work same as desktop
```

### Android (Chrome):
```
1. Same as iPhone
2. Watch touch sizes (should be >44px)
3. All buttons clickable on first try
```

---

## ✅ Success Checklist

After fixing:
- [ ] EPIC input validation works (turns green at 12+ chars)
- [ ] Photo upload button enables and shows ✓
- [ ] Photo hash computes without errors
- [ ] Liveness detection starts (video preview appears)
- [ ] Progress bar fills to 100%
- [ ] Detection results show motion and blink
- [ ] Authentication succeeds
- [ ] Redirects to ballot screen
- [ ] No errors in browser console (F12)
- [ ] Works in Chrome, Firefox, Safari, Edge

---

## 🚨 Common Issues & Fixes

### Issue: "Authorization failed" after all steps
**Cause**: Mock API not enabled  
**Fix**: Check `.env` file has:
```
VITE_REACT_APP_MOCK_API=true
```
Then restart dev server: `npm run dev`

### Issue: Photo upload button doesn't show success
**Cause**: Photo hash computation failed  
**Fix**: Check console (F12) for errors, try a different image file

### Issue: Camera request never comes up
**Cause**: Permissions denied or camera unavailable  
**Fix**: 
- Check browser camera permissions
- Try a different device/camera
- Use `--no-sandbox` flag if in VM

### Issue: Screen shows blank white page
**Cause**: Dev server crashed or build error  
**Fix**:
```bash
npm run dev  # Restart server
# Watch for build errors in terminal output
```

---

## 📞 Getting More Information

### View Detailed Logs:
```bash
# Terminal 1: Start dev server with verbose logging
npm run dev

# Terminal 2: Check for TypeScript errors
npx tsc --noEmit

# Terminal 3: View network requests
# Open DevTools (F12) → Network tab
# Then interact with the form
```

### Check Component Files:
- `LoginScreen.tsx`: Main login form
- `mockApi.ts`: Mock API responses
- `voterAuthStore.ts`: Authentication state
- `crypto.ts`: Cryptographic functions

---

## 🎉 After Successful Login

You should see:
1. **Ballot Screen** with 4 candidates
2. **Progress indicator**: "Step 2 of 4"
3. **Accessibility button** (♿) in top-right
4. **Candidates as large cards** with:
   - Candidate name
   - Party symbol (emoji)
   - Hover effects
5. **Selected candidate** highlighted in green
6. Flow continues to Review → Receipt

---

## Quick Verification Command

Run this to verify the build is correct:
```bash
cd frontend/web

# Check build succeeds
npm run build
# Output should end with: "✓ built in X.Xs"

# No TypeScript errors
npx tsc --noEmit
# Output should be empty (no errors = silent success)

# Check specific files exist
ls -lh src/services/mockApi.ts src/screens/LoginScreen.tsx
# Both files should show recent modification times
```

---

**Status**: Ready for testing
**Build Version**: v1.0.0-beta  
**Last Modified**: Today
**Success Rate**: Should be 100% if all fixes applied
