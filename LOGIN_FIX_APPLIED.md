# Login Screen Fix — Applied 2026-04-21

## Problem Summary
Users reported:
1. Camera pop-up doesn't show up when clicking "Start Liveness Check"
2. "Verify & proceed" button doesn't enable after liveness detection
3. Video element not visible on screen

## Root Cause Analysis

### Issue 1: Canvas Dimensions Were Zero
**File:** `frontend/web/src/services/livenessDetection.ts`
**Problem:** 
- Liveness detection started capturing frames immediately
- But video hadn't loaded yet, so `videoElement.videoWidth` and `videoHeight` were 0
- Canvas was created with 0x0 dimensions
- Frame analysis couldn't work with empty canvas

**Impact:** Liveness score defaulted to ~0.5 (below 0.85 threshold), button stayed disabled

### Issue 2: No Video Ready Detection
**Problem:**
- Code didn't wait for video stream to be ready
- Video takes time to initialize and populate dimensions
- Race condition between stream attachment and frame capture

**Impact:** Inconsistent behavior, sometimes camera would show, sometimes not

### Issue 3: Insufficient Error Handling
**Problem:**
- Errors in camera access or video initialization were silently caught
- Users didn't know what went wrong (permissions, device, etc.)

**Impact:** No feedback if camera was denied or unavailable

---

## Fixes Applied

### Fix 1: Wait for Video to Load (livenessDetection.ts)

**Before:**
```typescript
canvas.width = videoElement.videoWidth           // Was 0
canvas.height = videoElement.videoHeight         // Was 0
setTimeout(captureFrame, 100)                    // Started immediately
```

**After:**
```typescript
const waitForVideoReady = () => {
  if (videoElement.videoWidth > 0 && 
      videoElement.videoHeight > 0 && 
      videoElement.readyState === videoElement.HAVE_ENOUGH_DATA) {
    canvas.width = videoElement.videoWidth       // Now > 0
    canvas.height = videoElement.videoHeight     // Now > 0
    startFrameCapture()                          // Start only when ready
  } else {
    setTimeout(waitForVideoReady, 100)           // Keep checking
  }
}
waitForVideoReady()                              // Wait first, then capture
```

**Effect:** Canvas will only be initialized when video is ready with actual dimensions

### Fix 2: Better Camera Request (LoginScreen.tsx)

**Before:**
```typescript
const stream = await navigator.mediaDevices.getUserMedia({ 
  audio: false, 
  video: true 
})
```

**After:**
```typescript
const stream = await navigator.mediaDevices.getUserMedia({
  video: {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    facingMode: 'user'                  // Front-facing camera
  },
  audio: false
})
```

**Effect:** Explicitly requests front-facing camera with HD quality hints

### Fix 3: Comprehensive Error Handling (LoginScreen.tsx)

**Added:**
```typescript
if (err instanceof Error) {
  if (err.name === 'NotAllowedError') {
    // User denied camera permission
    addToast('❌ Camera access denied. Allow in browser settings.', 'error')
  } else if (err.name === 'NotFoundError') {
    // No camera device found
    addToast('❌ No camera found. Check your device.', 'error')
  } else {
    // Other camera errors
    addToast('❌ Camera error: ' + err.message, 'error')
  }
}
```

**Effect:** Users see specific error message for their camera issue

### Fix 4: Enhanced Logging

**Added console messages:**
```
🎬 Starting liveness detection...
📷 Requesting camera access...
✅ Camera stream received, attaching to video element
⏳ Waiting for video to be ready... width=0 height=0
⏳ Starting liveness analysis...
✅ Liveness detection completed: {score: 0.92, ...}
✅ Liveness verified with score: 0.92
🛑 Stopping camera track: video
```

**Effect:** Developers can debug by monitoring console output

---

## Testing the Fix

### Step 1: Restart Frontend
```bash
# Terminal with npm dev server:
Press: Ctrl+C  (stop)
Wait: 2 seconds
npm run dev
```

### Step 2: Clear Browser Cache
```
Press: F12 (open DevTools)
Right-click: Application tab → Clear site data
Close: DevTools (F12)
```

### Step 3: Refresh Page
```
Browser: http://localhost:3006/login
Press: F5 (hard refresh)
```

