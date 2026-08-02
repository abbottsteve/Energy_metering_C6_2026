'use client';
import Link from 'next/link';
import StatusBadge from './StatusBadge';
import { fmtAgo, fmtEnergy, fmtPower } from '@/lib/format';
import type { Meter } from '@/lib/types';

interface Props {
  meter: Meter;
  onDelete?: (m: Meter) => void;
}

export default function MeterCard({ meter, onDelete }: Props) {
  const live = meter.live ?? null;
  const online = meter.status === 'online';
  return (
    <div className={`card relative block ${online ? '' : 'opacity-50'}`}>
      {onDelete && (
        <button
          title="Remove meter"
          className="absolute right-2 top-2 z-10 rounded-md bg-panel/80 p-1.5 text-mute transition-colors hover:bg-critical/20 hover:text-critical"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDelete(meter);
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14zM10 11v6m4-6v6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
      <Link href={`/meters/${meter.id}`} className="block">
        <div className={`flex items-center justify-between gap-2 ${onDelete ? 'pr-8' : ''}`}>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{meter.name}</div>
            <div className="truncate text-xs text-mute">{meter.external_id}</div>
            {meter.device_id && (
              <div className="truncate text-[11px] text-mute">
                Device: <span className="font-mono">{meter.device_id}</span>
              </div>
            )}
          </div>
          <StatusBadge status={meter.status} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div>
            <div className="text-[11px] text-mute">Active Power</div>
            <div className="tabular text-lg font-semibold text-electric">{fmtPower(live?.powerActive)}</div>
          </div>
          <div>
            <div className="text-[11px] text-mute">Energy</div>
            <div className="tabular text-lg font-semibold text-energy">{fmtEnergy(live?.energyImportKwh)}</div>
          </div>
          <div>
            <div className="text-[11px] text-mute">Voltage</div>
            <div className="tabular text-sm">{live ? `${live.voltage.toFixed(1)} V` : '—'}</div>
          </div>
          <div>
            <div className="text-[11px] text-mute">Current</div>
            <div className="tabular text-sm">{live ? `${live.current.toFixed(2)} A` : '—'}</div>
          </div>
        </div>
        <div className="mt-2 text-[11px] text-mute">Last seen {fmtAgo(meter.last_seen)}</div>
      </Link>
    </div>
  );
}
