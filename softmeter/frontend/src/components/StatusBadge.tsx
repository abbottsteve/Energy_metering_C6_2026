'use client';

export default function StatusBadge({ status }: { status: string }) {
  const color =
    status === 'online' ? 'bg-energy/15 text-energy' : status === 'offline' ? 'bg-critical/15 text-critical' : 'bg-amber/15 text-amber';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${color}`}>
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${status === 'online' ? 'bg-energy' : status === 'offline' ? 'bg-critical' : 'bg-amber'}`} />
      {status}
    </span>
  );
}
