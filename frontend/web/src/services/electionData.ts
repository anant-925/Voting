import axios from 'axios'
import { Candidate, Constituency } from '@/shared/types'
import { API_ENDPOINT, MOCK_API_MODE } from '@/shared/constants'

const CONSTITUENCY_ID = 1
const BOOTH_ID = import.meta.env.VITE_BOOTH_ID || 'B001'

const MOCK_CANDIDATES: Candidate[] = [
  { id: 1, name: 'Raj Kumar',    party: 'INC', symbol: '✋' },
  { id: 2, name: 'Priya Sharma', party: 'BJP', symbol: '🌸' },
  { id: 3, name: 'Ahmed Hassan', party: 'DMK', symbol: '⭐' },
  { id: 4, name: 'Deepak Gupta', party: 'AAP', symbol: '🧹' },
]

const MOCK_CONSTITUENCY: Constituency = {
  id: 1,
  name: 'New Delhi',
  state: 'Delhi',
  candidates: MOCK_CANDIDATES,
}

// ── CACHE (session-level) ─────────────────────────────────────────────────────

export async function fetchCandidates(id = CONSTITUENCY_ID): Promise<Candidate[]> {
  if (MOCK_API_MODE) return MOCK_CANDIDATES
  const { data } = await axios.get(API_ENDPOINT + '/election/candidates', {
    params: { constituency_id: id }, timeout: 10000,
  })
  if (!Array.isArray(data.candidates) || data.candidates.length < 2 ||
      data.candidates.some((c: Candidate, i: number) => c.id !== i + 1 || !c.name)) throw Error('Invalid ballot')
  return data.candidates
}

export async function fetchConstituency(id = CONSTITUENCY_ID): Promise<Constituency> {
  if (MOCK_API_MODE) return MOCK_CONSTITUENCY
  const { data } = await axios.get(API_ENDPOINT + '/election/constituency', {
    params: { id }, timeout: 10000,
  })
  if (data.id !== id || !data.name) throw Error('Invalid constituency')
  return data
}

export { CONSTITUENCY_ID, BOOTH_ID }
