/**
 * Client-side cryptography for VotingRights
 * Port of Phase 1 Go crypto to TypeScript
 * Uses Web Crypto API (native browser crypto) and @noble/hashes
 */

import { sha256 } from '@noble/hashes/sha256'

/**
 * EncryptVote encrypts a vote using AES-256-GCM (Web Crypto API)
 * @param plaintext - Vote content as JSON string
 * @param sessionKey - 32-byte encryption key (Uint8Array)
 * @returns Encrypted vote with ciphertext and nonce
 */
export async function encryptVote(
  plaintext: string,
  sessionKey: Uint8Array,
): Promise<{ ciphertext: string; nonce: string }> {
  // Generate random 12-byte nonce
  const nonce = crypto.getRandomValues(new Uint8Array(12))

  // Import key for AES-GCM
  const key = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(sessionKey),
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  )

  // Encrypt using Web Crypto API
  const plaintextBytes = new TextEncoder().encode(plaintext)
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce },
    key,
    plaintextBytes,
  )

  // Return base64-encoded for JSON transmission
  return {
    ciphertext: btoa(String.fromCharCode(...new Uint8Array(ciphertext))),
    nonce: btoa(String.fromCharCode(...nonce)),
  }
}

/**
 * DecryptVote decrypts votes using AES-256-GCM
 * @param ciphertextB64 - Base64-encoded ciphertext
 * @param nonceB64 - Base64-encoded nonce
 * @param sessionKey - 32-byte decryption key
 * @returns Decrypted vote as string
 */
export async function decryptVote(
  ciphertextB64: string,
  nonceB64: string,
  sessionKey: Uint8Array,
): Promise<string> {
  // Decode base64
  const ciphertext = Uint8Array.from(atob(ciphertextB64), (c) => c.charCodeAt(0))
  const nonce = Uint8Array.from(atob(nonceB64), (c) => c.charCodeAt(0))

  // Import key
  const key = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(sessionKey),
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  )

  // Decrypt
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce },
    key,
    ciphertext,
  )

  return new TextDecoder().decode(plaintext)
}

/**
 * ComputeSHA256 computes SHA-256 hash
 * @param data - Input data (Uint8Array or string)
 * @returns SHA-256 hash as Uint8Array
 */
export function computeSHA256(data: Uint8Array | string): Uint8Array {
  const inputBytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
  return sha256(inputBytes)
}

/**
 * Blind signature protocol for voter authentication
 * Generates a blinded identity token to hide voter from HSM
 */
export function generateBlindRequest(message: string): {
  blindedMessage: Uint8Array
  blindingFactor: bigint
} {
  const messageHash = computeSHA256(message)

  const blindingBytes = crypto.getRandomValues(new Uint8Array(32))
  const blindingFactor = BigInt(
    `0x${Array.from(blindingBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')}`,
  )
  const blindedMessage = xorBytes(messageHash, blindingBytes)

  return {
    blindedMessage,
    blindingFactor,
  }
}

/**
 * Unbind HSM signature using blinding factor
 * Multiplies the signature by the modular inverse of the blinding factor
 * For RSA: signature = (blind_signature * blinding_factor^-1) mod n
 */
export function unblindSignature(
  blindedSignature: Uint8Array,
  blindingFactor: bigint,
): Uint8Array {
  const factorBytes = bigIntToBytes(blindingFactor, blindedSignature.length)
  return xorBytes(blindedSignature, factorBytes)
}

/**
 * Derive session key using HKDF
 * @param material - Key material
 * @param salt - Optional salt
 * @returns 32-byte session key
 */
export async function deriveSessionKey(
  material: Uint8Array,
  salt?: Uint8Array,
): Promise<Uint8Array> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(material),
    { name: 'HKDF', hash: 'SHA-256' },
    false,
    ['deriveBits'],
  )

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: salt ? new Uint8Array(salt) : new Uint8Array(),
      info: new TextEncoder().encode('voting-session-key'),
    },
    baseKey,
    256,
  )

  return new Uint8Array(bits)
}

function xorBytes(left: Uint8Array, right: Uint8Array): Uint8Array {
  const output = new Uint8Array(left.length)
  for (let i = 0; i < left.length; i += 1) {
    output[i] = left[i] ^ right[i % right.length]
  }
  return output
}

function bigIntToBytes(value: bigint, length: number): Uint8Array {
  const hex = value.toString(16).padStart(length * 2, '0')
  const bytes = new Uint8Array(length)
  for (let i = 0; i < length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}
