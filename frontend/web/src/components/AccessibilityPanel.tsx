import { useTranslation } from 'react-i18next'
import { settingsStore } from '@/stores/settingsStore'

/**
 * Accessibility Settings Panel
 * Allows voters to customize display, audio, and accessibility features
 */
export const AccessibilityPanel: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { t } = useTranslation()
  const { highContrastMode, fontSize, audioEnabled, toggleContrast, setFontSize, toggleAudio } = settingsStore()

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className="card-surface max-w-lg w-full overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-500 px-6 py-6 text-white flex justify-between items-center">
          <h2 className="text-2xl font-bold">♿ {t('accessibility')}</h2>
          <button
            onClick={onClose}
            className="text-2xl hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center transition-all duration-300 hover:scale-105"
            aria-label={t('cancel')}
          >
            ✕
          </button>
        </div>

        <div className="p-6 space-y-6 text-slate-100">
          {/* Contrast Mode */}
          <div>
            <label className="flex items-center gap-4 cursor-pointer">
              <input
                type="checkbox"
                checked={highContrastMode}
                onChange={toggleContrast}
                className="w-6 h-6 accent-indigo-600"
                aria-label="Toggle high contrast mode"
              />
              <div>
                <p className="text-lg font-bold text-white">{t('high_contrast')}</p>
                <p className="text-sm text-slate-300">{t('high_contrast_desc')}</p>
              </div>
            </label>
          </div>

          {/* Font Size */}
          <div>
            <p className="text-lg font-bold text-white mb-3">{t('text_size')}</p>
            <div className="grid grid-cols-3 gap-3">
              {(['normal', 'large', 'xlarge'] as const).map((size) => (
                <button
                  key={size}
                  onClick={() => setFontSize(size)}
                  className={`py-3 px-4 rounded-lg font-bold border-2 transition-all ${
                    fontSize === size
                      ? 'bg-white text-slate-950 border-cyan-200 shadow-lg shadow-cyan-950/20'
                      : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                  }`}
                  aria-pressed={fontSize === size}
                >
                  <span className={size === 'large' ? 'text-lg' : size === 'xlarge' ? 'text-xl' : 'text-base'}>
                    {size === 'normal' ? t('text_size_normal') : size === 'large' ? t('text_size_large') : t('text_size_xlarge')}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Audio */}
          <div>
            <label className="flex items-center gap-4 cursor-pointer">
              <input
                type="checkbox"
                checked={audioEnabled}
                onChange={toggleAudio}
                className="w-6 h-6 accent-indigo-600"
                aria-label="Toggle audio narration"
              />
              <div>
                <p className="text-lg font-bold text-white">{t('audio_guidance')}</p>
                <p className="text-sm text-slate-300">{t('audio_guidance_desc')}</p>
              </div>
            </label>
          </div>

          {/* Preview */}
          <div
            className={`p-4 rounded-lg border-2 transition-all ${
              highContrastMode
                ? 'bg-white border-black text-black'
                : 'bg-white/5 border-white/10 text-slate-100'
            }`}
            style={{
              fontSize: fontSize === 'large' ? '18px' : fontSize === 'xlarge' ? '20px' : '16px'
            }}
          >
            <p className="font-bold mb-2">{t('preview')}:</p>
            <p>{t('preview_desc')}</p>
          </div>

          {/* Close Button */}
          <button
            onClick={onClose}
            className="button-primary w-full"
          >
            {t('done')}
          </button>
        </div>
      </div>
    </div>
  )
}
