import React, { ReactNode, ErrorInfo } from 'react'

interface Props {
  children: ReactNode
  fallback?: (error: Error, retry: () => void) => ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

/**
 * Error boundary component for catching React rendering errors
 * Displays error UI and provides recovery options
 */
export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo)
    // Log to error tracking service in production
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError && this.state.error) {
      if (this.props.fallback) {
        return this.props.fallback(this.state.error, this.handleRetry)
      }

      return (
        <div
          className="min-h-screen bg-slate-950 flex items-center justify-center p-4"
          role="alert"
          aria-live="assertive"
        >
          <div className="card-surface max-w-md w-full p-6">
            <h1 className="text-2xl font-bold text-white mb-4">Something went wrong</h1>
            <p className="mb-4 text-sm break-all text-slate-300">{this.state.error.message}</p>
            <div className="flex gap-3">
              <button
                onClick={this.handleRetry}
                className="button-primary flex-1"
              >
                Try Again
              </button>
              <button
                onClick={() => window.location.reload()}
                className="button-secondary flex-1"
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
