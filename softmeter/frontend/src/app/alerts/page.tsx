'use client';
import { useCallback, useEffect, useState } from 'react';
import SeverityTag from '@/components/SeverityTag';
import AlertsPanel from '@/components/AlertsPanel';
import { api } from '@/lib/api';
import { fmtTime } from '@/lib/format';
import { useAuth } from '@/store/auth';
import type { Alert } from '@/lib/types';

const SEVERITIES = ['critical', 'warning', 'info'];

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [total, setTotal] = useState(0);
  const [severity, setSeverity] = useState('');
  const [ack, setAck] = useState('');
  const [meterId, setMeterId] = useState('');
  const [page, setPage] = useState(0);
  const limit = 25;
  const user = useAuth((s) => s.user);

  const load = useCallback(() => {
    const q = new URLSearchParams({ limit: String(limit), offset: String(page * limit) });
    if (severity) q.set('severity', severity);
    if (ack) q.set('acknowledged', ack === 'yes' ? 'true' : 'false');
    if (meterId) q.set('meterId', meterId);
    api<{ alerts: Alert[]; total: number }>(`/alerts?${q.toString()}`)
      .then((r) => {
        setAlerts(r.alerts);
        setTotal(r.total);
      })
      .catch(() => {});
  }, [severity, ack, meterId, page]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Alerts</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select className="input w-auto" value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(0); }}>
            <option value="">All severities</option>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select className="input w-auto" value={ack} onChange={(e) => { setAck(e.target.value); setPage(0); }}>
            <option value="">All states</option>
            <option value="no">Unacknowledged</option>
            <option value="yes">Acknowledged</option>
          </select>
          <input
            className="input w-32"
            placeholder="Meter ID"
            value={meterId}
            onChange={(e) => { setMeterId(e.target.value); setPage(0); }}
          />
        </div>
      </div>

      <div className="card">
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-mute">
                <th className="pb-2 pr-3 font-medium">Severity</th>
                <th className="pb-2 pr-3 font-medium">Type</th>
                <th className="pb-2 pr-3 font-medium">Meter</th>
                <th className="pb-2 pr-3 font-medium">Message</th>
                <th className="pb-2 pr-3 font-medium">Time</th>
                <th className="pb-2 font-medium">State</th>
              </tr>
            </thead>
            <tbody>
              {alerts.map((a) => (
                <tr key={a.id} className={`border-b border-line/60 ${a.acknowledged ? 'opacity-50' : ''}`}>
                  <td className="py-2 pr-3"><SeverityTag severity={a.severity} /></td>
                  <td className="py-2 pr-3 capitalize">{a.type.replace(/_/g, ' ')}</td>
                  <td className="py-2 pr-3">{a.meter_name ?? a.external_id}</td>
                  <td className="max-w-md truncate py-2 pr-3 text-mute">{a.message}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">{fmtTime(a.time)}</td>
                  <td className="py-2">{a.acknowledged ? (a.acknowledged_by ? `by ${a.acknowledged_by}` : 'acknowledged') : 'open'}</td>
                </tr>
              ))}
              {alerts.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-mute">
                    No alerts match the filter
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {total > limit && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button className="btn-ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span className="text-mute">
            Page {page + 1} of {Math.max(1, Math.ceil(total / limit))} · {total} total
          </span>
          <button
            className="btn-ghost"
            disabled={(page + 1) * limit >= total}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}

      <AlertsPanel
        alerts={alerts.slice(0, 3)}
        onAcknowledge={(aid) => {
          setAlerts((prev) => prev.map((a) => (a.id === aid ? { ...a, acknowledged: true, acknowledged_by: user?.username ?? null } : a)));
          load();
        }}
      />
    </div>
  );
}
