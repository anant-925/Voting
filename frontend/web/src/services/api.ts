import axios, { AxiosError, AxiosInstance, AxiosResponse } from 'axios'
import {
  AuthRequest,
  AuthResponse,
  VoteRequest,
  VoteResponse,
  ReceiptVerification,
  ApiError,
} from '@/shared/types'
import { API_ENDPOINT, API_TIMEOUT, RETRY_ATTEMPTS, MOCK_API_MODE } from '@/shared/constants'
import { mockApiClient } from './mockApi'

// Create Axios instance
const axiosInstance: AxiosInstance = axios.create({
  baseURL: API_ENDPOINT,
  timeout: API_TIMEOUT,
  headers: {
    'Content-Type': 'application/json',

  },
})

// Request interceptor for adding auth/tracing
axiosInstance.interceptors.request.use(
  (config) => {
    // Add request ID for tracing
    config.headers['X-Request-ID'] = `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`

    // Add CSRF token from session store (Phase A: Session Security)
    try {
      const { sessionStore } = require('@/stores/sessionStore')
      const csrfToken = sessionStore.getState().getCSRFToken()
      if (csrfToken) {
        config.headers['X-CSRF-Token'] = csrfToken
      }
    } catch (err) {
      // Session store not available yet, continue without CSRF token
    }

    return config
  },
  (error) => Promise.reject(error)
)

// Response interceptor for error handling
axiosInstance.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    // Handle network errors (offline)
    if (!error.response) {
      return Promise.reject({
        code: 'NETWORK_ERROR',
        message: 'Network unavailable. Recording status unknown.',
        offline: true,
      } as ApiError)
    }

    // Handle server errors
    const errorData = error.response.data as Record<string, any>
    return Promise.reject({
      code: error.response.status.toString(),
      message: errorData?.error || error.message,
      details: errorData,
    } as ApiError)
  }
)

// Retry wrapper for failed requests
async function withRetry<T>(
  fn: () => Promise<AxiosResponse<T>>,
  attempts: number = RETRY_ATTEMPTS
): Promise<T> {
  try {
    const response = await fn()
    return response.data
  } catch (error) {
    if (attempts > 1) {
      // Exponential backoff: 1s, 2s, 4s
      const delay = (RETRY_ATTEMPTS - attempts + 1) * 1000
      await new Promise((resolve) => setTimeout(resolve, delay))
      return withRetry(fn, attempts - 1)
    }
    throw error
  }
}

/** Authenticate voter with blind signature protocol */
export async function authenticateVoter(request: AuthRequest): Promise<AuthResponse> {
  if (MOCK_API_MODE) {
    return mockApiClient.authenticateVoter(request)
  }

  return withRetry(
    () =>
      axiosInstance.post<AuthResponse>('/api/v1/auth/verify', request),
    RETRY_ATTEMPTS
  )
}

/** Submit encrypted vote to backend */
export async function submitVote(request: VoteRequest): Promise<VoteResponse> {
  if (MOCK_API_MODE) {
    return mockApiClient.submitVote(request)
  }

  const { nonce, blind_signature, ...fields } = request
  const requestId = crypto.randomUUID().replace(/-/g, "")
  const send = () => axiosInstance.post<VoteResponse>('/api/v1/votes/submit', {
    ...fields,
    request_id: requestId,
    vote_nonce: nonce,
    blind_signature: blind_signature,
  })
  try {
    return (await send()).data
  } catch (err) {
    const code = (err as ApiError).code
    if (code !== 'NETWORK_ERROR' && !(Number(code) >= 500)) throw err
    // Exact retransmission only. Never encrypt a second ballot on network failure.
    try {
      return (await send()).data
    } catch {
      throw new Error('Recording status unknown. Ask the operator to reconcile before voting again.')
    }
  }
}

/** Verify receipt (post-election) */
export async function verifyReceipt(
  receiptId: string,
  receiptPin?: string
): Promise<ReceiptVerification> {
  if (MOCK_API_MODE) {
    return mockApiClient.verifyReceipt(receiptId, receiptPin)
  }

  return withRetry(
    () =>
      axiosInstance.post<ReceiptVerification>('/api/v1/public/verify-receipt', {
          receipt_id: receiptId,
          receipt_pin: receiptPin || '',
      }),
    RETRY_ATTEMPTS
  )
}

/** Health check endpoint */
export async function healthCheck(): Promise<boolean> {
  if (MOCK_API_MODE) {
    return true
  }

  try {
    await axiosInstance.get('/health/ready', { timeout: 5000 })
    return true
  } catch {
    return false
  }
}

export default axiosInstance
