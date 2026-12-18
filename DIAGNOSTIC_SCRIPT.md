# VotingRights Diagnostic Script — Debug Login Issues

**Run this in browser console to identify the problem:**

## Step 1: Open DevTools

```
Press: F12 (Windows/Linux) or Cmd+Option+I (Mac)
Click: Console tab
```

## Step 2: Run Diagnostic Commands

Copy and paste these commands one at a time (press Enter after each):

### Check 1: Mock API Status
```javascript
// Check if mock API is available
import { mockApiClient } from '@/services/mockApi';
console.log('Mock API available:', !!mockApiClient);
await mockApiClient.authenticateVoter({
  aadhaar_vid: 'VID001',
  photo_hash: 'test_hash',
  biometric_hash: 'test_bio',
  liveness_score: 0.95,
  blinded_identity_token: new TextEncoder().encode('test_token'),
  kiosk_id: 'test_kiosk',
  timestamp: new Date().toISOString()
}).then(r => console.log('✅ Mock API works:', r)).catch(e => console.error('❌ Mock API failed:', e));
```

### Check 2: Voter Auth Store Status
```javascript
// Check store state
import { voterAuthStore } from '@/stores/voterAuthStore';
const state = voterAuthStore.getState();
console.log('Auth Store State:', {
  status: state.status,
  voter: state.voter,
  error: state.error,
  nonce: state.nonce ? 'present' : 'missing'
});
```

### Check 3: Test Authentication Flow
```javascript
// Simulate full auth flow
import { voterAuthStore } from '@/stores/voterAuthStore';
await voterAuthStore.getState().authenticateVoter({
  epicNumber: 'LAM1234567890',
  photoHash: 'test_photo_hash_16ch',
  biometricHash: 'test_biometric_hash',
  livenessScore: 0.92,
  kioskId: 'KIOSK_001'
});

// Check result after 2 seconds
setTimeout(() => {
  const state = voterAuthStore.getState();
  console.log('After auth:', {
    status: state.status,
    error: state.error,
    voter: state.voter
  });
}, 2000);
```

### Check 4: Browser Permissions
```javascript
// Check if camera permission is available
navigator.permissions.query({name:'camera'}).then(result => {
  console.log('Camera permission:', result.state);
  // Possible states: 'granted', 'prompt', 'denied'
});
```

### Check 5: LocalStorage Check
```javascript
// Check if votes are queuing offline
console.log('LocalStorage keys:', Object.keys(localStorage));
console.log('Pending votes:', localStorage.getItem('pendingVotes'));
console.log('Language:', localStorage.getItem('language'));
```

### Check 6: Network Request Log
```javascript
// See all API calls made
import { apiClient } from '@/services/api';
console.log('API Endpoint:', process.env.VITE_REACT_APP_API_ENDPOINT || 'localhost:8080');
console.log('Mock Mode:', process.env.VITE_REACT_APP_MOCK_API_MODE);
```

## Understanding the Output

### If you see ✅ Success:
- Mock API is working
- Auth flow will proceed
- Authorization succeeds
- **Action:** Verify all form fields are filled (EPIC, photo, liveness score ≥ 0.85)

### If you see ❌ Errors:

**Error: "Cannot find module"**
- Mock API not loaded properly
- **Fix:** Reload page (F5), clear browser cache (Ctrl+Shift+Delete)

**Error: "Missing blinded_identity_token"**
- Auth request malformed
- **Fix:** Check that photoHash and epicNumber are not null

**Error: "Liveness score too low"**
- Liveness detection didn't work
- **Fix:** Re-run liveness detection with better head movement

**Error: "REJECTED" status**
- Backend rejected voter as ineligible
- **Fix:** Check that EPIC number is correct (VID001 always works in mock mode)

**Error: "Network timeout"**
- Backend not responding (if not in mock mode)
- **Fix:** Start backend with `go run main.go` in backend directory

## Browser Console — What You Should See

### During Login Form Fill:
```
🟡 VoterAuthStore: authenticate called with EPIC: LAM...
🔵 MockAPI: authenticateVoter called with: {
  aadhaar_vid: 'LAM1234567890'
  photo_hash: 'test_photo_hash_16ch'
  biometric_hash: 'test_biometric_hash'
  liveness_score: 0.95
}
```

### After Form Submission:
```
✅ MockAPI: authenticateVoter returning VERIFIED: {
  status: 'VERIFIED'
  nonce: 'base64_nonce...'
  timestamp: '2026-04-21T...'
}

✅ VoterAuthStore: Setting VERIFIED state
✅ VoterAuthStore: State updated, voter should see ballot next

🔄 LoginScreen: Executing navigate to /ballot
```

### If Redirects Did NOT Happen:
```
❌ VoterAuthStore: REJECTED - [error message]
  -or-
✅ VoterAuthStore: Setting VERIFIED state
  (but no redirect in another 2 seconds)
```

## Specific Issues & Solutions

### Issue: Stuck on "Verifying identity..."
**Diagnostic:**
```javascript
import { voterAuthStore } from '@/stores/voterAuthStore';
// Run this every 1 second
setInterval(() => console.log(voterAuthStore.getState().status), 1000);
```

**Expected:** Status changes from VERIFYING → VERIFIED in <2 seconds

**If status stays VERIFYING:**
- Check browser console for network errors
- Mock API is hanging (likely JS error in authenticateVoter)
- **Solution:** Reload page, try simpler EPIC (just "TESTEPIC123")

### Issue: Button grayed out / won't enable
**Check:**
```javascript
// In browser console
import { mockApiClient } from '@/services/mockApi';

// Simulate what happens
const livenessScore = 0.92; // Your liveness score
const epicLength = 12; // EPIC must be 12+ chars
const photoHash = 'test'; // Photo hash must be truthy
const biometricHash = 'test'; // Biometric must be truthy

console.log('Form valid?', {
  epicValid: epicLength >= 12,
  photoLoaded: !!photoHash,
  biometricLoaded: !!biometricHash,
  livenessGood: livenessScore >= 0.85,
  canSubmit: epicLength >= 12 && photoHash && biometricHash && livenessScore >= 0.85
});
```

**If any is false:** Go back to that form field and redo it.

### Issue: "You are not eligible to vote"
**This is expected for test EPIC numbers**

In mock mode, only these work:
```javascript
// Pre-registered test voters
VID001
VID002  
VID003
```

Use one of these for testing.

## Next Steps if Still Failing

If the diagnostic shows everything working but redirect doesn't happen:

1. **Check React Router:**
   ```javascript
   // Is navigation function working?
   import { useNavigate } from 'react-router-dom';
   // Should show no errors in console
   ```

2. **Clear Browser Cache:**
   - Press: F12 → Application tab → Clear site data
   - Reload: F5
   - Try again

3. **Check Internet Connection:**
   - Ping DNS: Open terminal → `ping google.com`
   - Should work even in offline mode (mock API doesn't need network)

4. **Report Issue with:**
   - Screenshot of browser console (all messages)
   - Your OS (Windows 11 ✓)
   - Browser version (Chrome, Firefox, etc.)
   - Steps you followed
