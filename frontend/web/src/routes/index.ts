import { RouteObject } from 'react-router-dom'

export const routes: RouteObject[] = [
  // ── Public screens with their own full-page layouts ───────────────────────
  {
    path: '/',
    lazy: async () => {
      const { HomeScreen } = await import('@/screens/HomeScreen')
      return { Component: HomeScreen }
    },
  },
  {
    path: '/results',
    lazy: async () => {
      const { ResultsScreen } = await import('@/screens/ResultsScreen')
      return { Component: ResultsScreen }
    },
  },
  // ── Kiosk + verification screens (share the glassmorphism RootLayout) ─────
  {
    path: '/',
    lazy: async () => {
      const { RootLayout } = await import('@/screens/RootLayout')
      return { Component: RootLayout }
    },
    children: [
      {
        path: 'login',
        lazy: async () => {
          const { LoginScreen } = await import('@/screens/DemoLoginScreen')
          return { Component: LoginScreen }
        },
      },
      {
        path: 'ballot',
        lazy: async () => {
          const { BallotScreen } = await import('@/screens/BallotScreen')
          return { Component: BallotScreen }
        },
      },
      {
        path: 'review',
        lazy: async () => {
          const { ReviewScreen } = await import('@/screens/ReviewScreen')
          return { Component: ReviewScreen }
        },
      },
      {
        path: 'receipt',
        lazy: async () => {
          const { ReceiptScreen } = await import('@/screens/ReceiptScreen')
          return { Component: ReceiptScreen }
        },
      },
      {
        path: 'verify',
        lazy: async () => {
          const { ReceiptVerificationScreen } = await import('@/screens/ReceiptVerificationScreen')
          return { Component: ReceiptVerificationScreen }
        },
      },
    ],
  },
]
