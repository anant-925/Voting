import {
  AuthRequest,
  AuthResponse,
  VoteRequest,
  VoteResponse,
  ReceiptVerification,
} from '@/shared/types'
import { computeSHA256 } from './crypto'

// Mock storage for pending votes (in production, persisted to IndexedDB)
const mockVoteStorage = new Map<string, VoteRequest>()

class MockApiClient {
  /** Simulate auth verification with delays */
  async authenticateVoter(request: AuthRequest): Promise<AuthResponse> {

    // Simulate network latency (100-200ms)
    await this.delay(100 + Math.random() * 100)

    // Validate mock voter (any EPIC starting with VP is valid)
    if (!request.blinded_identity_token) {
      console.error('❌ MockAPI: Missing blinded_identity_token')
      return {
        status: 'REJECTED',
        message: 'Invalid request: missing blinded identity token',
      }
    }

    // Generate mock blind signature
    const mockBlindSignature = this.generateMockSignature(request.blinded_identity_token)
    const nonce = this.generateMockNonce()

    const response: AuthResponse = {
      status: 'VERIFIED',
      blind_signature_blinded: mockBlindSignature,
      nonce: nonce,
    }


    return response
  }

  /** Simulate vote submission */
  async submitVote(request: VoteRequest): Promise<VoteResponse> {
    // Simulate network latency (150-300ms)
    await this.delay(150 + Math.random() * 150)

    // Validate request (blind_signature may be empty in mock/dev mode — real HSM signs it in production)
    if (!request.vote_encrypted || !request.nonce) {
      throw {
        code: 'INVALID_REQUEST',
        message: 'Missing required fields for vote submission',
      }
    }

    // Check for duplicate
    const voteHashBytes = computeSHA256(request.vote_encrypted + request.nonce)
    const voteHash = Array.from(voteHashBytes).map(b => b.toString(16).padStart(2, '0')).join('')

    if (mockVoteStorage.has(voteHash)) {
      // Simulate duplicate detection
      throw {
        code: 'DUPLICATE_VOTE',
        message: 'Vote signature already exists. Duplicate vote rejected.',
      }
    }

   // Store mock vote
    mockVoteStorage.set(voteHash, request)

    return {
      status: 'RECORDED',
      vote_id: this.generateMockUUID(),
      receipt_id: voteHash.substring(0, 40),
    }
  }

  /** Simulate receipt verification (post-election) */
  async verifyReceipt(receiptId: string, receiptPin?: string): Promise<ReceiptVerification> {
    // Simulate network latency
    await this.delay(50 + Math.random() * 50)

    // Check if receipt exists in mock storage
    const found = Array.from(mockVoteStorage.values()).some((vote) => {
      const voteHashBytes = computeSHA256(vote.vote_encrypted + vote.nonce)
      const voteHash = Array.from(voteHashBytes).map(b => b.toString(16).padStart(2, '0')).join('')
      return voteHash.substring(0, 40) === receiptId && (vote.receipt_pin || "") === (receiptPin || "")
    })

    return {
      found,
      counted: false,
      message: found ? 'Demo receipt found. No tally is available.' : 'Demo receipt not found.',
    }

  }

  // Helper functions
  private generateMockSignature(blinded: string): string {
    // Generate a fake base64 signature
    const hash = computeSHA256(blinded + Date.now().toString())
    return btoa(String.fromCharCode(...hash))
  }

  private generateMockNonce(): string {
    const nonce = new Uint8Array(12)
    crypto.getRandomValues(nonce)
    return btoa(String.fromCharCode(...nonce))
  }

  private generateMockUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0
      const v = c === 'x' ? r : (r & 0x3) | 0x8
      return v.toString(16)
    })
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }
}

export const mockApiClient = new MockApiClient()
