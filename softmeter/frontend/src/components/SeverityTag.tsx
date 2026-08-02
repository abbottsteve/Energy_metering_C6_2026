'use client';

const SEVERITY_STYLES: Record<string, string> = {
  critical: 'bg-critical/15 text-critical border-critical/40',
  warning: 'bg-amber/15 text-amber border-amber/40',
  info: 'bg-electric/15 text-electric border-electric/40',
};

export default function SeverityTag({ severity }: { severity: string }) {
  const s = severity || 'info';
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold capitalize ${SEVERITY_STYLES[s] ?? SEVERITY_STYLES.info}`}>
      {s}
    </span>
  );
}
