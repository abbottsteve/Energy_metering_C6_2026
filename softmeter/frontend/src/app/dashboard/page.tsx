'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SummaryCard from '@/components/SummaryCard';
import MeterCard from '@/components/MeterCard';
import LoadCurveChart, { type Granularity } from '@/components/LoadCurveChart';
import AlertsPanel from '@/components/AlertsPanel';
import { api } from '@/lib/api';
import { fmtEnergy, fmtPower } from '@/lib/format';
import { useLive } from '@/store/live';
import { useAlerts } from '@/store/alerts';
import type { Alert, Meter, SummaryPoint } from '@/lib/types';

export default function DashboardPage() {
  const [meters, setMeters] = useState<Meter[]>([]);
  const [summary, setSummary] = useState<SummaryPoint[]>([]);
  const [granularity, setGranularity] = useState<Granularity>('15m');
  const [from] = useState(() => new Date(Date.now() - 24 * 3600 * 1000).toISOString());
  const snapshots = useLive((s) => s.snapshots);
  const latest = useAlerts((s) => s.latest);

  const load = useCallback(() => {
    api<Meter[]>('/meters').then(setMeters).catch(() => {});
    api<SummaryPoint[]>(`/telemetry/summary?from=${encodeURIComponent(from)}&granularity=${granularity}`)
      .then((r) => setSummary(r))
      .catch(() => {});
  }, [from, granularity]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const totalPower = meters.reduce((acc, m) => acc + (m.live?.powerActive ?? 0), 0);
  const totalEnergy = meters.reduce((acc, m) => acc + (m.live?.energyImportKwh ?? 0), 0);
  const onlineCount = meters.filter((m) => m.status === 'online').length;

  const merged = meters.map((m) => (snapshots[m.id] ? { ...m, live: snapshots[m.id] } : m));
  const curve = summary.map((p) => ({
    time: p.time,
    power: p.power_active ?? null,
    voltage: p.voltage ?? null,
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SummaryCard
          label="Total Active Power"
          value={fmtPower(totalPower)}
          sub={`${onlineCount}/${meters.length} meters online`}
          color="#007BFF"
        />
        <SummaryCard
          label="Total Energy"
          value={fmtEnergy(totalEnergy)}
          sub="last known readings"
          color="#00C853"
        />
        <SummaryCard
          label="Meters Online"
          value={`${onlineCount}/${meters.length}`}
          sub="status from heartbeats"
          color="#00C853"
        />
        <SummaryCard
          label="Active Alerts"
          value={String(latest.filter((a) => !a.acknowledged).length)}
          sub="unacknowledged"
          color="#D50000"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="card xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Load Curve — last 24h</h2>
            <span className="text-xs text-mute">all meters</span>
          </div>
          <LoadCurveChart
            data={curve}
            granularity={granularity}
            onGranularity={setGranularity}
            series={[
              { key: 'power', name: 'Active Power', color: '#007BFF', kind: 'area', unit: fmtPower },
            ]}
            height={240}
          />
        </div>
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Alerts</h2>
            <Link href="/alerts" className="text-xs text-electric hover:underline">
              view all
            </Link>
          </div>
          <AlertsPanel alerts={latest} compact />
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Live Meters</h2>
          <Link href="/meters" className="text-xs text-electric hover:underline">
            view all
          </Link>
        </div>
        {merged.length === 0 ? (
          <div className="card py-10 text-center text-sm text-mute">
            No meters yet — telemetry will register meters automatically
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {merged.map((m) => (
              <MeterCard key={m.id} meter={m} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
