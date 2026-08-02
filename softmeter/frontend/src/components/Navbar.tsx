'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useLiveStream, useLive } from '@/store/live';
import { useAuth } from '@/store/auth';
import { useAlerts } from '@/store/alerts';
import { api } from '@/lib/api';
import type { Alert } from '@/lib/types';

const LINKS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/meters', label: 'Meters' },
  { href: '/sites', label: 'Sites' },
  { href: '/alerts', label: 'Alerts' },
  { href: '/settings', label: 'Settings' },
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const connected = useLive((s) => s.connected);
  const unread = useAlerts((s) => s.unread);
  const setUnread = useAlerts((s) => s.setUnread);
  const setLatest = useAlerts((s) => s.setLatest);
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const [clock, setClock] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  useLiveStream();

  useEffect(() => {
    const t = setInterval(() => setClock(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (pathname === '/alerts') return;
    api<{ alerts: Alert[]; total: number }>('/alerts?limit=50')
      .then((r) => {
        setUnread(r.alerts.filter((a) => !a.acknowledged).length);
        setLatest(r.alerts.slice(0, 5));
      })
      .catch(() => {});
    const t = setInterval(() => {
      api<{ alerts: Alert[]; total: number }>('/alerts?limit=50')
        .then((r) => {
          setUnread(r.alerts.filter((a) => !a.acknowledged).length);
          setLatest(r.alerts.slice(0, 5));
        })
        .catch(() => {});
    }, 30_000);
    return () => clearInterval(t);
  }, [pathname, setUnread, setLatest]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/forgot-password')
  )
    return null;

  const signOut = () => {
    logout();
    router.push('/login');
  };

  const navLinkClass = (href: string) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
      pathname.startsWith(href) ? 'bg-panel text-ink' : 'text-mute hover:text-ink'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 lg:px-8">
        <Link href="/dashboard" className="flex min-w-0 shrink-0 items-center gap-2">
          <span className="inline-block h-3 w-3 shrink-0 rounded-full bg-energy shadow-[0_0_10px_2px_rgba(0,200,83,0.6)]" />
          <span className="truncate text-base font-semibold tracking-tight sm:text-lg">
            Soft Energy Meter
          </span>
        </Link>
        <nav className="hidden flex-1 items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={navLinkClass(l.href)}>
              {l.label}
              {l.href === '/alerts' && unread > 0 && (
                <span className="ml-1.5 rounded-full bg-critical px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unread}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <span className="hidden items-center gap-1.5 sm:flex">
          <span
            className={`inline-block h-2 w-2 rounded-full ${connected ? 'bg-energy' : 'bg-critical'}`}
          />
          <span className="text-xs text-mute">{connected ? 'live' : 'reconnecting'}</span>
        </span>
        <span className="tabular hidden text-sm text-mute md:block">{clock}</span>
        <span className="hidden text-sm text-mute md:block">{user?.username ?? 'guest'}</span>
        <button className="hidden text-sm text-mute hover:text-ink md:block" onClick={signOut}>
          Sign out
        </button>
        <button
          className="ml-auto rounded-lg p-2 text-mute hover:bg-panel hover:text-ink md:hidden"
          aria-label="Toggle navigation menu"
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>

      {menuOpen && (
        <nav className="border-t border-line bg-surface/95 backdrop-blur md:hidden">
          <div className="mx-auto max-w-7xl space-y-1 px-4 py-3 lg:px-8">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${navLinkClass(l.href)}`}
              >
                {l.label}
                {l.href === '/alerts' && unread > 0 && (
                  <span className="rounded-full bg-critical px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unread}
                  </span>
                )}
              </Link>
            ))}
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3">
              <span className="flex items-center gap-1.5 text-xs text-mute">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${connected ? 'bg-energy' : 'bg-critical'}`}
                />
                {connected ? 'live' : 'reconnecting'}
              </span>
              <span className="text-sm text-mute">{user?.username ?? 'guest'}</span>
              <button className="text-sm text-mute hover:text-ink" onClick={signOut}>
                Sign out
              </button>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
