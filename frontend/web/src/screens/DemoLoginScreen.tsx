import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { voterAuthStore } from '@/stores/voterAuthStore'
import { voteStore } from '@/stores/voteStore'
import { MOCK_API_MODE } from '@/shared/constants'

export function LoginScreen() {
  const [profile, select] = useState(1)
  const { authenticateVoter, clearAuth, status, error } = voterAuthStore()
  const navigate = useNavigate()
  async function start() {
    clearAuth()
    voteStore.getState().resetVote()
    await authenticateVoter({
      epicNumber: 'VID' + String(profile).padStart(3, '0'),
      photoHash: 'photo_hash_' + profile,
      biometricHash: 'synthetic',
      livenessScore: 1,
      kioskId: '00000000-0000-4000-8000-000000000001',
    })
    if (voterAuthStore.getState().status === 'VERIFIED') navigate('/ballot', { replace: true })
  }
  return <main className="mx-auto max-w-lg my-16 bg-white text-slate-900 rounded-xl p-8 space-y-5 shadow">
    <h1 className="text-2xl font-bold">Choose a fictional voter</h1>
    <p>{MOCK_API_MODE ? 'Browser simulation. Records disappear on reload.' : 'Local server demo. Each profile can record one ballot per database.'}</p>
    <select aria-label="Test profile" className="w-full p-3 border rounded" disabled={status === 'VERIFYING'} value={profile} onChange={e => select(Number(e.target.value))}>
      {Array.from({ length: 10 }, (_, i) => <option key={i} value={i+1}>Test voter {i+1}</option>)}
    </select>
    <button className="w-full bg-blue-800 text-white rounded p-3" disabled={status === 'VERIFYING'} onClick={start}>Open demo ballot</button>
    {error && <p role="alert">{error}</p>}
  </main>
}
