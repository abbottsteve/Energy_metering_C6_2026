'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Gauge from '@/components/Gauge';
import LoadCurveChart, { type Granularity } from '@/components/LoadCurveChart';
import AlertsPanel from '@/components/AlertsPanel';
import StatusBadge from '@/components/StatusBadge';
import SeverityTag from '@/components/SeverityTag';
import { api } from '@/lib/api';
import { fmtAgo, fmtEnergy, fmtFreq, fmtPf, fmtPower, fmtTime } from '@/lib/format';
import { useLive } from '@/store/live';
import { useAuth } from '@/store/auth';
import type { Alert, HistoryPoint, Meter } from '@/lib/types';

export default function MeterDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [meter, setMeter] = useState<Meter | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [granularity, setGranularity] = useState<Granularity>('1m');
  const [range, setRange] = useState('1h');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const snapshots = useLive((s) => s.snapshots);
  const user = useAuth((s) => s.user);
  const canEdit = !!user;

  const loadMeter = useCallback(() => {
    api<Meter>(`/meters/${id}`)
      .then((m) => setMeter(m))
      .catch(() => setNotFound(true));
  }, [id]);

  useEffect(() => {
    loadMeter();
    const t = setInterval(loadMeter, 30_000);
    return () => clearInterval(t);
  }, [loadMeter]);

  useEffect(() => {
    const from = new Date(Date.now() - Number(range) * 3600 * 1000).toISOString();
    api<HistoryPoint[]>(`/meters/${id}/history?from=${encodeURIComponent(from)}&granularity=${granularity}`)
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [id, granularity, range]);

  useEffect(() => {
    api<{ alerts: Alert[] }>(`/alerts?meterId=${id}&limit=50`)
      .then((r) => setAlerts(r.alerts))
      .catch(() => {});
  }, [id]);

  if (notFound) {
    return <div className="card py-10 text-center text-sm text-mute">Meter not found</div>;
  }

  if (!meter) {
    return <div className="card py-10 text-center text-sm text-mute">Loading…</div>;
  }

  const live = snapshots[id] ?? meter.live ?? null;

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError('');
    try {
      const updated = await api<Meter>(`/meters/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: String(fd.get('name')),
          external_id: String(fd.get('external_id')),
          device_id: String(fd.get('device_id')) || undefined,
          site_id: fd.get('site_id') ? Number(fd.get('site_id')) : null,
          dev_eui: String(fd.get('dev_eui')) || undefined,
        }),
      });
      setMeter(updated);
      setEditing(false);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const remove = async () => {
    if (
      !confirm(
        `Remove meter ${meter.name}? This deletes its telemetry and it will NOT be re-registered automatically when it transmits again.`,
      )
    )
      return;
    await api(`/meters/${id}`, { method: 'DELETE' });
    window.location.href = '/meters';
  };

  const chart = history.map((p) => ({
    time: p.time,
    power: p.power_active,
    voltage: p.voltage,
    current: p.current,
    energy: p.energy_import_kwh,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/meters" className="text-sm text-mute hover:text-ink">
          ← Meters
        </Link>
        <span className="text-mute">/</span>
        <h1 className="text-xl font-semibold">{meter.name}</h1>
        <StatusBadge status={live?.status ?? meter.status} />
        <span className="text-xs text-mute">{meter.external_id}</span>
        {canEdit && (
          <button className="btn-ghost ml-auto" onClick={() => setEditing((v) => !v)}>
            {editing ? 'Cancel' : 'Edit'}
          </button>
        )}
      </div>

      {meter.status === 'offline' && (
        <div className="rounded-lg border border-critical/50 bg-critical/10 px-4 py-3 text-sm text-critical">
          Meter is offline — last seen {fmtAgo(meter.last_seen)}
        </div>
      )}

      {editing ? (
        <form className="card grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={save}>
          <div>
            <label className="label">Name</label>
            <input name="name" defaultValue={meter.name} className="input" />
          </div>
          <div>
            <label className="label">External ID</label>
            <input name="external_id" defaultValue={meter.external_id} className="input" required />
          </div>
          <div>
            <label className="label">Device ID (LoRa)</label>
            <input name="device_id" defaultValue={meter.device_id ?? ''} className="input" />
          </div>
          <div>
            <label className="label">Dev EUI</label>
            <input name="dev_eui" defaultValue={meter.dev_eui ?? ''} className="input" />
          </div>
          <div>
            <label className="label">Site ID</label>
            <input name="site_id" type="number" defaultValue={meter.site_id ?? ''} className="input" />
          </div>
          {error && <div className="text-sm text-critical">{error}</div>}
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn-primary" type="submit">
              Save
            </button>
            <button className="btn-danger" type="button" onClick={remove}>
              Delete meter
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Gauge
              label="Active Power (W)"
              value={live?.powerActive}
              display={fmtPower(live?.powerActive)}
              max={5000}
              thresholds={[{ at: 0.8, color: '#FFB300' }, { at: 0.95, color: '#D50000' }]}
            />
            <Gauge
              label="Voltage (V)"
              value={live?.voltage}
              display={live ? `${live.voltage.toFixed(1)} V` : '—'}
              min={170}
              max={260}
              thresholds={[{ at: 0.33, color: '#FFB300' }, { at: 0.42, color: '#D50000' }, { at: 0.5, color: '#00C853' }, { at: 0.58, color: '#FFB300' }, { at: 0.66, color: '#D50000' }]}
            />
            <Gauge
              label="Current (A)"
              value={live?.current}
              display={live ? `${live.current.toFixed(2)} A` : '—'}
              max={100}
              thresholds={[{ at: 0.8, color: '#FFB300' }, { at: 0.95, color: '#D50000' }]}
            />
            <Gauge
              label="Frequency (Hz)"
              value={live?.frequency}
              display={live ? `${live.frequency.toFixed(2)} Hz` : '—'}
              min={47}
              max={52}
              thresholds={[{ at: 0.5, color: '#00C853' }]}
            />
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="card">
              <div className="text-xs text-mute">Reactive Power</div>
              <div className="tabular mt-1 text-lg font-semibold">{fmtPower(live?.powerReactive)}</div>
            </div>
            <div className="card">
              <div className="text-xs text-mute">Power Factor</div>
              <div className="tabular mt-1 text-lg font-semibold">{fmtPf(live?.powerFactor)}</div>
            </div>
            <div className="card">
              <div className="text-xs text-mute">Energy (import)</div>
              <div className="tabular mt-1 text-lg font-semibold text-energy">{fmtEnergy(live?.energyImportKwh)}</div>
            </div>
            <div className="card">
              <div className="text-xs text-mute">RF Link</div>
              <div className="tabular mt-1 text-lg font-semibold">
                {live ? `${live.rssi.toFixed(0)} dBm · ${live.snr.toFixed(1)} dB` : '—'}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">History</h2>
              <div className="flex items-center gap-1">
                {['1h', '24h', '168h'].map((r) => (
                  <button
                    key={r}
                    onClick={() => setRange(r)}
                    className={`rounded-md px-2 py-1 text-xs font-medium ${range === r ? 'bg-electric text-white' : 'text-mute hover:text-ink'}`}
                  >
                    {r === '168h' ? '7d' : r === '1h' ? '1h' : '24h'}
                  </button>
                ))}
              </div>
            </div>
            <LoadCurveChart
              data={chart}
              granularity={granularity}
              onGranularity={setGranularity}
              series={[
                { key: 'power', name: 'Active Power', color: '#007BFF', kind: 'area', unit: fmtPower },
                { key: 'voltage', name: 'Voltage', color: '#00C853', kind: 'line', unit: (v) => `${v.toFixed(1)} V` },
                { key: 'current', name: 'Current', color: '#FFB300', kind: 'line', unit: (v) => `${v.toFixed(2)} A` },
                { key: 'energy', name: 'Energy', color: '#9CA3AF', kind: 'line', unit: fmtEnergy },
              ]}
              height={280}
            />
          </div>
        </>
      )}

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Alerts for this meter</h2>
          <Link href="/alerts" className="text-xs text-electric hover:underline">
            view all
          </Link>
        </div>
        <AlertsPanel
          alerts={alerts}
          onAcknowledge={(aid) => setAlerts((prev) => prev.map((a) => (a.id === aid ? { ...a, acknowledged: true } : a)))}
        />
      </div>

      <div className="card text-xs text-mute">
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          <span>Last update: <span className="text-ink">{fmtTime(live?.ts ?? meter.last_seen)}</span></span>
          <span>Device ID: <span className="text-ink">{meter.device_id ?? '—'}</span></span>
          <span>Dev EUI: <span className="tabular text-ink">{meter.dev_eui ?? '—'}</span></span>
          <span>Site: <span className="text-ink">{meter.site_name ?? '—'}</span></span>
          <span>Health (failed regs): <span className="text-ink">{live?.health ?? 0}</span></span>
          <span>Phase count: <span className="text-ink">{meter.phase_count}</span></span>
        </div>
        {alerts.filter((a) => !a.acknowledged).length > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <SeverityTag severity="critical" />
            <span>{alerts.filter((a) => !a.acknowledged).length} unacknowledged alert(s)</span>
          </div>
        )}
      </div>
    </div>
  );
}