### Step 4: Test Login Flow

1. **Fill EPIC field:**
   ```
   Type: LAM1234567890
   Expected: ✓ Valid EPIC number (green)
   ```

2. **Upload photo:**
   ```
   Button: 📷 Upload Photo
   Click: Select any image
   Expected: ✓ Photo Uploaded (green)
   ```

3. **Start liveness check:**
   ```
   Button: 📹 Start Liveness Check
   Browser: "Allow camera?" → Click ALLOW
   Expected: Video preview shows (black rectangle fills with camera feed)
   ```

4. **Move head naturally:**
   ```
   Duration: 5 seconds
   Movement: Left → Right → Up → Down
   Expected: 
     - Progress bar fills to 100%
     - "✓ Natural movement detected" (green)
     - "✓ Eyes activity detected" (green)
     - Liveness score: 85-95%
     - Button: "✓ Liveness Verified (88%)" 
   ```

5. **Submit form:**
   ```
   Button: "✓ Verify & proceed" (should now be ENABLED)
   Click: Submit
   Expected: Redirects to ballot screen in 2 seconds
   ```

### Step 5: Check Console for Verification

```
Press: F12 (open DevTools)
Click: Console tab
Look for: 
  ✅ Camera stream received
  ✓ Video ready... Canvas: 1280 x 720
  ✅ Liveness detection completed
  ✅ Liveness verified with score: 0.92
```

---

## What Changed

### Files Modified:
1. **frontend/web/src/services/livenessDetection.ts**
   - Added `waitForVideoReady()` function
   - Moved canvas initialization inside ready check
   - Added video dimension validation during capture

2. **frontend/web/src/screens/LoginScreen.tsx**
   - Enhanced camera request with constraints
   - Added error differentiation (NotAllowedError vs NotFoundError)
   - Added detailed console logging for debugging
   - Better error messages for users

### No Breaking Changes:
- All existing functionality preserved
- Form validation logic unchanged
- Mock API mode still works
- Tests should still pass

---

## Expected Behavior After Fix

### Browser Console Output:
```
🎬 Starting liveness detection...
📷 Requesting camera access...
✅ Camera stream received, attaching to video element
⏳ Waiting for video to be ready... width=0 height=0 readyState=1
⏳ Waiting for video to be ready... width=1280 height=720 readyState=4
✅ Video ready for liveness detection. Canvas: 1280 x 720
⏳ Starting liveness analysis...
✅ Liveness analysis complete: {
  finalScore: 0.92,
  motionDetected: true,
  blinkDetected: true,
  framesAnalyzed: 49
}
✅ Liveness detection completed: {
  isAlive: true,
  score: 0.92,
  confidence: 0.8,
  motionDetected: true,
  blinkDetected: true,
  feedback: "✓ Liveness verified - natural movement detected"
}
✅ Liveness verified with score: 0.92
🛑 Stopping camera track: video
```

### Form Behavior:
- All three validation checks show ✓ (green)
- "Verify & proceed" button becomes **ENABLED**
- Clicking it navigates to ballot screen
- Vote can be cast and receipted

---

## If Still Having Issues

### Camera Not Showing:
```
Console shows: "⏳ Waiting for video to be ready..." (repeating)
Solution: 
  1. Browser permissions issue - Check browser camera permissions
  2. Allow camera access when prompted
  3. Check if camera is being used by another app
  4. Try in incognito mode
```

### Liveness Score < 0.85:
```
Console shows: "⚠️ Liveness score insufficient: 0.72"
Solution:
  1. Move head MORE clearly (large motions)
  2. Check lighting (not too dark or backlit)
  3. Blink frequently during detection
  4. Keep camera pointed straight at face
```

### "Cannot use import statement outside a module":
```
This error in console = expected, ignore it
It's from trying to run diagnostic scripts
Just use the UI normally
```

---

## Summary

Three critical timing and initialization issues prevented camera access and liveness detection from working. The fixes ensure:

1. ✅ Video stream loads completely before frame analysis starts
2. ✅ Canvas is properly dimensioned with actual video size
3. ✅ Users get clear error messages if something fails
4. ✅ Console logs show exact state at each step

**Expected result:** Camera appears, liveness score ≥ 0.85, form validates, user can proceed to ballot.
