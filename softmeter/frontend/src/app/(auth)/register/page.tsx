'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';
import Logo from '@/components/Logo';
import AuthField from '@/components/AuthField';
import type { LoginResponse } from '@/lib/types';

export default function RegisterPage() {
  const router = useRouter();
  const setSession = useAuth((s) => s.setSession);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const username = String(fd.get('username')).trim().toLowerCase();
    const password = String(fd.get('password'));
    const confirm = String(fd.get('confirm'));
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    setBusy(true);
    try {
      await api('/auth/register', { method: 'POST', body: JSON.stringify({ username, password }) });
      const res = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setSession(res.token, res.user);
      router.push('/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="animate-fade-in mx-auto w-full max-w-[420px]">
        <div className="rounded-2xl border border-brand-outline-variant/50 bg-white p-8 shadow-xl md:p-10">
          <div className="mb-8 text-center">
            <div className="animate-float mb-4 inline-flex">
              <Logo size={80} />
            </div>
            <h2 className="text-[32px] font-bold leading-10 tracking-tight text-brand-on-surface">
              Create your account
            </h2>
            <p className="mt-1 text-base text-brand-on-surface-variant">
              Join the Soft Energy Meter platform
            </p>
          </div>

          <form className="space-y-5" onSubmit={submit}>
            <AuthField
              label="Username"
              name="username"
              placeholder="your-username"
              autoComplete="username"
              minLength={3}
              autoFocus
            />
            <AuthField
              label="Password"
              name="password"
              type="password"
              placeholder="At least 8 characters"
              autoComplete="new-password"
              minLength={8}
            />
            <AuthField
              label="Confirm password"
              name="confirm"
              type="password"
              placeholder="Repeat your password"
              autoComplete="new-password"
              minLength={8}
            />

            {error && (
              <div className="rounded-xl border border-brand-error-container bg-brand-error-container px-4 py-2.5 text-sm font-medium text-brand-on-error-container">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-primary to-brand-primary-container text-base font-semibold text-brand-on-primary shadow-md transition-all hover:shadow-lg disabled:opacity-60"
            >
              {busy ? 'Creating account…' : 'Create Account'}
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 12h14m-6-6 6 6-6 6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </form>

          <p className="mt-6 text-center text-base text-brand-on-surface-variant">
            Already have an account?{' '}
            <Link href="/login" className="font-bold text-brand-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
