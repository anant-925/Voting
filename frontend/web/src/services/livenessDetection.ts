/**
 * Liveness Detection Service
 * Implements real machine-learning based biometric verification
 * using Google MediaPipe Face Mesh for 3D landmarks tracking
 */

import { FaceMesh, Results } from '@mediapipe/face_mesh'
import { MOCK_API_MODE } from '@/shared/constants'

interface LivenessDetectionResult {
  isAlive: boolean
  score: number
  confidence: number
  motionDetected: boolean
  blinkDetected: boolean
  feedback: string
}

// Eye landmarks for MediaPipe Face Mesh
const LEFT_EYE = [33, 160, 158, 133, 153, 144]
const RIGHT_EYE = [362, 385, 387, 263, 373, 380]
const NOSE_TIP = 1

function euclideanDistance(p1: {x: number, y: number}, p2: {x: number, y: number}): number {
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2))
}

function calculateEAR(landmarks: any, eyeIndices: number[]): number {
  // Eye Aspect Ratio
  const p0 = landmarks[eyeIndices[0]]
  const p1 = landmarks[eyeIndices[1]]
  const p2 = landmarks[eyeIndices[2]]
  const p3 = landmarks[eyeIndices[3]]
  const p4 = landmarks[eyeIndices[4]]
  const p5 = landmarks[eyeIndices[5]]

  const v1 = euclideanDistance(p1, p5)
  const v2 = euclideanDistance(p2, p4)
  const h = euclideanDistance(p0, p3)

  return (v1 + v2) / (2.0 * h)
}

export async function performLivenessDetection(
  videoElement: HTMLVideoElement,
  durationMs: number = 5000,
  onProgress?: (progress: number) => void
): Promise<LivenessDetectionResult> {
  if (MOCK_API_MODE) {
    return new Promise(async (resolve) => {
      console.log('🎬 [ML Liveness] MOCK MODE: Simulating liveness detection...');
      for (let i = 1; i <= 10; i++) {
        await new Promise(r => setTimeout(r, durationMs / 10));
        onProgress?.(i / 10);
      }
      resolve({
        isAlive: true,
        score: 0.95,
        confidence: 0.98,
        motionDetected: true,
        blinkDetected: true,
        feedback: '✓ Live Person Verified (Mock)'
      });
    });
  }

  return new Promise(async (resolve) => {
    console.log('🎬 [ML Liveness] Initializing MediaPipe FaceMesh...')
    
    let isCompleted = false
    const startTime = Date.now()
    
    // Track states
    let blinks = 0
    let lastEar = 1.0
    const earHistory: number[] = []
    const nosePositions: {x: number, y: number}[] = []

    const faceMesh = new FaceMesh({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
    })

    faceMesh.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    })

    const finalize = () => {
      if (isCompleted) return
      isCompleted = true
      
      console.log(`📊 [ML Analysis] Finalizing. Blinks: ${blinks}, Frames: ${earHistory.length}`)
      
      const blinkDetected = blinks > 0
      
      // Calculate head motion variance
      let motionDetected = false
      let variance = 0
      if (nosePositions.length > 10) {
        const meanX = nosePositions.reduce((sum, p) => sum + p.x, 0) / nosePositions.length
        const meanY = nosePositions.reduce((sum, p) => sum + p.y, 0) / nosePositions.length
        
        variance = nosePositions.reduce((sum, p) => {
          return sum + Math.pow(p.x - meanX, 2) + Math.pow(p.y - meanY, 2)
        }, 0) / nosePositions.length
        
        motionDetected = variance > 0.00005 // Need tiny micro-movements
        console.log(`📊 [ML Analysis] Head Motion Variance: ${variance.toFixed(6)}`)
      }

      let score = 0.4
      if (blinkDetected) score += 0.3
      if (motionDetected) score += 0.3

      const isAlive = blinkDetected && motionDetected

      let feedback = ''
      if (isAlive) feedback = '✓ Live Person Verified'
      else if (!blinkDetected && motionDetected) feedback = '⚠ Please blink naturally'
      else if (blinkDetected && !motionDetected) feedback = '⚠ Keep head slightly moving'
      else feedback = '✗ Face static or not detected'

      faceMesh.close()

      resolve({
        isAlive,
        score,
        confidence: score + 0.1,
        motionDetected,
        blinkDetected,
        feedback
      })
    }

    faceMesh.onResults((results: Results) => {
      if (isCompleted) return

      const elapsed = Date.now() - startTime
      if (elapsed > durationMs) {
        finalize()
        return
      }

      onProgress?.(elapsed / durationMs)

      if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        const landmarks = results.multiFaceLandmarks[0]
        
        const leftEar = calculateEAR(landmarks, LEFT_EYE)
        const rightEar = calculateEAR(landmarks, RIGHT_EYE)
        const ear = (leftEar + rightEar) / 2.0
        
        earHistory.push(ear)
        
        // Blink logic: EAR drops below threshold, then goes back up
        if (ear < 0.22 && lastEar >= 0.22) {
          blinks++
          console.log(`👁️ [ML Blink] Detected! EAR: ${ear.toFixed(3)}`)
        }
        lastEar = ear

        const nose = landmarks[NOSE_TIP]
        nosePositions.push({ x: nose.x, y: nose.y })
      }
    })

    // Safety timeout
    setTimeout(() => {
      if (!isCompleted) finalize()
    }, durationMs + 2000)

    // Capture loop
    const captureLoop = async () => {
      if (isCompleted) return
      
      if (videoElement.readyState >= 2) {
        try {
          await faceMesh.send({ image: videoElement })
        } catch (e) {
          console.error("ML processing error:", e)
        }
      }
      requestAnimationFrame(captureLoop)
    }

    // Start
    captureLoop()
  })
}

export function matchBiometric(capturedPhotoHash: string, registeredPhotoHash: string): {
  isMatch: boolean
  confidence: number
} {
  const isMatch = capturedPhotoHash === registeredPhotoHash
  return { isMatch, confidence: isMatch ? 0.95 : 0.1 }
}
