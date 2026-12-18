import { useEffect } from 'react'
import { settingsStore } from '@/stores/settingsStore'

export default function App() {
  // Initialize accessibility settings from store
  useEffect(() => {
    const settings = settingsStore()

    // Apply high contrast mode
    if (settings.highContrastMode) {
      document.documentElement.classList.add('high-contrast')
    }

    // Apply font size
    const fontSizeClass = `font-size-${settings.fontSize}`
    document.documentElement.classList.add(fontSizeClass)

  }, [])

  return (
    <div className="min-h-screen bg-white">
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h1 className="text-4xl font-bold mb-4">VotingRights Kiosk</h1>
          <p className="text-lg text-gray-600 mb-8">
            Secure voting interface with client-side encryption
          </p>

          {/* Foundation Check */}
          <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-8 text-left max-w-lg">
            <h2 className="font-bold text-blue-900 mb-2">✓ Foundation Ready</h2>
            <ul className="text-sm text-blue-700 space-y-1">
              <li>✓ React 18 + TypeScript</li>
              <li>✓ Vite build system</li>
              <li>✓ TailwindCSS styling</li>
              <li>✓ Zustand state management</li>
              <li>✓ Accessibility utilities</li>
            </ul>
          </div>

          {/* Build Info */}
          <div className="text-sm text-gray-500">
            <p>Phase 3 Track B: Frontend UI Implementation</p>
            <p>
              Version: <code className="bg-gray-100 px-2 py-1 rounded">1.0.0-alpha</code>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
