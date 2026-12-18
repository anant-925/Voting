import React, { Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider, createBrowserRouter } from 'react-router-dom'
import { routes } from '@/routes'
import { ToastProvider } from '@/components/ToastContext'
import { ToastContainer } from '@/components/ToastContainer'
import { SkeletonPage } from '@/components/LoadingSkeletons'
import '@/i18n'
import './index.css'

const router = createBrowserRouter(routes)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ToastProvider>
      <Suspense fallback={<SkeletonPage />}>
        <RouterProvider router={router} />
      </Suspense>
      <ToastContainer />
    </ToastProvider>
  </React.StrictMode>,
)
