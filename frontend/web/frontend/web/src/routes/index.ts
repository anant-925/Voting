import { RouteObject } from 'react-router-dom'

// Screen components (lazy loaded to be implemented)
// For now, we'll create placeholder routes

export const routes: RouteObject[] = [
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
          const { LoginScreen } = await import('@/screens/LoginScreen')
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
      {
        index: true,
        lazy: async () => {
          const { IndexRedirect } = await import('@/screens/IndexRedirect')
          return { Component: IndexRedirect }
        },
      },
    ],
  },
]
