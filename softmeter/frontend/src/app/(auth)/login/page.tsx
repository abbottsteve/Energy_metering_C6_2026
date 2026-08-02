'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';
import Logo from '@/components/Logo';
import AuthField from '@/components/AuthField';
import type { LoginResponse } from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const setSession = useAuth((s) => s.setSession);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError('');
    setNote('');
    setBusy(true);
    try {
      const res = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: String(fd.get('username')), password: String(fd.get('password')) }),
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
              Soft Energy Meter
            </h2>
            <p className="mt-1 text-base text-brand-on-surface-variant">Sign in to your account</p>
          </div>

          <form className="space-y-5" onSubmit={submit}>
            <AuthField
              label="Username"
              name="username"
              placeholder="your-username"
              autoComplete="username"
              autoFocus
            />
            <AuthField
              label="Password"
              name="password"
              type="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              right={
                <Link
                  href="/forgot-password"
                  className="text-xs font-bold uppercase tracking-wider text-brand-primary hover:underline"
                  style={{ letterSpacing: '0.05em' }}
                >
                  Forgot?
                </Link>
              }
            />

            {error && (
              <div className="rounded-xl border border-brand-error-container bg-brand-error-container px-4 py-2.5 text-sm font-medium text-brand-on-error-container">
                {error}
              </div>
            )}
            {note && (
              <div className="rounded-xl border border-brand-outline-variant bg-brand-surface-container-high px-4 py-2.5 text-sm text-brand-on-surface-variant">
                {note}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-primary to-brand-primary-container text-base font-semibold text-brand-on-primary shadow-md transition-all hover:shadow-lg disabled:opacity-60"
            >
              {busy ? 'Signing in…' : 'Sign In'}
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

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent via-brand-outline-variant to-transparent" />
            <span className="shrink-0 text-xs font-bold uppercase tracking-wider text-brand-on-surface-variant">
              or continue with
            </span>
            <div className="h-px flex-1 bg-gradient-to-r from-transparent via-brand-outline-variant to-transparent" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setNote('Google sign-in is not configured on this deployment.')}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-brand-outline-variant bg-white text-base text-brand-on-surface transition-colors hover:bg-brand-surface-container-high"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Google
            </button>
            <button
              type="button"
              onClick={() => setNote('Apple sign-in is not configured on this deployment.')}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-brand-outline-variant bg-white text-base text-brand-on-surface transition-colors hover:bg-brand-surface-container-high"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
              </svg>
              Apple
            </button>
          </div>

          <p className="mt-6 text-center text-base text-brand-on-surface-variant">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="font-bold text-brand-primary hover:underline">
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
