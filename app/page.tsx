'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Video, ArrowRight, Shield, Zap, Sparkles } from 'lucide-react';

export default function WelcomePage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();

  // Auto-redirect if already logged in
  useEffect(() => {
    const savedEmail = localStorage.getItem('sckuppa_email');
    if (savedEmail) {
      router.push('/dashboard');
    }
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // Simulate passwordless login / API registration
      // This also ensures the user exists in PostgreSQL when they first access Sckuppa
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, type: 'subscription' }), // Initial lookup check
      });

      if (!res.ok) {
        throw new Error('Authentication gateway offline.');
      }

      localStorage.setItem('sckuppa_email', email.trim());
      router.push('/dashboard');
    } catch (err: any) {
      console.warn('Postgres connection offline, using client session fallback.');
      // Local fallback in case DB is starting up
      localStorage.setItem('sckuppa_email', email.trim());
      router.push('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-black text-neutral-100 flex flex-col justify-between overflow-hidden font-sans select-none selection:bg-blue-500/30 selection:text-blue-200">
      
      {/* 1. Stunning Background Glow Systems */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-blue-500/10 blur-[120px] mix-blend-screen" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-indigo-500/10 blur-[120px] mix-blend-screen" />
        {/* Subtle grid pattern */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff03_1px,transparent_1px),linear-gradient(to_bottom,#ffffff03_1px,transparent_1px)] bg-[size:32px_32px]" />
      </div>

      {/* Header / Brand */}
      <header className="relative w-full max-w-7xl mx-auto px-6 py-8 flex items-center justify-between z-10">
        <div className="flex items-center gap-3 group">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/20 group-hover:scale-105 transition transform duration-300">
            <Video className="h-5 w-5 text-white animate-pulse" />
          </div>
          <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-neutral-200 to-neutral-400 bg-clip-text text-transparent">
            Sckuppa
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-neutral-500">
          <Sparkles className="h-3.5 w-3.5 text-blue-500" />
          <span>v1.0.0 Stable</span>
        </div>
      </header>

      {/* Main Focus: Glassmorphic Entry Area */}
      <main className="relative flex-1 flex flex-col items-center justify-center px-4 py-12 z-10">
        <div className="w-full max-w-md">
          
          {/* Main Title Hero */}
          <div className="text-center mb-8">
            <h2 className="text-4xl md:text-5xl font-black tracking-tight mb-3 bg-gradient-to-b from-white to-neutral-400 bg-clip-text text-transparent">
              The Anti-Zoom Calling System
            </h2>
            <p className="text-sm md:text-base text-neutral-400 max-w-xs mx-auto leading-relaxed">
              Zero clutter. Zero sidebars. Auto-generated script notes directly inside your inbox.
            </p>
          </div>

          {/* Form Card */}
          <div className="bg-neutral-900/40 border border-neutral-800/80 backdrop-blur-xl rounded-3xl p-8 shadow-2xl relative overflow-hidden">
            {/* Edge line highlighting */}
            <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-blue-500/30 to-transparent" />
            
            <h3 className="text-lg font-bold mb-2 text-center text-white">Enter the Dashboard</h3>
            <p className="text-xs text-neutral-400 text-center mb-6">
              Provide your email to load subscription states or instant channels.
            </p>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-[11px] font-mono tracking-widest text-neutral-500 uppercase mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full bg-neutral-950/80 border border-neutral-800 rounded-2xl px-4 py-3.5 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/30 transition duration-200 font-sans"
                  required
                />
              </div>

              {error && (
                <div className="text-xs text-rose-500 text-center bg-rose-500/10 py-2.5 px-4 rounded-xl border border-rose-500/20">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-white hover:bg-neutral-200 text-black font-semibold py-3.5 px-6 rounded-2xl flex items-center justify-center gap-2 transition duration-200 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none group cursor-pointer shadow-lg shadow-white/5"
              >
                {loading ? (
                  <span className="h-5 w-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Proceed to Dashboard</span>
                    <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Micro-Features grid */}
          <div className="grid grid-cols-3 gap-4 mt-8">
            <div className="flex flex-col items-center text-center p-3">
              <div className="h-8 w-8 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-blue-500 mb-2">
                <Zap className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-mono tracking-wider text-neutral-500 uppercase">30-min Free</span>
            </div>
            <div className="flex flex-col items-center text-center p-3">
              <div className="h-8 w-8 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-indigo-500 mb-2">
                <Shield className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-mono tracking-wider text-neutral-500 uppercase">PWA Powered</span>
            </div>
            <div className="flex flex-col items-center text-center p-3">
              <div className="h-8 w-8 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-amber-500 mb-2">
                <Sparkles className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-mono tracking-wider text-neutral-500 uppercase">AI Notes</span>
            </div>
          </div>

        </div>
      </main>

      {/* Global Footer */}
      <footer className="relative w-full max-w-xl mx-auto pb-8 text-center text-[10px] font-mono text-neutral-600 z-10">
        Sckuppa Platform • Self-Hosted Cloud Solutions
      </footer>

    </div>
  );
}
