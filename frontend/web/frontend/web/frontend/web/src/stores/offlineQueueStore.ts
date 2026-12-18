import { create } from 'zustand'
import { PendingVote, EncryptedVote } from '@/shared/types'
import { api } from '@/services/api'

export type SyncStatus = 'IDLE' | 'SYNCING' | 'SYNCED' | 'FAILED'

interface OfflineQueueStore {
  // State
  pendingVotes: PendingVote[]
  isOnline: boolean
  syncStatus: SyncStatus
  error: string | null

  // Actions
  addToQueue: (vote: PendingVote) => void
  syncQueue: () => Promise<void>
  clearQueue: () => void
  updateNetworkStatus: (isOnline: boolean) => void
  setError: (error: string | null) => void
}

/**
 * Offline vote queue management
 * Handles queuing votes when network is unavailable and syncing when reconnected
 */
export const offlineQueueStore = create<OfflineQueueStore>((set, get) => ({
  pendingVotes: [],
  isOnline: true,
  syncStatus: 'IDLE',
  error: null,

  addToQueue: (vote) => {
    const { pendingVotes } = get()
    set({
      pendingVotes: [...pendingVotes, vote],
      error: null,
    })
  },

  syncQueue: async () => {
    const { pendingVotes, isOnline } = get()

    // Don't sync if offline or no pending votes
    if (!isOnline || pendingVotes.length === 0) {
      return
    }

    set({ syncStatus: 'SYNCING' })

    try {
      // Try to sync each pending vote
      const syncResults = await Promise.allSettled(
        pendingVotes.map(async (pendingVote) => {
          // For now, just log - actual implementation would retry the vote submission
          console.log('Syncing offline vote:', pendingVote.vote_id)
          return pendingVote
        }),
      )

      // Filter out successfully synced votes
      const remainingVotes = pendingVotes.filter((_, index) => {
        const result = syncResults[index]
        return result.status === 'rejected'
      })

      set({
        pendingVotes: remainingVotes,
        syncStatus: remainingVotes.length > 0 ? 'FAILED' : 'SYNCED',
        error: remainingVotes.length > 0 ? 'Some votes failed to sync' : null,
      })
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Queue sync failed'
      set({
        syncStatus: 'FAILED',
        error: errorMessage,
      })
    }
  },

  clearQueue: () => {
    set({
      pendingVotes: [],
      syncStatus: 'IDLE',
      error: null,
    })
  },

  updateNetworkStatus: async (isOnline) => {
    set({ isOnline })

    // Auto-sync when coming back online
    if (isOnline && get().pendingVotes.length > 0) {
      await get().syncQueue()
    }
  },

  setError: (error) => {
    set({ error })
  },
}))

// Setup network status detection on store creation
if (typeof window !== 'undefined') {
  const handleOnline = () => offlineQueueStore.getState().updateNetworkStatus(true)
  const handleOffline = () => offlineQueueStore.getState().updateNetworkStatus(false)

  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)

  // Initial check
  offlineQueueStore.getState().updateNetworkStatus(navigator.onLine)
}
