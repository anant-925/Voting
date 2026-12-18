import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { healthCheck } from '@/services/api'

const FEATURES = [
  { icon: '1', title: 'Test profiles', desc: 'Use fictional voters. No photo or identity number is required.' },
  { icon: '2', title: 'Review before submitting', desc: 'Check your selection before recording the demo ballot.' },
  { icon: '3', title: 'Receipt lookup', desc: 'Check recording status. This simulation does not count votes.' },
]

const STEPS = [
  { step: '01', title: 'Choose a profile', desc: 'Use a fictional voter.' },
  { step: '02', title: 'Select and review', desc: 'Check your choice before confirming.' },
  { step: '03', title: 'Keep the receipt', desc: 'Look up the recording with its receipt ID.' },
]

export const HomeScreen: React.FC = () => {
  const navigate = useNavigate()
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null)
  const [particles] = useState(() =>
    Array.from({ length: 18 }, (_, i) => ({
      id: i,
      size: 4 + Math.random() * 8,
      x: Math.random() * 100,
      y: Math.random() * 100,
      delay: Math.random() * 8,
      duration: 12 + Math.random() * 10,
    }))
  )

  useEffect(() => {
    healthCheck().then(setBackendOnline).catch(() => setBackendOnline(false))
  }, [])

  return (
    <div className="min-h-screen overflow-x-hidden" style={{ background: 'linear-gradient(135deg,#0f0c29,#302b63,#24243e)' }}>

      {/* Floating Particles */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        {particles.map(p => (
          <div
            key={p.id}
            className="absolute rounded-full opacity-20"
            style={{
              width: p.size,
              height: p.size,
              left: `${p.x}%`,
              top: `${p.y}%`,
              background: 'radial-gradient(circle,#818cf8,#6366f1)',
              animation: `float ${p.duration}s ${p.delay}s ease-in-out infinite`,
            }}
          />
        ))}
      </div>

      {/* ── NAV ── */}
      <nav className="relative z-50 border-b border-white/10 bg-black/20 backdrop-blur-xl px-6 py-4">
        <div className="mx-auto max-w-7xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center font-black text-white text-sm shadow-lg shadow-indigo-500/30">
              VR
            </div>
            <div>
              <p className="font-black text-white text-sm leading-none">VotingRights</p>
              <p className="text-[10px] font-semibold text-indigo-300 uppercase tracking-wider mt-0.5">Kiosk simulation</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {backendOnline !== null && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border"
                style={{
                  background: backendOnline ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                  borderColor: backendOnline ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)',
                  color: backendOnline ? '#34d399' : '#f87171',
                }}>
                <span className={`w-1.5 h-1.5 rounded-full ${backendOnline ? 'bg-emerald-400 animate-pulse' : 'bg-red-400'}`} />
                {backendOnline ? 'Backend Online' : 'Mock Mode'}
              </span>
            )}
            <button
              onClick={() => navigate('/verify')}
              className="text-sm font-semibold text-white/70 hover:text-white transition-colors px-4 py-2 rounded-xl hover:bg-white/10"
            >
              Verify Receipt
            </button>
            <button
              onClick={() => navigate('/results')}
              className="text-sm font-semibold text-white/70 hover:text-white transition-colors px-4 py-2 rounded-xl hover:bg-white/10"
            >
              Results
            </button>
          </div>
        </div>
      </nav>

      {/* ── HERO ── */}
      <section className="relative z-10 py-24 px-6 text-center">
        <div className="mx-auto max-w-4xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-5 py-2 text-sm font-bold text-indigo-300 mb-8 tracking-wider uppercase backdrop-blur-sm">
            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
            Synthetic data only
          </div>

          <h1 className="text-5xl md:text-7xl font-black text-white tracking-tight leading-none mb-6">
            Explore a{' '}
            <span className="text-transparent bg-clip-text"
              style={{ backgroundImage: 'linear-gradient(135deg,#818cf8,#c084fc)' }}>
              practice
            </span>{' '}
            ballot
          </h1>

          <p className="text-xl text-slate-300 max-w-2xl mx-auto leading-relaxed mb-12">
            Try the recording process with a fictional profile. This demo cannot guarantee anonymity or verify an election result.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              onClick={() => navigate('/login')}
              className="group relative inline-flex items-center justify-center gap-3 px-8 py-5 rounded-2xl font-bold text-lg text-white overflow-hidden transition-all duration-300 hover:scale-105"
              style={{
                background: 'linear-gradient(135deg,#6366f1,#4f46e5)',
                boxShadow: '0 8px 32px rgba(99,102,241,0.45)',
              }}
              aria-label="Start voting"
            >
              <span className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity" />
              🗳️ Start Voting
              <svg className="w-5 h-5 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </button>

            <button
              onClick={() => navigate('/verify')}
              className="inline-flex items-center justify-center gap-3 px-8 py-5 rounded-2xl font-bold text-lg text-white border border-white/20 bg-white/10 backdrop-blur-sm hover:bg-white/20 transition-all duration-300 hover:scale-105"
              aria-label="Verify your vote receipt"
            >
              🔍 Verify My Vote
            </button>
          </div>
        </div>

        {/* Stats Row */}
        <div className="mx-auto max-w-4xl mt-20 grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { value: '256-bit', label: 'AES Encryption' },
            { value: '10', label: 'Test profiles' },
            { value: '1', label: 'Demo kiosk' },
            { value: '0', label: 'Official votes' },
          ].map(stat => (
            <div key={stat.label}
              className="py-6 px-4 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm text-center hover:bg-white/10 transition-colors">
              <p className="text-3xl font-black text-white mb-1">{stat.value}</p>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="relative z-10 py-20 px-6">
        <div className="mx-auto max-w-6xl">
          <div className="text-center mb-14">
            <p className="text-indigo-400 font-bold uppercase tracking-widest text-sm mb-3">The Process</p>
            <h2 className="text-4xl font-black text-white">How Voting Works</h2>
          </div>
          <div className="grid md:grid-cols-5 gap-4">
            {STEPS.map((s, i) => (
              <div key={s.step}
                className="relative p-6 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm hover:bg-white/10 transition-all duration-300 group">
                {i < STEPS.length - 1 && (
                  <div className="hidden md:block absolute top-10 -right-2 w-4 h-0.5 bg-gradient-to-r from-indigo-500/50 to-transparent z-10" />
                )}
                <div className="text-3xl font-black text-indigo-500/30 mb-3">{s.step}</div>
                <h3 className="font-bold text-white text-sm mb-2 group-hover:text-indigo-300 transition-colors">{s.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── SECURITY FEATURES ── */}
      <section className="relative z-10 py-20 px-6">
        <div className="mx-auto max-w-6xl">
          <div className="text-center mb-14">
            <p className="text-indigo-400 font-bold uppercase tracking-widest text-sm mb-3">Security Architecture</p>
            <h2 className="text-4xl font-black text-white">Built for Trust</h2>
            <p className="text-slate-400 mt-3 max-w-xl mx-auto">Every layer of the system is designed for verifiability, privacy, and resilience.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map(f => (
              <div key={f.title}
                className="p-6 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm hover:bg-white/10 hover:border-indigo-500/30 transition-all duration-300 group">
                <div className="text-3xl mb-4">{f.icon}</div>
                <h3 className="font-bold text-white mb-2 group-hover:text-indigo-300 transition-colors">{f.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="relative z-10 border-t border-white/10 py-10 px-6 text-center">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-6 text-sm text-slate-500 mb-6">
          <button onClick={() => navigate('/verify')} className="hover:text-white transition-colors">Receipt Verification</button>
          <button onClick={() => navigate('/results')} className="hover:text-white transition-colors">Election Results</button>
          <button onClick={() => navigate('/login')} className="hover:text-white transition-colors">Voting Kiosk</button>
        </div>
        <p className="text-xs text-slate-600">
          © 2026 VotingRights. Local simulation.
          Built in compliance with ECI guidelines.
        </p>
      </footer>
    </div>
  )
}
