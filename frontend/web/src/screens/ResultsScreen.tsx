import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { API_ENDPOINT, MOCK_API_MODE } from '@/shared/constants'

interface TallyEntry {
  candidate_id: number
  candidate_name: string
  party: string
  symbol: string
  vote_count: number
}

interface TallyData {
  constituency_id: number
  constituency_name: string
  total_votes_cast: number
  total_eligible: number
  turnout_percent: number
  tally: TallyEntry[]
  status: 'COUNTING' | 'DECLARED' | 'PENDING'
}

// Mock data for standalone display / offline fallback
const MOCK_TALLY: TallyData = {
  constituency_id: 1,
  constituency_name: 'New Delhi',
  total_votes_cast: 156672,
  total_eligible: 250000,
  turnout_percent: 62.67,
  status: 'COUNTING',
  tally: [
    { candidate_id: 1, candidate_name: 'Raj Kumar', party: 'INC', symbol: '✋', vote_count: 58234 },
    { candidate_id: 2, candidate_name: 'Priya Sharma', party: 'BJP', symbol: '🌸', vote_count: 47891 },
    { candidate_id: 3, candidate_name: 'Ahmed Hassan', party: 'DMK', symbol: '⭐', vote_count: 31102 },
    { candidate_id: 4, candidate_name: 'Deepak Gupta', party: 'AAP', symbol: '🧹', vote_count: 19445 },
  ],
}

