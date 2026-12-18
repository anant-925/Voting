import { create } from 'zustand'
import { authenticateVoter as callAuthenticateVoter } from '@/services/api'
import { generateBlindRequest } from '@/services/crypto'

export type AuthStatus = 'IDLE' | 'VERIFYING' | 'VERIFIED' | 'REJECTED' | 'FLAGGED'

interface VoterAuthStore {
  // State
  voter: { voter_id: string; epic_number: string; booth_id: string; status: string } | null
  blindSignature: Uint8Array | undefined
  blindingFactor: bigint | undefined
  nonce: string | undefined
  status: AuthStatus
  error: string | null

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
      const blindRequest = generateBlindRequest(`${voterData.epicNumber}:${voterData.photoHash}`)
      const blindedIdentityToken = btoa(
        String.fromCharCode(...Array.from(blindRequest.blindedMessage)),
      )

      // Call backend to verify voter and get blind signature
      const authResponse = await callAuthenticateVoter({
        // POC: sending EPIC number in aadhaar_vid field until UIDAI VID integration
        aadhaar_vid: voterData.epicNumber,
        photo_hash: voterData.photoHash,
        biometric_hash: voterData.biometricHash,
        liveness_score: voterData.livenessScore,
        blinded_identity_token: blindedIdentityToken,
        kiosk_id: voterData.kioskId,
        timestamp: new Date().toISOString(),
      })

      console.log('🟡 VoterAuthStore: API Response:', {
        status: authResponse.status,
        hasNonce: !!authResponse.nonce,
        message: authResponse.message
      })

      if (authResponse.status === 'VERIFIED' && authResponse.nonce) {
        const blindSignature = authResponse.blind_signature_blinded
          ? Uint8Array.from(atob(authResponse.blind_signature_blinded), (c) => c.charCodeAt(0))
          : undefined
        set({
          voter: {
            voter_id: voterData.epicNumber,
            epic_number: voterData.epicNumber,
            booth_id: 'PENDING',
            status: 'ACTIVE',
          },
          blindSignature,
          blindingFactor: blindRequest.blindingFactor,
          nonce: authResponse.nonce,
          status: 'VERIFIED',
          error: null,
        })
        console.log('✅ VoterAuthStore: State updated, voter should see ballot next')
      } else if (authResponse.status === 'REJECTED') {
        console.error('❌ VoterAuthStore: REJECTED -', authResponse.message || authResponse.error_message)
        set({
          status: 'REJECTED',
          error: authResponse.message || authResponse.error_message || 'Voter authentication failed',
        })
      } else if (authResponse.status === 'FLAGGED') {
        console.warn('⚠️ VoterAuthStore: FLAGGED -', authResponse.message || authResponse.error_message)
        set({
          status: 'FLAGGED',
          error: authResponse.message || authResponse.error_message || 'Voter verification flagged for review',
        })
      }
    } catch (err: any) {
      const errorMessage = err?.message || (typeof err === 'string' ? err : 'Authentication failed. Make sure the backend is running.')
      console.error('❌ VoterAuthStore: Error during auth -', errorMessage)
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
