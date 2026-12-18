import React from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { settingsStore } from '@/stores/settingsStore'
import { AccessibilityWidget } from '@/components/AccessibilityWidget'

// The 11 languages with static translations bundled in i18n.ts
const AVAILABLE_LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { code: 'ur', label: 'Urdu', native: 'اردو' },
]

export const RootLayout: React.FC = () => {
  const { highContrastMode, fontSize } = settingsStore()
  const { i18n, t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()

  const isVerifyScreen = location.pathname === '/verify'

  return (
    <div
      className={`relative min-h-screen overflow-hidden transition-all duration-300 ${
        highContrastMode ? 'high-contrast bg-white text-black' : ''
      }`}
      style={{ fontSize: fontSize === 'large' ? '18px' : fontSize === 'xlarge' ? '20px' : '16px' }}
    >
      <div role="alert" className="bg-amber-200 text-black text-center py-2 font-bold">Simulation only. Use fictional data. No official votes or results.</div>
      {!isVerifyScreen && !highContrastMode && (
        <header className="sticky top-0 z-50 border-b border-white/60 bg-white/75 backdrop-blur-xl shadow-sm">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 md:px-8">

            {/* Logo */}
            <div className="flex items-center gap-3">
              <div className="relative w-10 h-10 rounded-2xl overflow-hidden shadow-sm border border-indigo-100">
                <div className="absolute inset-0 bg-gradient-to-br from-indigo-500 to-violet-600" />
                <span className="absolute inset-0 flex items-center justify-center text-white font-black text-xs tracking-wider">VR</span>
              </div>
              <div>
                <p className="font-black text-slate-800 text-sm leading-none">VotingRights</p>
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mt-0.5">Demo kiosk</p>
              </div>
            </div>

            {/* Right side */}
            <div className="flex items-center gap-2 md:gap-3">
              <div className="hidden md:flex items-center gap-2">
                <span className="metric-chip text-[10px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {t('encrypted')}
                </span>
                <span className="metric-chip text-[10px]">
                  <span className="text-indigo-600 font-black text-xs">ZK</span>
                  {t('zk_verified')}
                </span>
              </div>
              <button
                onClick={() => navigate('/results')}
                className="hidden sm:inline-flex text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors px-3 py-1.5 rounded-xl hover:bg-slate-50"
                aria-label="View election results"
              >
                📊 Results
              </button>
              <button
                onClick={() => navigate('/')}
                className="hidden sm:inline-flex text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors px-3 py-1.5 rounded-xl hover:bg-slate-50"
                aria-label="Go to home"
              >
                🏠 Home
              </button>

              {/* Language Selector */}
              <div className="relative">
                <select
                  className="appearance-none font-bold text-xs rounded-xl bg-white border border-slate-200 text-slate-700 shadow-xs cursor-pointer hover:border-indigo-300 transition-all focus:outline-none focus:ring-2 focus:ring-indigo-200"
                  style={{ padding: '0.45rem 2rem 0.45rem 0.75rem' }}
                  onChange={(e) => i18n.changeLanguage(e.target.value)}
                  value={i18n.language}
                  aria-label="Select language"
                >
                  {AVAILABLE_LANGUAGES.map(lang => (
                    <option key={lang.code} value={lang.code}>
                      {lang.native}
                    </option>
                  ))}
                </select>
                {/* Chevron */}
                <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">
                  <svg className="w-3 h-3 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </header>
      )}

      {!isVerifyScreen && highContrastMode && (
        <div className="bg-black text-white px-4 py-2 text-center border-b-4 border-black">
          <p className="text-sm font-bold">{t('high_contrast_on')}</p>
        </div>
      )}

      <main className="relative z-10">
        <Outlet />
      </main>
      <AccessibilityWidget />
    </div>
  )
}
