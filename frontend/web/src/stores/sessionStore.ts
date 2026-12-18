import { create } from 'zustand'

export type SessionStatus = 'ACTIVE' | 'IDLE_WARNING' | 'EXPIRED'

interface SessionStore {
  sessionId: string
  status: SessionStatus
  lastActivity: number
  csrfToken: string
  inactivityTimeoutMs: number
  warningTimeoutMs: number

  // Actions
  initializeSession: () => void
  updateActivity: () => void
  extendSession: () => void
  invalidateSession: () => void
  generateCSRFToken: () => string
  getCSRFToken: () => string
}

/**
 * Session management store
 * Handles user session lifecycle, timeouts, and CSRF tokens
 */
export const sessionStore = create<SessionStore>((set, get) => ({
  sessionId: '',
  status: 'ACTIVE',
  lastActivity: Date.now(),
  csrfToken: '',
  inactivityTimeoutMs: 5 * 60 * 1000, // 5 minutes
  warningTimeoutMs: 4 * 60 * 1000, // 4 minutes (1 minute warning)

  // Initialize session with unique ID and CSRF token
  initializeSession: () => {
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    const csrfToken = generateRandomToken()

    set({
      sessionId,
      csrfToken,
      lastActivity: Date.now(),
      status: 'ACTIVE',
    })

    // Start session timeout monitor
    monitorSessionTimeout(get)
  },

  // Update last activity time (called on user interactions)
  updateActivity: () => {
    const { status } = get()
    if (status !== 'EXPIRED') {
      set({ lastActivity: Date.now(), status: 'ACTIVE' })
    }
  },

  // Extend the session (user clicks "stay logged in")
  extendSession: () => {
    set({ lastActivity: Date.now(), status: 'ACTIVE' })
  },

  // Invalidate session (logout, timeout, etc)
  invalidateSession: () => {
    set({
      sessionId: '',
      csrfToken: '',
      status: 'EXPIRED',
    })
  },

  // Generate a new CSRF token
  generateCSRFToken: () => {
    const token = generateRandomToken()
    set({ csrfToken: token })
    return token
  },

  // Get current CSRF token
  getCSRFToken: () => {
    const { csrfToken } = get()
    if (!csrfToken) {
      return get().generateCSRFToken()
    }
    return csrfToken
  },
}))

/**
 * Monitor session for inactivity timeout
 */
function monitorSessionTimeout(getState: () => SessionStore) {
  const checkTimeout = setInterval(() => {
    const state = getState()
    const now = Date.now()
    const timeSinceLastActivity = now - state.lastActivity
    const { inactivityTimeoutMs, warningTimeoutMs, status } = state

    if (status === 'EXPIRED') {
      clearInterval(checkTimeout)
      return
    }

    // Session expired
    if (timeSinceLastActivity >= inactivityTimeoutMs) {
      getState().invalidateSession()
      clearInterval(checkTimeout)
      return
    }

    // Show warning at 4 minutes (1 minute before timeout)
    if (timeSinceLastActivity >= warningTimeoutMs && status !== 'IDLE_WARNING') {
      sessionStore.setState({ status: 'IDLE_WARNING' })
    }

    // Reset warning if user becomes active
    if (timeSinceLastActivity < warningTimeoutMs && status === 'IDLE_WARNING') {
      sessionStore.setState({ status: 'ACTIVE' })
    }
  }, 1000) // Check every second

  // Cleanup on unmount or session end
  return () => clearInterval(checkTimeout)
}

/**
 * Generate a cryptographically secure random token
 */
function generateRandomToken(): string {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(randomBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * Hook for using session in components
 */
export function useSession() {
  const state = sessionStore()
  return {
    sessionId: state.sessionId,
    status: state.status,
    isActive: state.status === 'ACTIVE',
    isWarning: state.status === 'IDLE_WARNING',
    isExpired: state.status === 'EXPIRED',
    csrfToken: state.getCSRFToken(),
    updateActivity: state.updateActivity,
    extendSession: state.extendSession,
    invalidateSession: state.invalidateSession,
  }
}
