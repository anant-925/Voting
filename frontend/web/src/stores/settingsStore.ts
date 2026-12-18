import { create } from 'zustand'

type FontSize = 'normal' | 'large' | 'xlarge'

interface SettingsState {
  highContrastMode: boolean
  fontSize: FontSize
  audioEnabled: boolean
  kioskMode: boolean

  toggleContrast: () => void
  setFontSize: (size: FontSize) => void
  toggleAudio: () => void
  setKioskMode: (enabled: boolean) => void
  reset: () => void
}

export const settingsStore = create<SettingsState>((set) => ({
  highContrastMode: false,
  fontSize: 'normal',
  audioEnabled: true,
  kioskMode: true,  // Default to kiosk mode for deployed voting kiosks

  toggleContrast: () =>
    set((state) => ({
      highContrastMode: !state.highContrastMode,
    })),

  setFontSize: (size: FontSize) =>
    set(() => ({
      fontSize: size,
    })),

  toggleAudio: () =>
    set((state) => ({
      audioEnabled: !state.audioEnabled,
    })),

  setKioskMode: (enabled: boolean) =>
    set(() => ({
      kioskMode: enabled,
    })),

  reset: () =>
    set(() => ({
      highContrastMode: false,
      fontSize: 'normal',
      audioEnabled: true,
      kioskMode: true,
    })),
}))