const STATUS_CONFIG = {
  COUNTING:  { label: 'Sample data', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.3)' },
  DECLARED:  { label: 'Result Declared', color: '#10b981', bg: 'rgba(16,185,129,0.1)', border: 'rgba(16,185,129,0.3)' },
  PENDING:   { label: 'Pending', color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', border: 'rgba(148,163,184,0.2)' },
}

export const ResultsScreen: React.FC = () => {
  const navigate = useNavigate()
  const [tally, setTally] = useState<TallyData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date())
  const [autoRefresh, setAutoRefresh] = useState(true)

  const loadTally = async () => {
    try {
      if (MOCK_API_MODE) {
        setTally(MOCK_TALLY)
      } else {
        const apiEndpoint = API_ENDPOINT
        const res = await fetch(`${apiEndpoint}/election/tally?constituency_id=1`, { signal: AbortSignal.timeout(8000) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data: TallyData = await res.json()
        setTally(data)
      }
      setLastUpdated(new Date())
      setError(null)
    } catch (err) {
      setTally(null)
      setError('No verified tally is available.')
    } finally {
      setLoading(false)
    }
  }

  // Initial load
  useEffect(() => {
    loadTally()
  }, [])

  // Auto-refresh every 30s while COUNTING
  useEffect(() => {
    if (!autoRefresh || tally?.status !== 'COUNTING') return
    const interval = setInterval(loadTally, 30_000)
    return () => clearInterval(interval)
  }, [autoRefresh, tally?.status])

  const maxVotes = tally ? Math.max(...tally.tally.map(t => t.vote_count)) : 1
  const statusCfg = STATUS_CONFIG[tally?.status ?? 'PENDING']

  return (
    <ErrorBoundary>
      <div className="min-h-screen px-4 py-10 md:px-10"
        style={{ background: 'linear-gradient(135deg,#0f172a 0%,#1e1b4b 50%,#0f172a 100%)' }}>
        <div className="mx-auto max-w-4xl space-y-8">

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate('/')}
                className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition-colors"
                aria-label="Back to home"
              >
                ←
              </button>
              <div>
                <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">Election Results</h1>
                <p className="text-slate-400 text-sm">Simulation only. Sample figures are unrelated to recorded ballots.</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {/* Status badge */}
              {tally && (
                <span className="inline-flex items-center gap-2 text-xs font-bold px-3 py-2 rounded-full border"
                  style={{ background: statusCfg.bg, borderColor: statusCfg.border, color: statusCfg.color }}>
                  <span className={`w-1.5 h-1.5 rounded-full ${tally.status === 'COUNTING' ? 'animate-pulse' : ''}`}
                    style={{ background: statusCfg.color }} />
                  {statusCfg.label}
                </span>
              )}
              <button
                onClick={() => { setLoading(true); loadTally() }}
                disabled={loading}
                className="inline-flex items-center gap-2 text-xs font-bold px-3 py-2 rounded-full border border-white/20 text-white/70 hover:text-white hover:bg-white/10 transition-all disabled:opacity-50"
                aria-label="Refresh results"
              >
                <svg className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Refresh
              </button>
            </div>
          </div>

          {/* Error notice */}
          {error && (
            <div className="py-3 px-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-sm font-medium">
              ⚠ {error}
            </div>
          )}

          {/* Summary Cards */}
          {tally && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total Votes', value: tally.total_votes_cast.toLocaleString('en-IN') },
                { label: 'Eligible Voters', value: tally.total_eligible.toLocaleString('en-IN') },
                { label: 'Voter Turnout', value: `${tally.turnout_percent.toFixed(2)}%` },
                { label: 'Constituency', value: tally.constituency_name },
              ].map(card => (
                <div key={card.label}
                  className="p-5 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm text-center">
                  <p className="text-xl md:text-2xl font-black text-white mb-1 truncate">{card.value}</p>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">{card.label}</p>
                </div>
              ))}
            </div>
          )}

          {/* Candidate Tally */}
          <div className="rounded-3xl border border-white/10 bg-white/5 backdrop-blur-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
              <h2 className="font-bold text-white">Candidate Results</h2>
              <p className="text-xs text-slate-500">
                Updated {lastUpdated.toLocaleTimeString()}
                {autoRefresh && tally?.status === 'COUNTING' && ' · Auto-refreshing'}
              </p>
            </div>

            {loading && !tally ? (
              <div className="p-8 space-y-4">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="h-16 rounded-2xl bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="p-4 space-y-3">
                {tally?.tally
                  .slice()
                  .sort((a, b) => b.vote_count - a.vote_count)
                  .map((entry, rank) => {
                    const pct = (entry.vote_count / (tally.total_votes_cast || 1)) * 100
                    const barPct = (entry.vote_count / maxVotes) * 100
                    const isLeading = rank === 0
                    return (
                      <div
                        key={entry.candidate_id}
                        className={`p-4 md:p-5 rounded-2xl border transition-all ${
                          isLeading
                            ? 'border-indigo-500/40 bg-indigo-500/10'
                            : 'border-white/10 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-4 mb-3">
                          {/* Rank */}
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                            isLeading ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/30' : 'bg-white/10 text-slate-400'
                          }`}>
                            {rank + 1}
                          </div>
                          {/* Symbol */}
                          <span className="text-2xl">{entry.symbol}</span>
                          {/* Name + Party */}
                          <div className="flex-1 min-w-0">
                            <p className={`font-bold truncate ${isLeading ? 'text-white' : 'text-slate-200'}`}>
                              {entry.candidate_name}
                              {isLeading && <span className="ml-2 text-xs text-indigo-300 font-bold">LEADING</span>}
                            </p>
                            <p className="text-xs text-slate-400 font-semibold">{entry.party}</p>
                          </div>
                          {/* Vote count */}
                          <div className="text-right shrink-0">
                            <p className={`font-black text-lg ${isLeading ? 'text-indigo-300' : 'text-white'}`}>
                              {entry.vote_count.toLocaleString('en-IN')}
                            </p>
                            <p className="text-xs text-slate-400">{pct.toFixed(1)}%</p>
                          </div>
                        </div>
                        {/* Progress bar */}
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${barPct}%`,
                              background: isLeading
                                ? 'linear-gradient(90deg,#6366f1,#818cf8)'
                                : 'linear-gradient(90deg,#475569,#64748b)',
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
              </div>
            )}
          </div>

          {/* Auto refresh toggle */}
          <div className="flex items-center justify-between px-2">
            <p className="text-sm text-slate-500">
              {tally?.status === 'COUNTING'
                ? 'Results update every 30 seconds while counting is in progress'
                : 'Final results declared'}
            </p>
            <label className="flex items-center gap-2 cursor-pointer">
              <span className="text-xs text-slate-400 font-bold">Auto-refresh</span>
              <button
                role="switch"
                aria-checked={autoRefresh}
                onClick={() => setAutoRefresh(v => !v)}
                className={`relative w-10 h-5 rounded-full transition-colors ${autoRefresh ? 'bg-indigo-500' : 'bg-white/20'}`}
              >
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${autoRefresh ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </button>
            </label>
          </div>

          {/* ZK note */}
          <div className="py-4 px-6 rounded-2xl border border-white/10 bg-white/5 text-center text-xs text-slate-500 leading-relaxed">
            A receipt checks storage only. No official count or inclusion proof is available.
          </div>

        </div>
      </div>
    </ErrorBoundary>
  )
}
