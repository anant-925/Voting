import { useEffect, useState, useCallback } from 'react'
import { healthCheck } from '@/services/api'
import { offlineQueueStore } from '@/stores/offlineQueueStore'

interface NetworkStatus {
  isOnline: boolean
  connectionSpeed: 'fast' | 'slow' | 'offline'
  isChecking: boolean
}

/**
 * Hook for monitoring network connectivity and quality
 * Periodically checks backend health and updates offline queue state
 */
export function useNetworkStatus(): NetworkStatus {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [connectionSpeed, setConnectionSpeed] = useState<'fast' | 'slow' | 'offline'>('fast')
  const [isChecking, setIsChecking] = useState(false)

  // Update offline queue when network status changes
  const updateOfflineQueue = useCallback(async (online: boolean) => {
    await offlineQueueStore.getState().updateNetworkStatus(online)
  }, [])

  // Periodic health check (every 5 seconds when offline, every 30 seconds when online)
  useEffect(() => {
    const checkHealth = async () => {
      if (!navigator.onLine) {
        setIsOnline(false)
        setConnectionSpeed('offline')
        return
      }

      setIsChecking(true)
      try {
        const healthy = await healthCheck()
        setIsOnline(healthy)
        setConnectionSpeed(healthy ? 'fast' : 'slow')

        if (!healthy) {
          await updateOfflineQueue(false)
        } else if (!isOnline) {
          await updateOfflineQueue(true)
        }
      } catch (error) {
        setIsOnline(false)
        setConnectionSpeed('slow')
        await updateOfflineQueue(false)
      } finally {
        setIsChecking(false)
      }
    }

    const interval = setInterval(
      checkHealth,
      isOnline ? 30000 : 5000 // Check more frequently when offline
    )

    return () => clearInterval(interval)
  }, [isOnline, updateOfflineQueue])

  // Listen for browser online/offline events
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      setConnectionSpeed('fast')
      updateOfflineQueue(true)
    }

    const handleOffline = () => {
      setIsOnline(false)
      setConnectionSpeed('offline')
      updateOfflineQueue(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [updateOfflineQueue])

  return {
    isOnline,
    connectionSpeed,
    isChecking,
  }
}
