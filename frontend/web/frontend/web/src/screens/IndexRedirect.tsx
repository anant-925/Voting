import React, { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { voterAuthStore } from '@/stores/voterAuthStore'

/**
 * Index redirect - routes / to appropriate screen based on auth state
 * If voter authenticated and has selected candidate → /ballot
 * Otherwise → /login
 */
export const IndexRedirect: React.FC = () => {
  const navigate = useNavigate()
  const { voter, status } = voterAuthStore()

  useEffect(() => {
    if (voter && status === 'VERIFIED') {
      navigate('/ballot', { replace: true })
    } else {
      navigate('/login', { replace: true })
    }
  }, [voter, status, navigate])

  return null
}
