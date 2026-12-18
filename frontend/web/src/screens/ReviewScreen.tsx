import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { voteStore } from '@/stores/voteStore'
import { voterAuthStore } from '@/stores/voterAuthStore'
import { settingsStore } from '@/stores/settingsStore'
import { encryptVote } from '@/services/crypto'
import { CONFIRMATION_TIMEOUT_MS } from '@/shared/constants'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { useToast } from '@/components/ToastContext'

export const ReviewScreen: React.FC = () => {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const { selectedCandidate, submitVote, status, error } = voteStore()
  const { nonce, blindSignature } = voterAuthStore()
  const { audioEnabled } = settingsStore()
  const { addToast } = useToast()

  const [timeLeft, setTimeLeft] = useState(Math.floor(CONFIRMATION_TIMEOUT_MS / 1000))
  const [isEncrypting, setIsEncrypting] = useState(false)
  const [stage, setStage] = useState<'idle' | 'encrypting' | 'submitting'>('idle')
  const timerRef = useRef<NodeJS.Timeout | null>(null)
  const statusRegionRef = useRef<HTMLDivElement>(null)

  const isSubmitting = status === 'SUBMITTING'
  const isSubmitted = status === 'SUBMITTED'
  const hasFailed = status === 'FAILED'

  // Countdown timer
  useEffect(() => {
    if (isSubmitted || isSubmitting || isEncrypting) return
    if (timeLeft <= 0) {
      voteStore.getState().resetVote()
      voterAuthStore.getState().clearAuth()
      navigate('/login', { replace: true })
      return
    }
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [isSubmitted, isSubmitting, isEncrypting, navigate, timeLeft])

  // Audio
  useEffect(() => {
    if (audioEnabled && selectedCandidate) {
      window.speechSynthesis.speak(
        new SpeechSynthesisUtterance(`Review your vote for ${selectedCandidate.name}. You have ${timeLeft} seconds to confirm.`)
      )
    }
  }, [selectedCandidate, audioEnabled])

  // Auto-redirect on success
  useEffect(() => {
    if (isSubmitted) {
      if (timerRef.current) clearInterval(timerRef.current)
      const timer = setTimeout(() => navigate('/receipt', { replace: true }), 1500)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [isSubmitted, navigate])

  const handleCastVote = async () => {
    if (!selectedCandidate || !nonce || !blindSignature?.length || isSubmitting || isEncrypting || isSubmitted || timeLeft<=0) {
      addToast('Missing vote data', 'error')
      return
    }

    setIsEncrypting(true)
    try {
      // Stage 1: Encrypt
      setStage('encrypting')
      const voteData = JSON.stringify({
        candidate_id: selectedCandidate.id,
        candidate_name: selectedCandidate.name,
        timestamp: new Date().toISOString(),
      })

      const { deriveSessionKey } = await import('@/services/crypto')
      const nonceBinary = new TextEncoder().encode(nonce)
      const salt = new TextEncoder().encode('voting-session')
      const sessionKey = await deriveSessionKey(nonceBinary, salt)
      const encryptedVote = await encryptVote(voteData, sessionKey)

      // Stage 3: Submit
      setStage('submitting')
      const blindSignatureBase64 = blindSignature
        ? btoa(String.fromCharCode(...blindSignature))
        : ''

      await submitVote(encryptedVote, blindSignatureBase64)
      if (voteStore.getState().status === 'SUBMITTED') addToast('Demo ballot recorded', 'success', 2000)
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Vote submission failed'
      addToast(errorMsg, 'error')
    } finally {
      setIsEncrypting(false)
      setStage('idle')
    }
  }

  const handleChangeVote = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    navigate('/ballot', { replace: true })
  }

  const stageLabel = {
    idle: `✓ ${t('review_cast')}`,
    encrypting: `${t('review_casting')} (1/2)`,
    submitting: `${t('review_casting')} (2/2)`,
  }[stage]

  if (!selectedCandidate || !nonce || !blindSignature?.length) {
    return (
      <ErrorBoundary>
        <div className="flex items-center justify-center min-h-[calc(100vh-64px)] p-6">
          <div className="glass-panel p-8 max-w-sm text-center">
            <p className="text-red-500 font-bold mb-4">Invalid state. Redirecting...</p>
            <button onClick={() => navigate('/login', { replace: true })} className="button-primary w-full">
              Return to Login
            </button>
          </div>
        </div>
      </ErrorBoundary>
    )
  }

  return (
    <ErrorBoundary>
      <div className="min-h-[calc(100vh-64px)] px-4 py-8 md:px-8 flex flex-col items-center justify-center">
        <div className="w-full max-w-5xl animate-slide-up">

          {/* Screen reader live region */}
          <div ref={statusRegionRef} role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {isSubmitting && 'Encrypting and submitting your vote...'}
            {isSubmitted && 'Vote submitted successfully. Redirecting to receipt...'}
            {hasFailed && `Vote submission failed: ${error}`}
          </div>

          {/* ── HEADER ── */}
          <div className="text-center mb-8 space-y-3">
            <div className="status-chip-warning mx-auto w-fit animate-pulse">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Commitment Phase
            </div>
            <h1 className="text-3xl md:text-4xl font-black text-slate-800 tracking-tight">{t('review_title')}</h1>
            <p className="text-slate-500 text-sm font-medium tracking-wide uppercase">{t('review_subtitle')}</p>
          </div>

          {/* ── MAIN GRID ── */}
          <div className="grid md:grid-cols-5 gap-6">

            {/* Left: Candidate + Privacy */}
            <div className="md:col-span-3 space-y-5">
              {/* Candidate Card */}
              <div className="hero-panel text-center group cursor-default">
                <div className="absolute inset-0 overflow-hidden rounded-[2.5rem]">
                  <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-indigo-100/60 blur-3xl" />
                  <div className="absolute -bottom-8 -left-8 w-32 h-32 rounded-full bg-violet-100/40 blur-2xl" />
                </div>
                <div className="relative z-10 space-y-5">
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400">{t('review_locked_target')}</p>
                  <div className="flex flex-col items-center gap-4">
                    <div className="w-28 h-28 bg-white rounded-3xl shadow-md flex items-center justify-center text-6xl border border-slate-100 transition-transform duration-500 group-hover:scale-105 group-hover:rotate-3">
                      {selectedCandidate.symbol || '🗳️'}
                    </div>
                    <div>
                      <h2 className="text-2xl md:text-3xl font-black text-slate-800 tracking-tight">{selectedCandidate.name}</h2>
                      <p className="text-lg font-bold text-indigo-500 mt-1">{selectedCandidate.party}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* ZK Privacy Panel */}
              <div className="glass-panel p-5 flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-xl shrink-0 shadow-xs">🛡️</div>
                <div>
                  <h3 className="font-bold text-slate-800 mb-1">{t('review_privacy')}</h3>
                  <p className="text-sm text-slate-500 leading-relaxed">{t('review_privacy_desc')}</p>
                </div>
              </div>

              {/* ZK Pipeline Visual */}
              <div className="glass-panel p-5">
                <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4">{t('review_crypto_pipeline')}</p>
                <div className="space-y-2.5">
                  {[
                    { step: '1', label: t('review_step_encrypt'), desc: t('review_step_encrypt_desc'), icon: '🔐', done: stage !== 'idle' || isSubmitted },
                    { step: '2', label: t('review_step_submit'), desc: t('review_step_submit_desc'), icon: '📡', done: isSubmitted },
                  ].map((item) => (
                    <div key={item.step} className={`flex items-start gap-3 p-3 rounded-xl transition-all duration-300 ${item.done ? 'bg-emerald-50 border border-emerald-100' : 'bg-white/60 border border-slate-100'}`}>
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black shrink-0 transition-all ${item.done ? 'bg-emerald-500 text-white shadow-sm' : 'bg-slate-100 text-slate-400'}`}>
                        {item.done ? '✓' : item.step}
                      </div>
                      <div className="min-w-0">
                        <p className={`text-sm font-bold ${item.done ? 'text-emerald-700' : 'text-slate-600'}`}>{item.icon} {item.label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Timer + Actions */}
            <div className="md:col-span-2 flex flex-col gap-5">
              <div className="glass-panel p-6 space-y-6">

                {/* Countdown */}
                <div className="text-center bg-white border border-slate-100 py-7 rounded-3xl shadow-xs">
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">{t('review_timeout')}</p>
                  <p className={`text-6xl font-black tabular-nums transition-colors duration-300 ${timeLeft <= 10 ? 'text-rose-500 animate-pulse' : 'text-slate-800'}`}>
                    00:{timeLeft.toString().padStart(2, '0')}
                  </p>
                  <div className="mt-3 mx-4">
                    <div className="progress-track">
                      <div
                        className="progress-fill transition-all duration-1000"
                        style={{
                          width: `${(timeLeft / Math.floor(CONFIRMATION_TIMEOUT_MS / 1000)) * 100}%`,
                          background: timeLeft <= 10 ? 'linear-gradient(135deg,#f87171,#ef4444)' : undefined
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Status messages */}
                {hasFailed && error && (
                  <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-center">
                    <p className="text-red-600 font-semibold text-sm">{error}</p>
                  </div>
                )}
                {isSubmitted && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center">
                    <p className="text-emerald-700 font-bold">✓ {t('review_success')}</p>
                  </div>
                )}

                {/* ZK stage progress */}
                {isEncrypting && (
                  <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4 text-center">
                    <p className="text-indigo-600 font-semibold text-sm">{stageLabel}</p>
                    <div className="progress-track mt-3">
                      <div className="progress-fill animate-pulse" style={{ width: stage === 'encrypting' ? '33%' : '99%' }} />
                    </div>
                  </div>
                )}

                {/* Action buttons */}
                <div className="space-y-3">
                  <button
                    onClick={handleCastVote}
                    disabled={isEncrypting || isSubmitting || isSubmitted}
                    className="button-primary w-full py-5 text-base"
                  >
                    {isEncrypting || isSubmitting ? (
                      <span className="flex items-center gap-2 justify-center">
                        <svg className="animate-spin w-5 h-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        {t('review_casting')}
                      </span>
                    ) : isSubmitted ? (
                      `✓ ${t('ballot_locked')}`
                    ) : (
                      stageLabel
                    )}
                  </button>

                  <button
                    onClick={handleChangeVote}
                    disabled={isEncrypting || isSubmitting || isSubmitted}
                    className="button-secondary w-full py-4"
                  >
                    ← {t('review_change')}
                  </button>
                </div>
              </div>

              {/* Security note */}
              <div className="glass-panel p-4 text-center">
                <p className="text-xs text-slate-400 font-medium leading-relaxed">
                  🔒 {t('review_security_note')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ErrorBoundary>
  )
}
