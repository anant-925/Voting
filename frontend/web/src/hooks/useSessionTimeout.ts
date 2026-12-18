import { useEffect, useRef } from 'react'
import { useToast } from '@/components/ToastContext'
import { useSession } from '@/stores/sessionStore'
import { useNavigate } from 'react-router-dom'

/**
 * Hook for handling session timeouts with user warnings
 * Shows a warning and provides option to extend session
 */
export function useSessionTimeout() {
  const { isWarning, isExpired, updateActivity, extendSession, invalidateSession } = useSession()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const warningShownRef = useRef(false)
  const expiredHandledRef = useRef(false)

  // Show warning when session enters idle state
  useEffect(() => {
    if (isWarning && !warningShownRef.current) {
      warningShownRef.current = true
      addToast('Your session will expire in 1 minute. Please confirm to continue.', 'warning', 60000)
    }

    if (!isWarning) {
      warningShownRef.current = false
    }
  }, [isWarning, addToast])

  // Handle session expiration
  useEffect(() => {
    if (isExpired && !expiredHandledRef.current) {
      expiredHandledRef.current = true
      addToast('Your session has expired. Please log in again.', 'error')
      invalidateSession()
      setTimeout(() => {
        navigate('/login', { replace: true })
      }, 1000)
    }
  }, [isExpired, navigate, addToast, invalidateSession])

  // Update activity on user interactions
  useEffect(() => {
    const handleUserActivity = () => {
      updateActivity()
    }

    // Track various user interactions
    document.addEventListener('mousedown', handleUserActivity)
    document.addEventListener('keydown', handleUserActivity)
    document.addEventListener('click', handleUserActivity)
    document.addEventListener('touchstart', handleUserActivity)

    return () => {
      document.removeEventListener('mousedown', handleUserActivity)
      document.removeEventListener('keydown', handleUserActivity)
      document.removeEventListener('click', handleUserActivity)
      document.removeEventListener('touchstart', handleUserActivity)
    }
  }, [updateActivity])

  // Provide functions to components
  return {
    isWarning,
    isExpired,
    extendSession,
  }
}
