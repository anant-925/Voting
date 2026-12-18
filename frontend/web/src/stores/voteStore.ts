import { create } from 'zustand'
import { Candidate, EncryptedVote } from '@/shared/types'
import { submitVote as callSubmitVote } from '@/services/api'

export type VoteStatus = 'DRAFTING' | 'REVIEWING' | 'SUBMITTING' | 'SUBMITTED' | 'FAILED'

interface VoteStore {
  selectedCandidate: Candidate | null
  encryptedVote: EncryptedVote | null
  receipt: { receipt_id: string; voter_id: string; timestamp: string } | null
  voteId: string | null
  status: VoteStatus
  error: string | null
  submittedAt: string | null

  // Actions
  selectCandidate: (candidate: Candidate) => void
  submitVote: (encryptedPayload: EncryptedVote, blindSignature: string) => Promise<void>
  resetVote: () => void
  setError: (error: string | null) => void
}

/**
 * Vote submission workflow state management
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

  submitVote: async (encryptedPayload, blindSignature) => {
    set({ status: 'SUBMITTING', error: null })
    const { selectedCandidate } = get()

    if (!selectedCandidate) {
      set({ status: 'FAILED', error: 'No candidate selected' })
      return
    }

    try {
      const voteResponse = await callSubmitVote({
        vote_encrypted: encryptedPayload.ciphertext,
        nonce: encryptedPayload.nonce,
        blind_signature: blindSignature,
        kiosk_id: '00000000-0000-4000-8000-000000000001',
        timestamp_cast: new Date().toISOString(),
      })

      if (voteResponse.status === 'RECORDED' && voteResponse.receipt_id && voteResponse.vote_id) {
        set({
          encryptedVote: encryptedPayload,
          receipt: {
            receipt_id: voteResponse.receipt_id,
            voter_id: voteResponse.vote_id,
            timestamp: new Date().toISOString(),
          },
          voteId: voteResponse.vote_id,
          status: 'SUBMITTED',
          submittedAt: new Date().toISOString(),
          error: null,
        })
      } else {
        set({ status: 'FAILED', error: 'Vote submission failed' })
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Vote submission failed'
      set({ status: 'FAILED', error: errorMessage })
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
