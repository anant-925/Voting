import { create } from 'zustand'
import { Candidate, Receipt, EncryptedVote } from '@/shared/types'
import { api } from '@/services/api'
import { voterAuthStore } from './voterAuthStore'

export type VoteStatus = 'DRAFTING' | 'REVIEWING' | 'SUBMITTING' | 'SUBMITTED' | 'FAILED'

interface VoteStore {
  // State
  selectedCandidate: Candidate | null
  encryptedVote: EncryptedVote | null
  receipt: Receipt | null
  voteId: string | null
  status: VoteStatus
  error: string | null
  submittedAt: string | null

  // Actions
  selectCandidate: (candidate: Candidate) => void
  submitVote: (encryptedPayload: EncryptedVote, nonce: string) => Promise<void>
  resetVote: () => void
  setError: (error: string | null) => void
}

/**
 * Vote submission workflow state management
 * Handles candidate selection, vote encryption, and submission
 */
export const voteStore = create<VoteStore>((set, get) => ({
  selectedCandidate: null,
  encryptedVote: null,
  receipt: null,
  voteId: null,
  status: 'DRAFTING',
  error: null,
  submittedAt: null,

  selectCandidate: (candidate) => {
    set({
      selectedCandidate: candidate,
      status: 'DRAFTING',
      error: null,
    })
  },

  submitVote: async (encryptedPayload, nonce) => {
    set({ status: 'SUBMITTING', error: null })

    const { selectedCandidate } = get()
    const authState = voterAuthStore.getState()

    if (!selectedCandidate || !authState.voter || !authState.blindSignature) {
      set({
        status: 'FAILED',
        error: 'Invalid vote or authentication state',
      })
      return
    }

    try {
      // Submit encrypted vote to backend
      const voteResponse = await api.submitVote({
        vote_encrypted: encryptedPayload.ciphertext, // base64 encoded
        nonce: nonce, // base64 encoded
        blind_signature: Buffer.from(authState.blindSignature).toString('base64'),
        kiosk_id: 'KIOSK_001', // TODO: Get from environment or config
        timestamp_cast: new Date().toISOString(),
      })

      if (voteResponse.status === 'RECORDED') {
        const receipt: Receipt = {
          receipt_id: voteResponse.receipt_id,
          voter_id: authState.voter.voter_id,
          vote_hash: Buffer.from(voteResponse.block_hash || '').toString('hex'),
          block_number: parseInt(voteResponse.block_hash || '0', 16),
          timestamp: new Date().toISOString(),
        }

        set({
          encryptedVote: encryptedPayload,
          receipt,
          voteId: voteResponse.vote_id,
          status: 'SUBMITTED',
          submittedAt: new Date().toISOString(),
          error: null,
        })
      } else {
        set({
          status: 'FAILED',
          error: 'Vote submission returned unexpected status',
        })
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Vote submission failed'

      // Check if it's a network error - add to offline queue
      if (errorMessage.includes('Network') || errorMessage.includes('timeout')) {
        const offlineStore = (await import('./offlineQueueStore')).offlineQueueStore.getState()
        offlineStore.addToQueue({
          vote_id: selectedCandidate.id,
          encrypted_data: encryptedPayload,
          status: 'PENDING',
          timestamp: new Date().toISOString(),
        })
      }

      set({
        status: 'FAILED',
        error: errorMessage,
      })
    }
  },

  resetVote: () => {
    set({
      selectedCandidate: null,
      encryptedVote: null,
      receipt: null,
      voteId: null,
      status: 'DRAFTING',
      error: null,
      submittedAt: null,
    })
  },

  setError: (error) => {
    set({ error })
  },
}))
