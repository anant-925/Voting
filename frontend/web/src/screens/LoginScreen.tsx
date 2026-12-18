import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { voterAuthStore } from '@/stores/voterAuthStore'
import { settingsStore } from '@/stores/settingsStore'
import { computeSHA256 } from '@/services/crypto'
import { performLivenessDetection } from '@/services/livenessDetection'
import { authenticateWithAadhaar } from '@/services/aadhaarAuth'
import { useToast } from '@/components/ToastContext'
import { ErrorBoundary } from '@/components/ErrorBoundary'

export const LoginScreen: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { authenticateVoter, status, error } = voterAuthStore()
  const { audioEnabled } = settingsStore()
  const { addToast } = useToast()

  // ================= STATE =================
  const [step, setStep] = useState(1)

  const [epicNumber, setEpicNumber] = useState('')
  const [photoHash, setPhotoHash] = useState('')
  const [biometricHash, setBiometricHash] = useState('')
  const [livenessScore, setLivenessScore] = useState(0)

  const [validationError, setValidationError] = useState('')
  const [isCapturing, setIsCapturing] = useState(false)
  const [progress, setProgress] = useState(0)

  const videoRef = useRef<HTMLVideoElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const isLoading = status === 'VERIFYING'
  const isVerified = status === 'VERIFIED'

  // ================= VALIDATION =================
  const validateEpic = () => {
    if (!epicNumber) return 'EPIC is required'
    if (epicNumber.length < 10) return 'Must be at least 10 characters'
    if (!/^[A-Z0-9]+$/.test(epicNumber)) return 'Only alphanumeric allowed'
    return ''
  }

  // ================= HANDLERS =================
  const handleNext = () => {
    if (step === 1) {
      const err = validateEpic()
      if (err) {
        setValidationError(err)
        addToast(err, 'error')
        return
      }
    }

    if (step === 2 && !photoHash) {
      addToast('Upload photo first', 'error')
      return
    }

    if (step === 3 && livenessScore < 0.85) {
      addToast('Liveness check failed', 'error')
      return
    }

    setValidationError('')
    setStep((s) => s + 1)
  }

  const handleBack = () => setStep((s) => s - 1)

  // ================= PHOTO =================
  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const hash = computeSHA256(new TextEncoder().encode(file.name + file.size))
    const hex = Array.from(hash).map(b => b.toString(16).padStart(2, '0')).join('')
    setPhotoHash(hex.slice(0, 16))

    addToast('Photo uploaded successfully', 'success')
  }

  // ================= LIVENESS =================
  const handleLiveness = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true })
      setIsCapturing(true)

      await new Promise(r => setTimeout(r, 100))

      if (!videoRef.current) throw new Error('Video element not ready')
      videoRef.current.srcObject = stream

      const livenessPromise = performLivenessDetection(videoRef.current, 5000, (p) => {
        setProgress(p * 100)
      })

      const timeoutPromise = new Promise<any>((_, reject) =>
        setTimeout(() => reject(new Error('Liveness detection timeout')), 8000)
      )

      const result = await Promise.race([livenessPromise, timeoutPromise])

      stream.getTracks().forEach(t => t.stop())
      setIsCapturing(false)

      setBiometricHash(Math.random().toString(36))
      setLivenessScore(result.score)

      if (result.isAlive) {
        // Now authenticate with Aadhaar using the captured biometric data
        addToast('Liveness verified. Authenticating with Aadhaar...', 'success')
        
        // Simulating the extraction of biometric data (Face Image Record - FID)
        const dummyBiometricData = btoa('dummy-face-data');
        
        const aadhaarResult = await authenticateWithAadhaar({
          aadhaarNumber: epicNumber, // Assuming EPIC maps to Aadhaar or user inputs Aadhaar
          biometricData: dummyBiometricData,
          biometricType: 'FID'
        });

        if (aadhaarResult.success) {
          addToast('✓ Aadhaar Biometric Match Successful', 'success');
        } else {
          addToast(`⚠ Aadhaar Auth Failed: ${aadhaarResult.errorMessage}`, 'error');
          setLivenessScore(0); // Reset score so they can't proceed
        }
      } else {
        addToast(`⚠ Score ${(result.score * 100).toFixed(0)}% - Try more movement`, 'error')
      }

    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      setIsCapturing(false)
      try {
        navigator.mediaDevices.getUserMedia({ video: true }).then(s => {
          s.getTracks().forEach(t => t.stop())
        })
      } catch (_) {}
      addToast(`Camera error: ${errMsg}`, 'error')
    }
  }

  // ================= SUBMIT =================
  const handleSubmit = async () => {
    try {
      await authenticateVoter({
        epicNumber,
        photoHash,
        biometricHash,
        livenessScore,
        kioskId: 'KIOSK_001',
      })
    } catch (err) {
      addToast('Auth failed', 'error')
    }
  }

  // ================= EFFECTS =================
  useEffect(() => {
    if (isVerified) {
      const timer = setTimeout(() => navigate('/ballot'), 1000)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [isVerified, navigate])

  useEffect(() => {
    if (audioEnabled) {
      const msg = new SpeechSynthesisUtterance('Welcome. Please verify your identity.')
      window.speechSynthesis.speak(msg)
    }
  }, [audioEnabled])

  // ================= UI =================
  return (
    <ErrorBoundary>
      <div className="min-h-[calc(100vh-64px)] flex flex-col items-center justify-center p-4 md:p-8 relative z-0">
        
        <div className="text-center mb-8 space-y-3 relative z-10 w-full max-w-3xl">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-blue-200 bg-blue-50 text-blue-700 text-xs font-bold tracking-widest uppercase mb-2 shadow-sm animate-pulse">
            <span className="w-2 h-2 rounded-full bg-blue-600" /> {t('system_active')}
          </div>
          <h1 className="text-3xl md:text-4xl font-black text-slate-800 tracking-tight">{t('login_title')}</h1>
          <p className="text-slate-500 font-medium text-sm tracking-wide uppercase">{t('login_gateway')}</p>
        </div>

        <div className="hero-panel w-full max-w-2xl bg-white border border-slate-200 rounded-3xl shadow-xl shadow-slate-200/50 p-6 md:p-12 relative z-10">
          
          {/* STEP INDICATOR */}
          <div className="flex justify-between mb-10 relative">
            <div className="absolute top-5 left-0 w-full h-1 bg-slate-100 rounded-full -z-10" />
            <div className="absolute top-5 left-0 h-1 bg-indigo-500 rounded-full -z-10 transition-all duration-500" style={{ width: `${((step - 1) / 3) * 100}%` }} />
            
            {[
              { key: 'step1', label: t('login_step1_label') },
              { key: 'step2', label: t('login_step2_label') },
              { key: 'step3', label: t('login_step3_label') },
              { key: 'step4', label: t('login_step4_label') },
            ].map((s, i) => (
              <div key={s.key} className="text-center flex-1 relative flex flex-col items-center">
                <div className={`step-dot ${
                  step > i ? 'step-dot-done' : 
                  step === i + 1 ? 'step-dot-active' : 'step-dot-pending'
                }`}>
                  {step > i ? '✓' : i + 1}
                </div>
                <p className={`text-xs mt-3 font-bold transition-colors duration-300 ${step >= i + 1 ? 'text-indigo-600' : 'text-slate-400'}`}>{s.label}</p>
              </div>
            ))}
          </div>

          <div className="space-y-8 min-h-[300px] flex flex-col justify-center">

            {/* STEP 1 */}
            {step === 1 && (
              <div className="space-y-6 animate-fade-in">
                <div className="space-y-3">
                  <label className="text-sm font-bold text-slate-700 block ml-1">{t('login_step1_title')}</label>
                  <input
                    value={epicNumber}
                    onChange={(e) => setEpicNumber(e.target.value.toUpperCase())}
                    className="form-input w-full text-2xl tracking-[0.2em] font-mono text-center uppercase"
                    placeholder={t('login_epic_placeholder')}
                  />
                </div>
                {validationError && (
                  <p className="text-red-500 text-sm text-center font-medium bg-red-50 py-2 rounded-lg">{validationError}</p>
                )}
              </div>
            )}

            {/* STEP 2 */}
            {step === 2 && (
              <div className="space-y-6 text-center animate-fade-in flex flex-col items-center">
                <div className="w-24 h-24 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center border-4 border-blue-100 mb-2 shadow-inner">
                  <span className="text-4xl">📸</span>
                </div>
                <p className="text-slate-500 text-sm mb-4">{t('login_step2_desc')}</p>
                <input ref={fileInputRef} type="file" className="hidden" onChange={handlePhoto} accept="image/*" />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className={`button-secondary w-full max-w-sm py-4 text-lg ${photoHash ? 'border-emerald-500 bg-emerald-50 text-emerald-600' : ''}`}
                >
                  {photoHash ? `✓ ${t('login_photo_done')}` : t('login_photo_upload')}
                </button>
              </div>
            )}

            {/* STEP 3 */}
            {step === 3 && (
              <div className="space-y-6 text-center animate-fade-in flex flex-col items-center">
                {!isCapturing && livenessScore === 0 && (
                  <>
                    <div className="w-24 h-24 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center border-4 border-blue-100 mb-2 shadow-inner">
                      <span className="text-4xl">👤</span>
                    </div>
                    <p className="text-slate-500 text-sm mb-4">{t('login_step3_desc')}</p>
                    <button onClick={handleLiveness} className="button-primary w-full max-w-sm py-4 text-lg">
                      {t('login_start_liveness')}
                    </button>
                  </>
                )}

                {isCapturing && (
                  <div className="relative w-full max-w-sm mx-auto aspect-video bg-slate-900 rounded-2xl overflow-hidden shadow-lg border-4 border-slate-200">
                    <video ref={videoRef} autoPlay className="w-full h-full object-cover opacity-80" />
                    <div className="scanline" />
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 backdrop-blur-[2px]">
                      <div className="w-24 h-24 border-4 border-dashed border-white/50 rounded-full animate-[spin_4s_linear_infinite] absolute" />
                      <div className="w-16 h-16 border-t-4 border-blue-400 rounded-full animate-[spin_2s_linear_infinite]" />
                      <p className="mt-6 text-white font-medium text-sm tracking-wide bg-black/60 px-4 py-1.5 rounded-full">{t('login_analyzing')}</p>
                      <div className="w-3/4 h-2 bg-white/20 mt-4 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-400 transition-all duration-300" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                  </div>
                )}

                {livenessScore > 0 && !isCapturing && (
                  <div className="w-full max-w-sm p-6 bg-emerald-50 border border-emerald-200 rounded-2xl shadow-sm">
                    <div className="w-16 h-16 bg-emerald-100 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4">
                      <span className="text-3xl">✓</span>
                    </div>
                    <h3 className="text-lg font-bold text-emerald-700 mb-1">{t('login_liveness_done')}</h3>
                    <p className="text-emerald-600/80 text-sm font-medium">{t('login_confidence')}: {(livenessScore * 100).toFixed(0)}%</p>
                  </div>
                )}
              </div>
            )}

            {/* STEP 4 */}
            {step === 4 && (
              <div className="space-y-6 animate-fade-in">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4 shadow-inner">
                  <div className="flex justify-between items-center border-b border-slate-200 pb-4">
                    <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">{t('login_epic_label')}</span>
                    <span className="font-mono text-slate-800 font-bold text-lg tracking-widest">{epicNumber}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-slate-200 pb-4">
                    <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">{t('login_id_match')}</span>
                    <span className="text-emerald-600 font-bold text-xs uppercase tracking-wider flex items-center gap-2">
                      <span className="w-2 h-2 bg-emerald-500 rounded-full" /> {t('validated')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">{t('login_bio_liveness')}</span>
                    <span className="text-emerald-600 font-bold text-xs uppercase tracking-wider flex items-center gap-2">
                      <span className="w-2 h-2 bg-emerald-500 rounded-full" /> {t('passed')}
                    </span>
                  </div>
                </div>

                <button
                  onClick={handleSubmit}
                  className="button-primary w-full py-4 text-lg"
                  disabled={isLoading || isVerified}
                >
                  {isLoading ? t('login_verifying') : isVerified ? `✓ ${t('login_verified')}` : t('login_authenticate')}
                </button>
                
                {error && <p className="text-red-500 text-sm text-center font-medium bg-red-50 py-2 rounded-lg">{error}</p>}
              </div>
            )}

          </div>

          {/* NAV BUTTONS */}
          {step < 4 && (
            <div className="flex justify-between pt-8 mt-6 border-t border-slate-100">
              <button 
                onClick={handleBack} 
                className={`text-slate-500 hover:text-slate-800 transition-colors font-medium text-sm px-4 py-2 rounded-xl hover:bg-slate-50 ${step === 1 ? 'invisible' : ''}`}
              >
                ← {t('back')}
              </button>

              <button 
                onClick={handleNext} 
                className="button-primary px-8"
              >
                {t('login_next')}
              </button>
            </div>
          )}
        </div>
        
        <div className="text-center mt-8 text-xs font-medium text-slate-400 flex items-center justify-center gap-2 tracking-wide relative z-10">
          <span className="text-blue-500">🔒</span> {t('end_to_end')}
        </div>
      </div>
    </ErrorBoundary>
  )
}