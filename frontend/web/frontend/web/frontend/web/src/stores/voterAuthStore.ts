import { create } from 'zustand'
import { Voter, VoterAuthState } from '@/shared/types'
import { api } from '@/services/api'

interface VoterAuthStore extends VoterAuthState {
  // Actions
  authenticateVoter: (voterData: {
    epicNumber: string
    photoHash: string
    biometricHash: string
    livenessScore: number
    kioskId: string
  }) => Promise<void>
  clearAuth: () => void
  setError: (error: string | null) => void
}

/**
 * Voter authentication state management
 * Handles voter verification and blind signature protocol lifecycle
 */
export const voterAuthStore = create<VoterAuthStore>((set) => ({
  voter: null,
  blindSignature: undefined,
  blindingFactor: undefined,
  nonce: undefined,
  status: 'IDLE',
  error: null,

  authenticateVoter: async (voterData) => {
    set({ status: 'VERIFYING', error: null })
    try {
      // Generate blind request for the voter's identity
      const { generateBlindRequest } = await import('@/services/crypto')
      const identityToken = `${voterData.epicNumber}:${voterData.photoHash}`
      const blindRequest = generateBlindRequest(identityToken)

      // Call backend to verify voter and get blind signature
      const authResponse = await api.authenticateVoter({
        aadhaar_vid: voterData.epicNumber,
        photo_hash: voterData.photoHash,
        biometric_hash: voterData.biometricHash,
        liveness_score: voterData.livenessScore,
        blinded_identity_token: new TextEncoder().encode(identityToken),
        kiosk_id: voterData.kioskId,
        timestamp: new Date().toISOString(),
      })

      if (authResponse.status === 'VERIFIED') {
        set({
          voter: {
            voter_id: voterData.epicNumber,
            epic_number: voterData.epicNumber,
            booth_id: 'PENDING', // Will be set by backend
            status: 'ACTIVE',
          },
          blindSignature: blindRequest.blindedMessage,
          blindingFactor: blindRequest.blindingFactor,
          nonce: authResponse.nonce,
          status: 'VERIFIED',
          error: null,
        })
      } else if (authResponse.status === 'REJECTED') {
        set({
          status: 'REJECTED',
          error: authResponse.message || 'Voter authentication failed',
        })
      } else if (authResponse.status === 'FLAGGED') {
        set({
          status: 'FLAGGED',
          error: authResponse.message || 'Voter verification flagged for review',
        })
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Authentication failed'
      set({
        status: 'IDLE',
        error: errorMessage,
      })
    }
  },

  clearAuth: () => {
    set({
      voter: null,
      blindSignature: undefined,
      blindingFactor: undefined,
      nonce: undefined,
      status: 'IDLE',
      error: null,
    })
  },

  setError: (error) => {
    set({ error })
  },
}))
