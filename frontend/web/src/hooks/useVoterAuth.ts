import { useCallback } from 'react'
import { voterAuthStore, AuthStatus } from '@/stores/voterAuthStore'

interface UseVoterAuthReturn {
  voter: { voter_id: string; epic_number: string; booth_id: string; status: string } | null
  nonce: string | undefined
  status: AuthStatus
  error: string | null
  isVerifying: boolean
  isVerified: boolean
  authenticate: (voterData: {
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
 * Hook for voter authentication with blind signature protocol
 * Handles voter verification workflow including error recovery
 */
export function useVoterAuth(): UseVoterAuthReturn {
  const { voter, nonce, status, error } = voterAuthStore()
  const { authenticateVoter, clearAuth, setError } = voterAuthStore.getState()

  const authenticate = useCallback(
    async (voterData: {
      epicNumber: string
      photoHash: string
      biometricHash: string
      livenessScore: number
      kioskId: string
    }) => {
      // Validate inputs before submission
      if (!voterData.epicNumber || !voterData.photoHash || !voterData.biometricHash) {
        setError('Missing required authentication data')
        return
      }

      if (voterData.livenessScore < 0.75) {
        setError('Liveness check failed. Please try again.')
        return
      }

      try {
        await authenticateVoter(voterData)
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Authentication failed'
        setError(errorMessage)
      }
    },
    [authenticateVoter, setError]
  )

  return {
    voter,
    nonce,
    status,
    error,
    isVerifying: status === 'VERIFYING',
    isVerified: status === 'VERIFIED',
    authenticate,
    clearAuth,
    setError,
  }
}
