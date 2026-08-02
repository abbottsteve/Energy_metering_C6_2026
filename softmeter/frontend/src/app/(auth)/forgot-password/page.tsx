'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import Logo from '@/components/Logo';
import AuthField from '@/components/AuthField';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [username, setUsername] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const request = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setUsername(String(fd.get('username')).trim().toLowerCase());
    setError('');
    setBusy(true);
    try {
      const res = await api<{ code: string; expiresInMinutes: number }>('/auth/request-password-reset', {
        method: 'POST',
        body: JSON.stringify({ username: String(fd.get('username')) }),
      });
      setResetCode(res.code);
      setStep('reset');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const reset = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get('newPassword'));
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
      await api('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          username,
          code: String(fd.get('code')),
          newPassword: password,
        }),
      });
      setStep('done');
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
              Reset your password
            </h2>
            <p className="mt-1 text-base text-brand-on-surface-variant">
              {step === 'request' && 'Enter your username to get a reset code'}
              {step === 'reset' && 'Enter the code and choose a new password'}
              {step === 'done' && 'All set'}
            </p>
          </div>

          {step === 'request' && (
            <form className="space-y-5" onSubmit={request}>
              <AuthField
                label="Username"
                name="username"
                placeholder="your-username"
                autoComplete="username"
                autoFocus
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
                {busy ? 'Sending…' : 'Send Reset Code'}
              </button>
            </form>
          )}

          {step === 'reset' && (
            <form className="space-y-5" onSubmit={reset}>
              <div className="rounded-xl border border-brand-primary/30 bg-brand-surface-container-high px-4 py-3 text-center">
                <div className="text-xs font-bold uppercase tracking-wider text-brand-on-surface-variant">
                  Your reset code
                </div>
                <div className="mt-1 text-3xl font-bold tracking-[0.4em] text-brand-primary">
                  {resetCode}
                </div>
                <div className="mt-1 text-xs text-brand-on-surface-variant">
                  Expires in 15 minutes · delivered by email in production
                </div>
              </div>
              <AuthField
                label="Reset code"
                name="code"
                placeholder="6-digit code"
                autoComplete="one-time-code"
                autoFocus
              />
              <AuthField
                label="New password"
                name="newPassword"
                type="password"
                placeholder="At least 8 characters"
                autoComplete="new-password"
                minLength={8}
              />
              <AuthField
                label="Confirm new password"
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
                {busy ? 'Updating…' : 'Update Password'}
              </button>
            </form>
          )}

          {step === 'done' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-energy/40 bg-energy/10 px-4 py-3 text-center text-sm font-medium text-[#00803c]">
                Password updated. You can now sign in with your new password.
              </div>
              <Link
                href="/login"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-primary to-brand-primary-container text-base font-semibold text-brand-on-primary shadow-md transition-all hover:shadow-lg"
              >
                Back to Sign In
              </Link>
            </div>
          )}

          <p className="mt-6 text-center text-base text-brand-on-surface-variant">
            Remembered it?{' '}
            <Link href="/login" className="font-bold text-brand-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
