'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import MeterCard from '@/components/MeterCard';
import { api } from '@/lib/api';
import { useLive } from '@/store/live';
import { useAuth } from '@/store/auth';
import type { Meter } from '@/lib/types';

export default function MetersPage() {
  const router = useRouter();
  const [meters, setMeters] = useState<Meter[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const user = useAuth((s) => s.user);
  const canEdit = !!user;
  const snapshots = useLive((s) => s.snapshots);

  const load = useCallback(() => {
    api<Meter[]>('/meters').then(setMeters).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  const register = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError('');
    try {
      await api('/meters', {
        method: 'POST',
        body: JSON.stringify({
          external_id: String(fd.get('external_id')),
          name: String(fd.get('name')) || String(fd.get('device_id')),
          device_id: String(fd.get('device_id')),
          site_id: fd.get('site_id') ? Number(fd.get('site_id')) : null,
          dev_eui: String(fd.get('dev_eui')) || undefined,
        }),
      });
      setShowForm(false);
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const removeMeter = async (m: Meter) => {
    const devInfo = m.device_id ? ` (Device: ${m.device_id})` : '';
    if (!confirm(`Remove meter "${m.name}"${devInfo}?\n\nThis deletes its telemetry history.`)) {
      return;
    }
    setError('');
    try {
      await api(`/meters/${m.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(`Could not remove ${m.name}: ${(err as Error).message}`);
    }
  };

  const merged = meters.map((m) => (snapshots[m.id] ? { ...m, live: snapshots[m.id] } : m));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Meters</h1>
        {canEdit && (
          <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Cancel' : '+ Register meter'}
          </button>
        )}
      </div>

      {showForm && (
        <form className="card" onSubmit={register}>
          <h2 className="mb-4 text-sm font-semibold">Register the device assigned to you</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label">Device ID (LoRa) *</label>
              <input name="device_id" required className="input" placeholder="smart-energy-meter" />
            </div>
            <div>
              <label className="label">Dev EUI</label>
              <input name="dev_eui" className="input" placeholder="70B3D57ED0000001" />
            </div>
            <div>
              <label className="label">External ID *</label>
              <input name="external_id" required className="input" placeholder="MTR-001" />
            </div>
            <div>
              <label className="label">Name</label>
              <input name="name" className="input" placeholder="My meter" />
            </div>
            <div>
              <label className="label">Site ID</label>
              <input name="site_id" type="number" className="input" placeholder="1" />
            </div>
            {error && <div className="text-sm text-critical sm:col-span-2">{error}</div>}
            <div className="flex items-end sm:col-span-2 lg:col-span-4">
              <button type="submit" className="btn-primary">
                Register
              </button>
            </div>
          </div>
        </form>
      )}

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Registered meters</h2>
          <button className="btn-ghost" onClick={() => router.push('/sites')}>
            Manage sites →
          </button>
        </div>
        {merged.length === 0 ? (
          <div className="card py-10 text-center text-sm text-mute">
            No meters registered yet — use “Register meter” to add the device assigned to you.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {merged.map((m) => (
              <MeterCard key={m.id} meter={m} onDelete={canEdit ? removeMeter : undefined} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
