import { Candidate } from './types'

// API Configuration
const demoOrigin = new URL(import.meta.env.VITE_DEMO_API_ORIGIN || 'http://127.0.0.1:8080')
if (demoOrigin.hostname !== '127.0.0.1' || !['http:', 'https:'].includes(demoOrigin.protocol)) {
  throw new Error('Demo API must use loopback')
}
export const API_ENDPOINT = demoOrigin.origin
export const API_TIMEOUT = 30000 // 30 seconds
export const RETRY_ATTEMPTS = 3
export const RETRY_DELAY_MS = 1000

// Kiosk Configuration
export const KIOSK_ID = import.meta.env.VITE_REACT_APP_KIOSK_ID || 'voting-kiosk-01'
export const AUTO_LOGOUT_MS = 5 * 60 * 1000 // 5 minutes
export const RECEIPT_DISPLAY_MS = 5 * 60 * 1000 // 5 minutes
export const CONFIRMATION_TIMEOUT_MS = 30 * 1000 // 30 seconds

// Feature Flags
export const ENABLE_OFFLINE_MODE = import.meta.env.VITE_REACT_APP_OFFLINE_MODE !== 'false'
export const ENABLE_ACCESSIBILITY = import.meta.env.VITE_REACT_APP_ACCESSIBILITY !== 'false'
export const MOCK_API_MODE = import.meta.env.DEV && import.meta.env.VITE_BROWSER_SIMULATION === 'true'

// Voting Parameters
export const LIVENESS_SCORE_THRESHOLD = 0.85
export const PHOTO_MATCH_THRESHOLD = 0.95

// Error Messages
export const ERROR_MESSAGES = {
  NETWORK_ERROR: 'Network error. Please check your connection.',
  TIMEOUT_ERROR: 'Request timed out. Please try again.',
  NOT_ELIGIBLE: 'You are not eligible to vote.',
  DUPLICATE_VOTE: 'You have already voted.',
  FRAUD_FLAGGED: 'Fraud suspected. Contact the election magistrate.',
  SERVER_ERROR: 'Server error. Please try again later.',
  INVALID_EPIC: 'Invalid EPIC number format.',
  DECEASED: 'This registration has been cancelled.',
  DISPUTED: 'This registration is under review.',
}

// Candidate Mock Data (for development)
export const MOCK_CANDIDATES: Candidate[] = [
  { id: 1, name: 'Raj Kumar', party: 'INC', logo_url: 'https://via.placeholder.com/40?text=INC' },
  {
    id: 2,
    name: 'Priya Sharma',
    party: 'BJP',
    logo_url: 'https://via.placeholder.com/40?text=BJP',
  },
  {
    id: 3,
    name: 'Ahmed Hassan',
    party: 'DMK',
    logo_url: 'https://via.placeholder.com/40?text=DMK',
  },
  {
    id: 4,
    name: 'Deepak Gupta',
    party: 'AAP',
    logo_url: 'https://via.placeholder.com/40?text=AAP',
  },
]

// Constituencies (mock data)
export const MOCK_CONSTITUENCIES = [
  { id: 1, name: 'New Delhi', state: 'Delhi', booth_count: 50 },
  { id: 2, name: 'Mumbai South', state: 'Maharashtra', booth_count: 45 },
]
