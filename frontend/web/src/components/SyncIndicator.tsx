import React from 'react'
import { useNetworkStatus } from '@/hooks/useNetworkStatus'
import { useOfflineQueue } from '@/hooks/useOfflineQueue'

/**
 * Network status and sync indicator component
 * Shows current connection status and offline queue sync progress
 */
export const SyncIndicator: React.FC = () => {
  const { isOnline, connectionSpeed } = useNetworkStatus()
  const { pendingVotes, syncStatus } = useOfflineQueue()

  const hasPendingVotes = pendingVotes.length > 0
  const isSyncing = syncStatus === 'SYNCING'

  if (isOnline && !hasPendingVotes) {
    // Don't show indicator when online and no pending votes
    return null
  }

  return (
    <div
      className={`fixed top-4 left-4 z-40 flex items-center gap-2 rounded-full border px-4 py-3 text-sm font-semibold shadow-[0_18px_45px_rgba(2,6,23,0.35)] backdrop-blur-2xl transition-all duration-300 ${
        isOnline
          ? hasPendingVotes
            ? 'bg-amber-500/15 text-amber-100 border-amber-300/20'
            : 'hidden'
          : connectionSpeed === 'slow'
            ? 'bg-yellow-500/15 text-yellow-100 border-yellow-300/20'
            : 'bg-rose-500/15 text-rose-100 border-rose-300/20'
      }`}
      role="status"
      aria-live="polite"
    >
      {isOnline ? (
        <>
          {isSyncing ? (
            <>
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-300 animate-pulse" />
              <span>Syncing {hasPendingVotes ? `${pendingVotes.length} vote(s)` : ''}</span>
            </>
          ) : (
            <>
              <span className="text-emerald-300">✓</span>
              <span>Online - {hasPendingVotes ? `${pendingVotes.length} vote(s) queued` : 'Connected'}</span>
            </>
          )}
        </>
      ) : (
        <>
          <span className="text-rose-300">◆</span>
          <span>
            {connectionSpeed === 'slow' ? 'Slow connection' : 'Offline'}
            {hasPendingVotes ? ` - ${pendingVotes.length} vote(s) queued` : ''}
          </span>
        </>
      )}
    </div>
  )
}
