import React, { useState, useRef } from 'react'
import { verifyReceipt } from '@/services/api'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { useToast } from '@/components/ToastContext'

interface VerificationResult {
  found: boolean
  counted: boolean
  message: string
}

const verifyHeroImage = 'https://images.unsplash.com/photo-1555626906-fcf10d6851b4?auto=format&fit=crop&w=1800&q=80'

export const ReceiptVerificationScreen: React.FC = () => {
  const { addToast } = useToast()
  const [receiptId, setReceiptId] = useState('')
  const [receiptPin, setReceiptPin] = useState('')
  const [isVerifying, setIsVerifying] = useState(false)
  const [result, setResult] = useState<VerificationResult | null>(null)
  const statusRegionRef = useRef<HTMLDivElement>(null)

  const handleVerify = async () => {
    if (!receiptId.trim()) {
      addToast('Please enter a receipt ID', 'error')
      return
    }

    setIsVerifying(true)
    setResult(null)

    try {
      const verification = await verifyReceipt(receiptId.trim(), receiptPin.trim() || undefined)
      setResult({
        found: verification.found,
        counted: verification.counted === true,
        message: verification.message || (verification.found ? 'Receipt found' : 'Receipt not found'),
      })

      if (verification.found) {
        addToast('Receipt verified successfully', 'success', 2000)
      } else {
        addToast('Receipt not found', 'warning', 2000)
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Verification failed'
      setResult(null)
      addToast('Verification failed: ' + errorMsg, 'error')
    } finally {
      setIsVerifying(false)
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !isVerifying) {
      handleVerify()
    }
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen px-4 py-12 md:px-8 lg:px-10 flex flex-col items-center justify-center relative overflow-hidden bg-slate-950 text-white">
        {/* Background elements */}
        <div className="absolute inset-0 z-0">
          <div
            className="parallax-band absolute inset-0 scale-110 bg-cover bg-center opacity-10 blur-sm"
            style={{ backgroundImage: `url(${verifyHeroImage})` }}
          />
          <div className="absolute top-0 right-1/3 w-[600px] h-[600px] bg-blue-500/10 rounded-full blur-[150px]" />
          <div className="absolute bottom-0 left-1/3 w-[600px] h-[600px] bg-indigo-500/10 rounded-full blur-[150px]" />
        </div>

        <div className="w-full max-w-2xl relative z-10">
          {/* Live Region for Screen Readers */}
          <div ref={statusRegionRef} role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {isVerifying && 'Verifying receipt...'}
            {result && result.found && result.counted && 'Receipt verified: Your vote was counted.'}
            {result && result.found && !result.counted && 'Receipt found: Counting is unavailable.'}
            {result && !result.found && 'Receipt not found in system.'}
          </div>

          <div className="text-center space-y-4 mb-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-blue-200 backdrop-blur-xl">
              <span className="h-2 w-2 rounded-full bg-blue-400 shadow-[0_0_12px_rgba(96,165,250,0.8)]" />
              Public Portal
            </div>
            <h1 className="text-4xl font-black tracking-tight md:text-5xl">Verify Your Vote</h1>
            <p className="text-lg text-slate-300 max-w-lg mx-auto">
              Check if your vote was successfully recorded and included in the final tally without revealing your choice.
            </p>
          </div>

          <div className="card-surface p-8 md:p-10 border border-white/10 bg-slate-900/60 backdrop-blur-xl rounded-[2.5rem] shadow-2xl space-y-8">
            
            <div className="space-y-6">
              <div className="space-y-2">
                <label htmlFor="receipt-id" className="block text-sm font-bold text-slate-300 uppercase tracking-wider ml-2">
                  Receipt ID <span className="text-red-400">*</span>
                </label>
                <input
                  id="receipt-id"
                  type="text"
                  value={receiptId}
                  onChange={(e) => setReceiptId(e.target.value)}
                  onKeyPress={handleKeyPress}
                  disabled={isVerifying}
                  placeholder="Paste your 64-character receipt ID"
                  aria-label="Receipt ID"
                  aria-required="true"
                  className="w-full px-6 py-4 bg-black/40 border border-white/10 rounded-2xl font-mono text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:opacity-50 transition-colors"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="receipt-pin" className="block text-sm font-bold text-slate-300 uppercase tracking-wider ml-2">
                  Security PIN <span className="text-slate-500 font-normal lowercase">(optional)</span>
                </label>
                <input
                  id="receipt-pin"
                  type="password"
                  value={receiptPin}
                  onChange={(e) => setReceiptPin(e.target.value)}
                  onKeyPress={handleKeyPress}
                  disabled={isVerifying}
                  placeholder="••••••••"
                  aria-label="Receipt PIN (optional)"
                  className="w-full px-6 py-4 bg-black/40 border border-white/10 rounded-2xl font-mono text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:opacity-50 transition-colors"
                />
              </div>
            </div>

            <button
              onClick={handleVerify}
              disabled={isVerifying || !receiptId.trim()}
              aria-label="Verify receipt"
              aria-busy={isVerifying}
              className="button-primary w-full py-5 text-lg bg-blue-600 hover:bg-blue-500 border-blue-500 shadow-[0_0_20px_rgba(37,99,235,0.3)] hover:shadow-[0_0_30px_rgba(37,99,235,0.5)] flex items-center justify-center gap-3 disabled:opacity-50 disabled:shadow-none transition-all transform hover:scale-[1.02]"
            >
              {isVerifying ? (
                <>
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Looking up receipt...
                </>
              ) : (
                <>
                  <span className="text-xl">🔍</span> Verify Receipt
                </>
              )}
            </button>

            {/* Verification Result */}
            {result && (
              <div
                className={`mt-8 p-6 border rounded-2xl ${
                  result.found && result.counted 
                    ? 'bg-emerald-500/10 border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.1)]' 
                    : result.found && !result.counted 
                      ? 'bg-amber-500/10 border-amber-500/30' 
                      : 'bg-red-500/10 border-red-500/30'
                } transition-all`}
                role="alert"
              >
                <div className="flex items-start gap-4">
                  <div className={`flex items-center justify-center w-12 h-12 rounded-full shrink-0 ${
                    result.found && result.counted ? 'bg-emerald-500/20 text-emerald-400' :
                    result.found && !result.counted ? 'bg-amber-500/20 text-amber-400' :
                    'bg-red-500/20 text-red-400'
                  }`}>
                    <span className="text-2xl">
                      {result.found && result.counted ? '✓' : result.found && !result.counted ? '⏳' : '✕'}
                    </span>
                  </div>
                  <div className="pt-1">
                    {result.found && result.counted && (
                      <>
                        <h3 className="text-xl font-bold text-emerald-300 mb-1">Vote Recorded & Counted</h3>
                        <p className="text-emerald-100/70 leading-relaxed">{result.message}</p>
                      </>
                    )}
                    {result.found && !result.counted && (
                      <>
                        <h3 className="text-xl font-bold text-amber-300 mb-1">Demo receipt found</h3>
                        <p className="text-amber-100/70 leading-relaxed">{result.message}</p>
                      </>
                    )}
                    {!result.found && (
                      <>
                        <h3 className="text-xl font-bold text-red-300 mb-1">Receipt Not Found</h3>
                        <p className="text-red-100/70 leading-relaxed">{result.message}</p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
          
          <div className="mt-8 text-center text-sm text-slate-500">
            <p>This lookup checks storage only. It cannot establish whether a vote was counted.</p>
          </div>
        </div>
      </div>
    </ErrorBoundary>
  )
}
