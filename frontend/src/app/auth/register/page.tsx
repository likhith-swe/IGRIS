'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore, hydrateAuth, type AuthUser } from '../../../store/auth';
import { API_BASE_URL, getErrorMessage } from '../../../lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const { setAuth, isAuthenticated } = useAuthStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void hydrateAuth();
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      router.push('/dashboard');
    }
  }, [isAuthenticated, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) {
      setError('Please fill in all fields.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });

      const data = (await res.json()) as { user?: AuthUser; accessToken?: string; error?: string };
      if (!res.ok || !data.user || !data.accessToken) {
        throw new Error(data.error || 'Failed to create account.');
      }

      setAuth(data.user, data.accessToken);
      router.push('/dashboard');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Unable to reach registration server.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center px-4 animate-fade-in relative">
      <div className="w-full max-w-sm card bg-white/95 border border-white/80 rounded-2xl p-8 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="w-10 h-10 rounded-xl bg-[#7c3aed]/10 text-[#7c3aed] font-bold text-xl flex items-center justify-center mx-auto mb-2 font-heading">
            ⚡
          </div>
          <h1 className="text-2xl font-bold text-[#1a1a2e] font-heading">Create Account</h1>
          <p className="text-xs font-semibold text-slate-500 mt-1">Join IGRIS Trading Platform</p>
        </div>

        {error && (
          <div className="mb-6 p-3 rounded-xl bg-[#ef4444]/10 border border-[#ef4444]/20 text-[#ef4444] text-xs font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[#1a1a2e] font-medium focus:outline-none focus:border-[#7c3aed] focus:ring-2 focus:ring-[#7c3aed]/10 transition-all"
              placeholder="Operator Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[#1a1a2e] font-medium focus:outline-none focus:border-[#7c3aed] focus:ring-2 focus:ring-[#7c3aed]/10 transition-all"
              placeholder="operator@igrisquant.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              className="w-full bg-slate-50/80 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-[#1a1a2e] font-medium focus:outline-none focus:border-[#7c3aed] focus:ring-2 focus:ring-[#7c3aed]/10 transition-all"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-white font-bold text-sm shadow-md shadow-[#7c3aed]/25 transition-all disabled:opacity-50 mt-2 cursor-pointer"
          >
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="text-xs font-semibold text-slate-500 mt-8 text-center">
          Already have an account?{' '}
          <Link href="/auth/login" className="text-[#7c3aed] hover:underline font-bold">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
