import React from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { settingsStore } from '@/stores/settingsStore'

/**
 * Root layout wrapper for all voting screens
 * Handles global accessibility settings and theme application
 */
export const RootLayout: React.FC = () => {
  const { highContrastMode, fontSize } = settingsStore()
  const location = useLocation()

  // Don't show layout on verify (post-election) screen to keep it minimal
  const isVerifyScreen = location.pathname === '/verify'

  return (
    <div
      className={`min-h-screen bg-white transition-colors duration-200 ${
        highContrastMode ? 'high-contrast' : ''
      }`}
      style={{
        fontSize: fontSize === 'large' ? '18px' : fontSize === 'small' ? '14px' : '16px',
      }}
    >
      <Outlet />
    </div>
  )
}
