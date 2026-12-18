import { create } from 'zustand'
import { submitVote } from '@/services/api'
import { VoteRequest } from '@/shared/types'

export type SyncStatus = 'IDLE' | 'SYNCING' | 'SYNCED' | 'FAILED'

export interface PendingVoteData extends VoteRequest {
  vote_id: string
  retry_count: number
}

interface OfflineQueueStore {
  pendingVotes: PendingVoteData[]
  isOnline: boolean
  syncStatus: SyncStatus
  error: string | null

  addToQueue: (vote: PendingVoteData) => void
  syncQueue: () => Promise<void>
  clearQueue: () => void
  updateNetworkStatus: (isOnline: boolean) => void
  setError: (error: string | null) => void
  removeFromQueue: (voteId: string) => void
}

const MAX_RETRIES = 3
const RETRY_DELAY_MS = 1000

/**
 * Offline vote queue management with retry logic
 */
export const offlineQueueStore = create<OfflineQueueStore>((set, get) => ({
  pendingVotes: [],
  isOnline: navigator.onLine,
  syncStatus: 'IDLE',
  error: null,

  addToQueue: (vote) => {
    const { pendingVotes } = get()
    set({
      pendingVotes: [...pendingVotes, { ...vote, retry_count: 0 }],
      error: null,
    })
  },

  syncQueue: async () => {
    const { pendingVotes, isOnline } = get()
    if (!isOnline || pendingVotes.length === 0) {
      return
    }

    set({ syncStatus: 'SYNCING' })
    const originalVotes = [...pendingVotes]
    let failedVotes = []

    // Process each vote in queue
    for (const vote of originalVotes) {
      try {
        // Prepare vote request (exclude retry_count and vote_id from submission)
        const voteRequest: VoteRequest = {
          vote_encrypted: vote.vote_encrypted,
          nonce: vote.nonce,
          blind_signature: vote.blind_signature,
          kiosk_id: vote.kiosk_id,
          timestamp_cast: vote.timestamp_cast,
          receipt_pin: vote.receipt_pin,
        }

        // Submit vote to backend
        await submitVote(voteRequest)

        // Success - remove from queue
        get().removeFromQueue(vote.vote_id)
      } catch (err) {
        // Failure - increment retry count
        const retryCount = vote.retry_count + 1

        if (retryCount >= MAX_RETRIES) {
          // Max retries exceeded - remove from queue (hard fail)
          get().removeFromQueue(vote.vote_id)
          console.warn(`Vote ${vote.vote_id} failed after ${MAX_RETRIES} retries, removing from queue`)
        } else {
          // Update retry count
          const updatedVote = { ...vote, retry_count: retryCount }
          set({
            pendingVotes: get().pendingVotes.map((v) =>
              v.vote_id === vote.vote_id ? updatedVote : v
            ),
          })
          failedVotes.push(vote.vote_id)
        }
      }

      // Small delay between submissions to avoid overwhelming server
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
    }

    // Update sync status
    const { pendingVotes: remainingVotes } = get()
    if (remainingVotes.length === 0) {
      set({ syncStatus: 'SYNCED', error: null })
    } else if (failedVotes.length > 0) {
      set({
        syncStatus: 'FAILED',
        error: `${failedVotes.length} vote(s) pending retry`,
      })
    } else {
      set({ syncStatus: 'IDLE' })
    }
  },

  clearQueue: () => {
    set({ pendingVotes: [], syncStatus: 'IDLE', error: null })
  },

  updateNetworkStatus: async (isOnline) => {
    set({ isOnline })
    if (isOnline && get().pendingVotes.length > 0) {
      await get().syncQueue()
    }
  },

  setError: (error) => {
    set({ error })
  },

  removeFromQueue: (voteId) => {
    set({
      pendingVotes: get().pendingVotes.filter((v) => v.vote_id !== voteId),
    })
  },
}))

// Setup network event listeners
if (typeof window !== 'undefined') {
  const handleOnline = () => offlineQueueStore.getState().updateNetworkStatus(true)
  const handleOffline = () => offlineQueueStore.getState().updateNetworkStatus(false)
  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)
}
