import React from 'react'

/**
 * Skeleton loader for form inputs
 */
export const SkeletonInput: React.FC<{ width?: string; height?: string }> = ({
  width = 'w-full',
  height = 'h-10',
}) => (
  <div className={`${width} ${height} shimmer rounded-2xl bg-white/8 border border-white/10 backdrop-blur-xl`} />
)

/**
 * Skeleton loader for text content
 */
export const SkeletonText: React.FC<{ lines?: number; className?: string }> = ({
  lines = 3,
  className = '',
}) => (
  <div className={`space-y-2 ${className}`}>
    {Array.from({ length: lines }).map((_, i) => (
      <div
        key={i}
        className={`shimmer h-4 rounded-full bg-white/8 border border-white/10 ${i === lines - 1 ? 'w-3/4' : 'w-full'}`}
      />
    ))}
  </div>
)

/**
 * Skeleton loader for candidate cards
 */
export const SkeletonCard: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="card-surface p-5">
        <div className="mx-auto mb-4 h-16 w-16 shimmer rounded-2xl bg-white/8 border border-white/10" />
        <SkeletonText lines={2} />
        <div className="shimmer mt-4 h-10 rounded-2xl bg-white/8 border border-white/10" />
      </div>
    ))}
  </div>
)

/**
 * Skeleton loader for full page loading state
 */
export const SkeletonPage: React.FC = () => (
  <div className="min-h-screen px-4 py-6 md:px-8 md:py-10">
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="hero-panel p-6 md:p-8">
        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-4">
            <div className="shimmer h-5 w-40 rounded-full bg-white/8" />
            <div className="shimmer h-14 w-full max-w-2xl rounded-3xl bg-white/8" />
            <SkeletonText lines={3} className="max-w-xl" />
            <div className="flex flex-wrap gap-3 pt-2">
              <div className="shimmer h-10 w-32 rounded-full bg-white/8" />
              <div className="shimmer h-10 w-36 rounded-full bg-white/8" />
              <div className="shimmer h-10 w-28 rounded-full bg-white/8" />
            </div>
          </div>
          <div className="card-surface p-5">
            <div className="shimmer mb-4 h-48 rounded-[1.5rem] bg-gradient-to-br from-cyan-400/10 via-sky-400/10 to-violet-500/10" />
            <SkeletonText lines={2} />
            <div className="mt-4 grid grid-cols-3 gap-3">
              <SkeletonInput height="h-16" />
              <SkeletonInput height="h-16" />
              <SkeletonInput height="h-16" />
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SkeletonCard count={4} />
      </div>
    </div>
  </div>
)
