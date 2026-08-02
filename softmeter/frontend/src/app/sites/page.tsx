'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import StatusBadge from '@/components/StatusBadge';
import { api } from '@/lib/api';
import { useAuth } from '@/store/auth';
import type { Site } from '@/lib/types';

export default function SitesPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const user = useAuth((s) => s.user);
  const canEdit = user?.role === 'admin';

  const load = useCallback(() => {
    api<Site[]>('/sites?withMeters=true').then(setSites).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const create = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError('');
    try {
      await api('/sites', {
        method: 'POST',
        body: JSON.stringify({ name: String(fd.get('name')), timezone: String(fd.get('timezone')) || undefined }),
      });
      setShowForm(false);
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const remove = async (s: Site) => {
    if (!confirm(`Delete site "${s.name}"? Meters are unassigned (not deleted).`)) return;
    await api(`/sites/${s.id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Sites</h1>
        {canEdit && (
          <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Cancel' : '+ Add site'}
          </button>
        )}
      </div>

      {showForm && (
        <form className="card grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={create}>
          <div>
            <label className="label">Name *</label>
            <input name="name" required className="input" placeholder="Factory A" />
          </div>
          <div>
            <label className="label">Timezone</label>
            <input name="timezone" className="input" placeholder="UTC" />
          </div>
          {error && <div className="text-sm text-critical sm:col-span-2">{error}</div>}
          <div className="flex items-end">
            <button type="submit" className="btn-primary">
              Create
            </button>
          </div>
        </form>
      )}

      {sites.length === 0 ? (
        <div className="card py-10 text-center text-sm text-mute">No sites yet</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {sites.map((s) => (
            <div key={s.id} className="card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">{s.name}</h2>
                  <div className="text-xs text-mute">
                    {s.timezone} · {s.meter_count ?? 0} meters
                  </div>
                </div>
                {canEdit && (
                  <button className="text-xs text-critical hover:underline" onClick={() => remove(s)}>
                    delete
                  </button>
                )}
              </div>
              {s.meters && s.meters.length > 0 ? (
                <ul className="mt-3 space-y-1.5">
                  {s.meters.map((m) => (
                    <li key={m.id}>
                      <Link
                        href={`/meters/${m.id}`}
                        className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-surface"
                      >
                        <span className="text-sm">{m.name}</span>
                        <span className="flex items-center gap-2">
                          <span className="text-xs text-mute">{m.external_id}</span>
                          <StatusBadge status={m.status} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-3 text-sm text-mute">No meters assigned</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
