import { useEffect, useCallback } from 'react'
import { offlineQueueStore, SyncStatus, PendingVoteData } from '@/stores/offlineQueueStore'
interface UseOfflineQueueReturn {
  pendingVotes: PendingVoteData[]
  isOnline: boolean
  syncStatus: SyncStatus
  error: string | null
  addToQueue: (vote: PendingVoteData) => void
  manualSync: () => Promise<void>
  clearQueue: () => void
}

/**
 * Hook for managing offline vote queue
 * Handles vote queuing when offline and synchronization when online
 */
export function useOfflineQueue(): UseOfflineQueueReturn {
  const { pendingVotes, isOnline, syncStatus, error } = offlineQueueStore()
  const { addToQueue: storeAddToQueue, syncQueue, clearQueue, setError } = offlineQueueStore.getState()

  // Wrapper for adding votes with validation
  const addToQueue = useCallback(
    (vote: PendingVoteData) => {
      if (!vote.vote_id || !vote.vote_encrypted || !vote.nonce || !vote.blind_signature) {
        setError('Invalid vote data for queue')
        return
      }
      storeAddToQueue(vote)
    },
    [storeAddToQueue, setError]
  )

  // Manual sync trigger for user-initiated retry
  const manualSync = useCallback(async () => {
    if (!isOnline) {
      setError('Cannot sync while offline. Check your connection.')
      return
    }
    await syncQueue()
  }, [isOnline, syncQueue, setError])

  // Auto-sync when network becomes available
  useEffect(() => {
    const syncWhenOnline = async () => {
      if (isOnline && pendingVotes.length > 0) {
        await syncQueue()
      }
    }

    // Debounce sync to avoid rapid retries
    const timer = setTimeout(syncWhenOnline, 1000)
    return () => clearTimeout(timer)
  }, [isOnline, pendingVotes.length, syncQueue])

  return {
    pendingVotes,
    isOnline,
    syncStatus,
    error,
    addToQueue,
    manualSync,
    clearQueue,
  }
}
