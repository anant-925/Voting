import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { voteStore } from '@/stores/voteStore'
import { voterAuthStore } from '@/stores/voterAuthStore'
import { settingsStore } from '@/stores/settingsStore'
import { fetchCandidates, fetchConstituency, CONSTITUENCY_ID } from '@/services/electionData'
import { Candidate, Constituency } from '@/shared/types'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { AccessibilityPanel } from '@/components/AccessibilityPanel'
import { useToast } from '@/components/ToastContext'

export const BallotScreen: React.FC = () => {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const { selectCandidate, selectedCandidate } = voteStore()
  const { voter } = voterAuthStore()
  const { audioEnabled, highContrastMode } = settingsStore()
  const { addToast } = useToast()

  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [constituency, setConstituency] = useState<Constituency | null>(null)
  const [loadingData, setLoadingData] = useState(true)
  const [, setFocusedIndex] = useState(0)
  const [showAccessibility, setShowAccessibility] = useState(false)
  const candidateRefs = useRef<(HTMLButtonElement | null)[]>([])
  const announcementRef = useRef<HTMLDivElement>(null)
  const [progressValue, setProgressValue] = useState(0)

  // Redirect if not authenticated
  useEffect(() => {
    if (!voter) navigate('/login', { replace: true })
  }, [voter, navigate])

  // Load candidates and constituency from the API (or mock fallback)
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const [cands, constit] = await Promise.all([
          fetchCandidates(CONSTITUENCY_ID),
          fetchConstituency(CONSTITUENCY_ID),
        ])
        if (!cancelled) {
          setCandidates(cands)
          setConstituency(constit)
        }
      } catch (err) {
        if (!cancelled) {
          voteStore.getState().resetVote()
          voterAuthStore.getState().clearAuth()
          addToast('Ballot unavailable. Please try again later.', 'error')
        }
      } finally {
        if (!cancelled) setLoadingData(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  // Progress bar animation
  useEffect(() => {
    let frame = 0
    const target = selectedCandidate ? 100 : 50
    const start = performance.now()
    const duration = 600
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - p, 3)
      setProgressValue(Math.round(target * eased))
      if (p < 1) frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [selectedCandidate])

  const handleCandidateSelect = (candidate: Candidate) => {
    selectCandidate(candidate)
    addToast(`${t('ballot_selected')}: ${candidate.name}`, 'success', 2000)
    if (audioEnabled) {
      window.speechSynthesis.speak(
        new SpeechSynthesisUtterance(`Selected ${candidate.name} from ${candidate.party}`)
      )
    }
  }

  const handleProceed = () => {
    if (selectedCandidate) navigate('/review')
    else addToast(t('ballot_select_hint'), 'error')
  }

  const handleKeyDown = (e: React.KeyboardEvent, candidate: Candidate, index: number) => {
    switch (e.key) {
      case ' ':
      case 'Enter':
        e.preventDefault()
        handleCandidateSelect(candidate)
        break
      case 'ArrowRight':
      case 'ArrowDown':
        e.preventDefault()
        const next = (index + 1) % candidates.length
        setFocusedIndex(next)
        candidateRefs.current[next]?.focus()
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        e.preventDefault()
        const prev = (index - 1 + candidates.length) % candidates.length
        setFocusedIndex(prev)
        candidateRefs.current[prev]?.focus()
        break
    }
  }

  if (!voter) return null

  const constituencyName = constituency?.name || '...'

  return (
    <ErrorBoundary>
      <div className="min-h-[calc(100vh-64px)] px-4 py-8 md:px-8">
        <div className="mx-auto max-w-6xl space-y-8 animate-slide-up">

          {/* Live announcement region */}
          <div ref={announcementRef} role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {selectedCandidate && `${t('ballot_selected')}: ${selectedCandidate.name} — ${selectedCandidate.party}`}
          </div>

          {/* ── HEADER ── */}
          <div className="hero-panel">
            <div className="absolute inset-0 overflow-hidden rounded-[2.5rem]">
              <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-indigo-100/60 blur-3xl" />
              <div className="absolute -bottom-16 -left-16 w-56 h-56 rounded-full bg-violet-100/50 blur-2xl" />
            </div>

            <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              <div className="space-y-3">
                <div className="status-chip-success">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  {t('ballot_subtitle')} {constituencyName}
                </div>
                <h1 className="text-3xl md:text-4xl font-black text-slate-800 tracking-tight">
                  {t('ballot_title')}
                </h1>
                <p className="text-slate-500 text-sm max-w-md">{t('ballot_instruction')}</p>
              </div>

              <div className="glass-panel p-5 min-w-[220px]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{t('ballot_progress')}</span>
                  <span className="text-xs font-bold text-indigo-600">{progressValue}%</span>
                </div>
                <div className="progress-track mb-4">
                  <div className="progress-fill" style={{ width: `${progressValue}%` }} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-slate-50 rounded-xl p-3 text-center border border-slate-100">
                    <p className="text-xl font-black text-slate-800">
                      {loadingData ? '...' : candidates.length}
                    </p>
                    <p className="text-xs text-slate-400 font-medium mt-0.5">{t('ballot_candidates')}</p>
                  </div>
                  <div className={`rounded-xl p-3 text-center border transition-all duration-300 ${selectedCandidate ? 'bg-indigo-50 border-indigo-100' : 'bg-slate-50 border-slate-100'}`}>
                    <p className={`text-base font-black ${selectedCandidate ? 'text-indigo-600' : 'text-slate-400'}`}>
                      {selectedCandidate ? '✓' : '—'}
                    </p>
                    <p className="text-xs text-slate-400 font-medium mt-0.5">
                      {selectedCandidate ? t('ballot_locked') : t('ballot_pending')}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAccessibility(true)}
                  className="button-secondary w-full py-2 text-sm mt-3"
                  aria-label="Open accessibility settings"
                >
                  ♿ {t('accessibility')}
                </button>
              </div>
            </div>
          </div>

          {/* ── INSTRUCTIONS ── */}
          <div className="glass-panel p-5">
            <div className="flex flex-wrap gap-3">
              {[
                { icon: '👆', key: 'ballot_tip_tap' },
                { icon: '⌨️', key: 'ballot_tip_keyboard' },
                { icon: '⏎', key: 'ballot_tip_enter' },
                { icon: '🔒', key: 'ballot_tip_encrypt' },
              ].map((item) => (
                <div key={item.key} className="flex items-center gap-2 bg-white/80 border border-slate-100 rounded-xl px-4 py-2 text-sm text-slate-600 font-medium shadow-xs">
                  <span>{item.icon}</span>
                  {t(item.key)}
                </div>
              ))}
            </div>
          </div>

          {/* ── LOADING STATE ── */}
          {loadingData && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="candidate-card animate-pulse">
                  <div className="w-20 h-20 rounded-2xl bg-slate-100" />
                  <div className="h-4 w-24 bg-slate-100 rounded-lg mt-2" />
                  <div className="h-3 w-16 bg-slate-100 rounded-lg mt-1" />
                </div>
              ))}
            </div>
          )}

          {/* ── CANDIDATE GRID ── */}
          {!loadingData && (
            <div
              className={`grid gap-5 ${highContrastMode ? 'grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-4'}`}
              role="region"
              aria-label="Candidate selection"
            >
              {candidates.map((candidate, index) => (
                <button
                  key={candidate.id}
                  ref={(el) => { candidateRefs.current[index] = el }}
                  onClick={() => handleCandidateSelect(candidate)}
                  onKeyDown={(e) => handleKeyDown(e, candidate, index)}
                  className={`candidate-card ${selectedCandidate?.id === candidate.id ? 'candidate-card-selected' : ''} ${highContrastMode ? 'border-2 border-black bg-white text-black' : ''}`}
                  aria-pressed={selectedCandidate?.id === candidate.id}
                  aria-label={`${candidate.name}, ${candidate.party}. ${selectedCandidate?.id === candidate.id ? t('ballot_selected') : 'Not selected'}`}
                >
                  {selectedCandidate?.id === candidate.id && (
                    <div className="absolute inset-0 rounded-[1.75rem] bg-gradient-to-br from-indigo-50/80 to-violet-50/60 pointer-events-none" />
                  )}

                  <div className="relative z-10 flex flex-col items-center gap-3 w-full">
                    <div className={`w-20 h-20 rounded-2xl flex items-center justify-center text-4xl shadow-sm border transition-all duration-300 ${
                      selectedCandidate?.id === candidate.id
                        ? 'bg-white border-indigo-100 shadow-md scale-110'
                        : 'bg-white/80 border-slate-100'
                    }`}>
                      {candidate.symbol || '🗳️'}
                    </div>

                    <div className="text-center">
                      <h2 className={`text-lg font-black tracking-tight ${highContrastMode ? 'text-black' : 'text-slate-800'}`}>
                        {candidate.name}
                      </h2>
                      <p className={`text-sm font-bold mt-0.5 ${highContrastMode ? 'text-black' : 'text-indigo-500'}`}>
                        {candidate.party}
                      </p>
                    </div>

                    {selectedCandidate?.id === candidate.id && (
                      <div className="metric-chip animate-scale-in">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                        {t('ballot_locked')}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* ── SELECTED SUMMARY ── */}
          {selectedCandidate && (
            <div className="glass-panel p-6 border-l-4 border-l-indigo-500 animate-slide-up">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-2xl shadow-xs">
                  {selectedCandidate.symbol || '✓'}
                </div>
                <div>
                  <p className="text-xs font-bold text-indigo-400 uppercase tracking-widest">{t('ballot_selection_confirmed')}</p>
                  <p className="text-xl font-black text-slate-800">
                    {selectedCandidate.name}
                    <span className="text-indigo-500 font-bold ml-2 text-base">[{selectedCandidate.party}]</span>
                  </p>
                </div>
                <div className="ml-auto">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 font-black text-lg border border-emerald-200">✓</div>
                </div>
              </div>
            </div>
          )}

          {/* ── NAVIGATION ── */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pt-2 pb-8">
            <button
              onClick={() => navigate('/login', { replace: true })}
              className="button-secondary"
              aria-label="Go back to login"
            >
              ← {t('ballot_back')}
            </button>

            {!selectedCandidate && (
              <p className="text-center text-slate-400 text-sm font-medium flex-1">
                👉 {t('ballot_select_hint')}
              </p>
            )}

            <button
              onClick={handleProceed}
              disabled={!selectedCandidate || loadingData}
              className="button-primary"
              aria-label="Proceed to review your vote"
            >
              {t('ballot_proceed')} →
            </button>
          </div>
        </div>

        <AccessibilityPanel isOpen={showAccessibility} onClose={() => setShowAccessibility(false)} />
      </div>
    </ErrorBoundary>
  )
}
