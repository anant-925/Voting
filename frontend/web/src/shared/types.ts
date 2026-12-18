/** Authentication Types */
export interface AuthRequest {
  aadhaar_vid: string
  photo_hash: string
  biometric_hash: string
  liveness_score: number
  blinded_identity_token: string
  kiosk_id: string
  timestamp: string
}

export interface AuthResponse {
  status: 'VERIFIED' | 'REJECTED' | 'FLAGGED'
  blind_signature_blinded?: string
  nonce?: string
  message?: string
  error_message?: string // backend field alias
}

export interface BlindRequest {
  originalMessage: Uint8Array
  blindedMessage: Uint8Array
  blindingFactor: bigint
}

export interface BlindSignatureResult {
  blindedSignature: Uint8Array
  blindingFactor: bigint
  unblind: (blindedSignature: Uint8Array) => Uint8Array
}

/** Vote Types */
export interface VoteRequest {
  vote_encrypted: string // base64
  nonce: string // base64
  blind_signature: string // base64
  kiosk_id: string
  timestamp_cast: string // RFC3339
  receipt_pin?: string
}

export interface VoteResponse {
  status: 'RECORDED'
  vote_id: string
  receipt_id: string
  block_hash?: string
}

export interface EncryptedVote {
  ciphertext: string // base64
  nonce: string // base64
}

export interface VoteData {
  constituency_id: number
  candidate_id: number
  timestamp: string
}

/** Receipt Types */
export interface Receipt {
  receipt_id: string
  vote_id: string
  timestamp: string
  kiosk_id: string
  pin?: string
}

export interface ReceiptVerification {
  found: boolean
  counted?: boolean
  message?: string
}

/** Voter Types */
export interface Voter {
  voter_id: string
  epic_number: string
  booth_id: string
  status: 'ACTIVE' | 'DECEASED' | 'DISPUTED'
  age_group?: string
  photo_hash?: string
}

export interface VoterAuthState {
  voter: Voter | null
  blindSignature: Uint8Array | null
  blindingFactor: bigint | null
  status: 'IDLE' | 'VERIFYING' | 'VERIFIED' | 'REJECTED' | 'FLAGGED'
  error?: string
}

/** Candidate & Voting Types */
export interface Candidate {
  id: number
  name: string
  party: string
  logo_url?: string
  symbol?: string
}

export interface Constituency {
  id: number
  name: string
  state: string
  candidates: Candidate[]
}

export interface Booth {
  id: string
  name: string
  location: string
  constituency_id: number
}

/** Offline Queue Types */
export interface PendingVote {
  vote_id: string
  vote_encrypted: string
  nonce: string
  blind_signature: string
  timestamp_created: string
  status: 'pending' | 'submitted' | 'failed'
  error?: string
}

/** API Error Types */
export interface ApiError {
  code: string
  message: string
  details?: Record<string, any>
}

/** Session Types */
export interface VotingSession {
  voter_id: string
  blind_signature: Uint8Array
  timestamp_start: Date
  timestamp_expires: Date
  blinding_factor?: bigint
}
