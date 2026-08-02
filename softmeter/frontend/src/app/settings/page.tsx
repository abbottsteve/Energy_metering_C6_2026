'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, API_BASE } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { useLive } from '@/store/live';

export default function SettingsPage() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const connected = useLive((s) => s.connected);
  const [apiStatus, setApiStatus] = useState<'checking' | 'ok' | 'down'>('checking');

  useEffect(() => {
    api('/meters')
      .then(() => setApiStatus('ok'))
      .catch(() => setApiStatus('down'));
  }, []);

  const signOut = () => {
    logout();
    router.push('/login');
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-xl font-semibold">Settings</h1>

      <div className="card">
        <h2 className="mb-3 text-sm font-semibold">Account</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-mute">Username</dt>
            <dd>{user?.username ?? 'guest'}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-mute">Role</dt>
            <dd className="capitalize">{user?.role ?? 'viewer'}</dd>
          </div>
        </dl>
        {user ? (
          <button className="btn-danger mt-4" onClick={signOut}>
            Sign out
          </button>
        ) : (
          <button className="btn-primary mt-4" onClick={() => router.push('/login')}>
            Sign in
          </button>
        )}
      </div>

      <div className="card">
        <h2 className="mb-3 text-sm font-semibold">System status</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-mute">Backend API</dt>
            <dd>
              <span className={`inline-flex items-center gap-1.5 ${apiStatus === 'ok' ? 'text-energy' : apiStatus === 'down' ? 'text-critical' : 'text-amber'}`}>
                <span className={`inline-block h-2 w-2 rounded-full ${apiStatus === 'ok' ? 'bg-energy' : apiStatus === 'down' ? 'bg-critical' : 'bg-amber'}`} />
                {apiStatus}
              </span>
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-mute">Live stream (SSE)</dt>
            <dd>
              <span className={`inline-flex items-center gap-1.5 ${connected ? 'text-energy' : 'text-critical'}`}>
                <span className={`inline-block h-2 w-2 rounded-full ${connected ? 'bg-energy' : 'bg-critical'}`} />
                {connected ? 'connected' : 'disconnected'}
              </span>
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-mute">API base</dt>
            <dd className="text-mute">{API_BASE || '(same origin)'}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
