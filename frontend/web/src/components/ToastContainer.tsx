import React from 'react'
import { useToast, ToastType } from './ToastContext'

/**
 * Toast display component
 * Renders all active toast notifications
 */
export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToast()

  const getToastStyles = (type: ToastType) => {
    const baseStyles = 'px-4 py-3 rounded-2xl shadow-[0_18px_45px_rgba(2,6,23,0.35)] flex items-center gap-3 text-white font-semibold border backdrop-blur-2xl transition-all duration-300 hover:-translate-y-0.5'
    switch (type) {
      case 'success':
        return `${baseStyles} bg-emerald-500/85 border-emerald-300/20`
      case 'error':
        return `${baseStyles} bg-rose-500/85 border-rose-300/20`
      case 'warning':
        return `${baseStyles} bg-amber-500/85 border-amber-300/20`
      case 'info':
      default:
        return `${baseStyles} bg-sky-500/85 border-sky-300/20`
    }
  }

  const getToastIcon = (type: ToastType) => {
    switch (type) {
      case 'success':
        return '✓'
      case 'error':
        return '✕'
      case 'warning':
        return '⚠'
      case 'info':
      default:
        return 'ℹ'
    }
  }

  if (toasts.length === 0) {
    return null
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-50 space-y-3 max-w-sm"
      role="region"
      aria-live="polite"
      aria-label="Notifications"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={getToastStyles(toast.type)}
          role="status"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-lg">{getToastIcon(toast.type)}</span>
          <span className="flex-1">{toast.message}</span>
          <button
            onClick={() => removeToast(toast.id)}
            className="ml-2 text-white/90 transition hover:text-white focus:outline-none"
            aria-label={`Close ${toast.type} notification`}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  )
}
