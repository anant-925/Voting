import React, { useState } from 'react'
import { settingsStore } from '@/stores/settingsStore'
import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGUAGES } from '@/services/translationApi'

export const AccessibilityWidget: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { 
    highContrastMode, 
    fontSize, 
    audioEnabled, 
    toggleContrast, 
    setFontSize, 
    toggleAudio 
  } = settingsStore()
  
  const [isOpen, setIsOpen] = useState(false)

  const languages = [
    { code: 'en', name: 'English', native: 'English' },
    ...SUPPORTED_LANGUAGES.map(l => ({ code: l.code, name: l.name, native: l.nativeName }))
  ]

  return (
    <div className="fixed top-4 right-4 z-50">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="bg-slate-800/80 hover:bg-slate-700/80 backdrop-blur-md text-white p-3 rounded-full shadow-lg border border-white/10 transition-all flex items-center justify-center"
        aria-label={t('accessibility_settings')}
      >
        <span className="text-xl">⚙️</span>
      </button>

      {isOpen && (
        <div className="absolute top-14 right-0 bg-slate-900/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-6 w-80 text-white transform transition-all duration-300">
          <div className="flex justify-between items-center mb-6 border-b border-white/10 pb-4">
            <h2 className="font-bold text-lg text-emerald-300">{t('accessibility')}</h2>
            <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-white p-1">✕</button>
          </div>

          <div className="space-y-6">
            {/* Language Selection */}
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-300 block uppercase tracking-wider">{t('language')}</label>
              <select 
                className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-white outline-none focus:border-cyan-400"
                value={i18n.language}
                onChange={(e) => i18n.changeLanguage(e.target.value)}
              >
                {languages.map(lang => (
                  <option key={lang.code} value={lang.code}>{lang.native}</option>
                ))}
              </select>
            </div>

            {/* High Contrast */}
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-300 uppercase tracking-wider">{t('high_contrast')}</span>
              <button 
                onClick={() => toggleContrast()}
                className={`w-12 h-6 rounded-full transition-colors relative ${highContrastMode ? 'bg-cyan-500' : 'bg-slate-700'}`}
              >
                <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${highContrastMode ? 'translate-x-7' : 'translate-x-1'}`} />
              </button>
            </div>

            {/* Text Size */}
            <div className="space-y-2">
              <span className="text-sm font-semibold text-slate-300 block uppercase tracking-wider">{t('text_size')}</span>
              <div className="flex gap-2">
                <button 
                  onClick={() => setFontSize('normal')}
                  className={`flex-1 py-2 rounded-lg border ${fontSize === 'normal' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300' : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'}`}
                >
                  A
                </button>
                <button 
                  onClick={() => setFontSize('large')}
                  className={`flex-1 py-2 rounded-lg border text-lg font-bold ${fontSize === 'large' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300' : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'}`}
                >
                  A+
                </button>
                <button 
                  onClick={() => setFontSize('xlarge')}
                  className={`flex-1 py-2 rounded-lg border text-xl font-black ${fontSize === 'xlarge' ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300' : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'}`}
                >
                  A++
                </button>
              </div>
            </div>

            {/* Text to Speech */}
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-300 uppercase tracking-wider">{t('audio_guidance')} 🔊</span>
              <button 
                onClick={() => toggleAudio()}
                className={`w-12 h-6 rounded-full transition-colors relative ${audioEnabled ? 'bg-cyan-500' : 'bg-slate-700'}`}
              >
                <div className={`w-4 h-4 bg-white rounded-full absolute top-1 transition-transform ${audioEnabled ? 'translate-x-7' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
