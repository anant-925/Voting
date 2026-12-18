import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { voteStore } from '@/stores/voteStore'
import { voterAuthStore } from '@/stores/voterAuthStore'
import { settingsStore } from '@/stores/settingsStore'
import QRCode from 'qrcode'
import { RECEIPT_DISPLAY_MS } from '@/shared/constants'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { useToast } from '@/components/ToastContext'

export const ReceiptScreen: React.FC = () => {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const { receipt, submittedAt } = voteStore()
  const { clearAuth } = voterAuthStore()
  const { kioskMode, audioEnabled } = settingsStore()
  const { addToast } = useToast()

  const qrRef = useRef<HTMLCanvasElement>(null)
  const [timeLeft, setTimeLeft] = useState(Math.floor(RECEIPT_DISPLAY_MS / 1000))

  // Generate QR code
  useEffect(() => {
    if (receipt && qrRef.current) {
      QRCode.toCanvas(qrRef.current, receipt.receipt_id, {
        width: 180,
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' }
      }, (err) => {
        if (err) {
          console.error('QR generation failed:', err)
          addToast('Failed to generate QR code', 'error')
        }
      })
    }
  }, [receipt, addToast])

  // Audio prompt
  useEffect(() => {
    if (audioEnabled && receipt) {
      window.speechSynthesis.speak(
        new SpeechSynthesisUtterance('Your vote has been successfully recorded. Save your receipt for verification.')
      )
    }
  }, [receipt, audioEnabled])

  // Auto-logout timer
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          handleLogout()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  const handlePrint = () => {
    try {
      window.print()
      addToast('Printing receipt...', 'info', 2000)
    } catch {
      addToast('Print failed', 'error')
    }
  }

  const handleDownload = () => {
    if (!receipt) return
    const lines = [
      '═══════════════════════════════════════',
      '      VotingRights — Vote Receipt',
      '═══════════════════════════════════════',
      '',
      `Receipt ID:  ${receipt.receipt_id}`,
      `Timestamp:   ${new Date(submittedAt || receipt.timestamp).toLocaleString()}`,
      '',
      'Demo receipt only. This does not prove counting.',
      '',
      '── Verification ────────────────────────',
      'Visit /verify to confirm your vote status',
      'using this receipt ID.',
      '',
      '═══════════════════════════════════════',
      'Powered by VotingRights simulation',
      '═══════════════════════════════════════',
    ].join('\n')

    const blob = new Blob([lines], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `VoteReceipt_${receipt.receipt_id.slice(0, 12)}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    addToast('Receipt downloaded', 'success', 2000)
  }

  const handleNewBallot = () => {
    voteStore.getState().resetVote()
    clearAuth()
    addToast('Ready for next voter', 'info', 1000)
    navigate('/login', { replace: true })
  }

  const handleLogout = () => {
    voteStore.getState().resetVote()
    clearAuth()
    navigate('/login', { replace: true })
  }

  if (!receipt) {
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

  const timerPercent = (timeLeft / Math.floor(RECEIPT_DISPLAY_MS / 1000)) * 100

  return (
    <ErrorBoundary>
      <div className="min-h-[calc(100vh-64px)] px-4 py-8 md:px-8 flex flex-col items-center justify-center print:bg-white">
        <div className="w-full max-w-2xl animate-slide-up">

          {/* ── SUCCESS HEADER ── */}
          <div className="text-center mb-8">
            <div className="relative inline-flex items-center justify-center w-24 h-24 mb-6">
              {/* Pulsing rings */}
              <div className="absolute inset-0 rounded-full bg-emerald-100 animate-ping opacity-60" />
              <div className="absolute inset-2 rounded-full bg-emerald-200/50 animate-ping opacity-40" style={{ animationDelay: '0.3s' }} />
              <div className="w-20 h-20 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-lg relative z-10 celebrate">
                <span className="text-3xl text-white font-black">✓</span>
              </div>
            </div>
            <h1 className="text-3xl md:text-4xl font-black text-slate-800 tracking-tight mb-2">
              {t('receipt_title')}
            </h1>
            <p className="text-slate-500 text-sm">{t('receipt_subtitle')}</p>
          </div>

          {/* ── RECEIPT CARD ── */}
          <div className="hero-panel mb-6 print:shadow-none print:border print:border-slate-300">
            <div className="absolute inset-0 overflow-hidden rounded-[2.5rem]">
              <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-emerald-50/80 blur-2xl" />
              <div className="absolute -bottom-8 -left-8 w-32 h-32 rounded-full bg-teal-50/60 blur-xl" />
            </div>

            <div className="relative z-10 flex flex-col md:flex-row gap-8 items-center md:items-start justify-between">
              {/* Details */}
              <div className="space-y-5 flex-1 w-full">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                    {t('receipt_id')}
                  </p>
                  <p className="font-mono text-sm text-slate-700 break-all bg-slate-50 border border-slate-100 p-4 rounded-2xl select-all shadow-xs" aria-label={`Receipt ID: ${receipt.receipt_id}`}>
                    {receipt.receipt_id}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                    {t('receipt_timestamp')}
                  </p>
                  <p className="text-base font-bold text-slate-700 font-mono">
                    {new Date(submittedAt || receipt.timestamp).toLocaleString(undefined, {
                      dateStyle: 'long',
                      timeStyle: 'medium'
                    })}
                  </p>
                </div>

                {/* ZK Proof Notice */}
                <div className="flex items-start gap-3 p-4 bg-indigo-50 border border-indigo-100 rounded-2xl">
                  <span className="text-xl shrink-0">🛡️</span>
                  <div>
                    <h3 className="font-bold text-indigo-700 text-sm mb-1">Demo receipt</h3>
                    <p className="text-xs text-indigo-500 leading-relaxed">This receipt can confirm storage only. No tally or privacy proof is available.</p>
                  </div>
                </div>
              </div>

              {/* QR Code */}
              <div className="flex flex-col items-center gap-3 shrink-0">
                <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm print:border-slate-300">
                  <canvas ref={qrRef} aria-label="QR code for receipt verification" role="img" className="rounded-lg" />
                </div>
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">{t('receipt_scan')}</span>
              </div>
            </div>
          </div>

          {/* ── TIMER ── */}
          {kioskMode && timeLeft > 0 && (
            <div className="glass-panel p-4 mb-6 no-print">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold text-amber-700 flex items-center gap-2">
                  <svg className="w-4 h-4 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {t('receipt_auto_logout')} <strong>{timeLeft}s</strong>
                </p>
                <span className="text-xs font-bold text-amber-500">{Math.ceil(timerPercent)}%</span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${timerPercent}%`,
                    background: timerPercent < 20 ? 'linear-gradient(135deg,#f87171,#ef4444)' : 'linear-gradient(135deg,#fbbf24,#f59e0b)'
                  }}
                />
              </div>
            </div>
          )}

          {/* ── ACTIONS ── */}
          <div className="flex flex-col sm:flex-row gap-4 no-print">
            <button
              onClick={handlePrint}
              className="button-secondary flex-1 py-4 gap-2"
            >
              🖨️ {t('receipt_print')}
            </button>

            <button
              onClick={handleDownload}
              className="button-secondary flex-1 py-4 gap-2"
            >
              📥 {t('receipt_download')}
            </button>


            {kioskMode ? (
              <button
                onClick={handleNewBallot}
                className="button-primary flex-1 py-4"
                style={{ background: 'linear-gradient(135deg,#34d399,#10b981)', boxShadow: '0 4px 16px rgba(16,185,129,0.35)' }}
              >
                {t('receipt_next_voter')} →
              </button>
            ) : (
              <button
                onClick={handleLogout}
                className="button-danger flex-1 py-4"
              >
                {t('receipt_logout')} 🚪
              </button>
            )}
          </div>
        </div>
      </div>
    </ErrorBoundary>
  )
}
