import { useCallback } from 'react'
import { voteStore, VoteStatus } from '@/stores/voteStore'
import { offlineQueueStore } from '@/stores/offlineQueueStore'
import { Candidate } from '@/shared/types'

interface EncryptedVote {
  ciphertext: string
  nonce: string
}

interface Receipt {
  receipt_id: string
  voter_id: string
  timestamp: string
}

interface UseVoteSubmissionReturn {
  selectedCandidate: Candidate | null
  status: VoteStatus
  error: string | null
  receipt: Receipt | null
  submittedAt: string | null
  isSubmitting: boolean
  isSubmitted: boolean
  selectCandidate: (candidate: Candidate) => void
  submitVote: (encryptedPayload: EncryptedVote, blindSignature: string, nonce: string) => Promise<void>
  resetVote: () => void
  setError: (error: string | null) => void
}

/**
 * Hook for managing vote submission workflow
 * Handles vote selection, encryption, and online submission
 */
export function useVoteSubmission(): UseVoteSubmissionReturn {
  const { selectedCandidate, status, error, receipt, submittedAt } = voteStore()
  const { selectCandidate, submitVote: storeSubmitVote, resetVote, setError } = voteStore.getState()
  const { isOnline } = offlineQueueStore()

  const submitVote = useCallback(
    async (
      encryptedPayload: EncryptedVote,
      blindSignature: string,
      nonce: string
    ) => {
      // Validate inputs
      if (!encryptedPayload || !encryptedPayload.ciphertext || !nonce) {
        setError('Invalid encrypted vote data')
        return
      }

      if (!blindSignature) {
        setError('Missing blind signature')
        return
      }

      if (!isOnline) {
        setError('Offline. No ballot was submitted.')
        return
      }
      await storeSubmitVote(encryptedPayload, blindSignature)
    },
    [isOnline, storeSubmitVote, setError]
  )

  return {
    selectedCandidate,
    status,
    error,
    receipt,
    submittedAt,
    isSubmitting: status === 'SUBMITTING',
    isSubmitted: status === 'SUBMITTED',
    selectCandidate,
    submitVote,
    resetVote,
    setError,
  }
}
