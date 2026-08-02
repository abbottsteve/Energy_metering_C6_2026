'use client';
import { useEffect, useState } from 'react';
import SeverityTag from './SeverityTag';
import { fmtAgo, fmtTime } from '@/lib/format';
import { api } from '@/lib/api';
import type { Alert } from '@/lib/types';

interface Props {
  alerts: Alert[];
  onAcknowledge?: (id: number) => void;
  compact?: boolean;
}

export default function AlertsPanel({ alerts, onAcknowledge, compact = false }: Props) {
  const [selected, setSelected] = useState<Alert | null>(null);
  const [working, setWorking] = useState<number | null>(null);

  if (alerts.length === 0) {
    return <div className="card py-8 text-center text-sm text-mute">No alerts</div>;
  }

  const ack = async (a: Alert) => {
    setWorking(a.id);
    try {
      await api(`/alerts/${a.id}/acknowledge`, { method: 'PATCH' });
      onAcknowledge?.(a.id);
    } catch {
      /* noop */
    } finally {
      setWorking(null);
    }
  };

  return (
    <>
      <ul className="space-y-2">
        {alerts.map((a) => (
          <li key={a.id}>
            <button
              onClick={() => setSelected(a)}
              className={`card w-full text-left hover:border-neutral-500 ${a.acknowledged ? 'opacity-50' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <SeverityTag severity={a.severity} />
                <span className="text-xs text-mute">{fmtAgo(a.time)}</span>
              </div>
              <div className="mt-1.5 text-sm font-medium">{a.meter_name ?? a.external_id}</div>
              {!compact && <div className="mt-0.5 text-xs text-mute">{a.message}</div>}
            </button>
          </li>
        ))}
      </ul>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setSelected(null)}>
          <div className="card w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SeverityTag severity={selected.severity} />
                <span className="text-sm font-semibold capitalize">{selected.type.replace(/_/g, ' ')}</span>
              </div>
              <button className="text-mute hover:text-ink" onClick={() => setSelected(null)}>
                ✕
              </button>
            </div>
            <p className="mt-3 text-sm text-ink">{selected.message}</p>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-mute">Meter</dt>
                <dd>{selected.meter_name ?? selected.external_id}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-mute">Time</dt>
                <dd>{fmtTime(selected.time)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-mute">Threshold</dt>
                <dd className="tabular">{String(selected.data.threshold ?? '—')}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-mute">Value</dt>
                <dd className="tabular">{String(selected.data.value ?? '—')}</dd>
              </div>
            </dl>
            <div className="mt-4 flex justify-end gap-2">
              {!selected.acknowledged && (
                <button
                  className="btn-primary"
                  disabled={working === selected.id}
                  onClick={() => ack(selected)}
                >
                  {working === selected.id ? 'Acknowledging…' : 'Acknowledge'}
                </button>
              )}
              <button className="btn-ghost" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
