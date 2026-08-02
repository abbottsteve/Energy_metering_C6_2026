export function fmtPower(w: number | null | undefined, digits = 1): string {
  if (w == null || !Number.isFinite(w)) return '—';
  if (Math.abs(w) >= 1000) return `${(w / 1000).toFixed(2)} kW`;
  return `${w.toFixed(digits)} W`;
}

export function fmtEnergy(kwh: number | null | undefined, digits = 2): string {
  if (kwh == null || !Number.isFinite(kwh)) return '—';
  if (Math.abs(kwh) >= 10000) return `${(kwh / 1000).toFixed(2)} MWh`;
  return `${kwh.toFixed(digits)} kWh`;
}

export function fmtVoltage(v: number | null | undefined): string {
  return v == null || !Number.isFinite(v) ? '—' : `${v.toFixed(1)} V`;
}

export function fmtCurrent(a: number | null | undefined): string {
  return a == null || !Number.isFinite(a) ? '—' : `${a.toFixed(2)} A`;
}

export function fmtFreq(hz: number | null | undefined): string {
  return hz == null || !Number.isFinite(hz) ? '—' : `${hz.toFixed(2)} Hz`;
}

export function fmtPf(pf: number | null | undefined): string {
  return pf == null || !Number.isFinite(pf) ? '—' : pf.toFixed(3);
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

export function fmtAgo(iso: string | null | undefined): string {
  if (!iso) return 'never';
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return 'never';
  const s = Math.floor(ms / 1000);
  if (s < 5) return 'now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function fmtChartTime(iso: string, granularity: string): string {
  const d = new Date(iso);
  if (granularity === 'daily') return d.toLocaleDateString();
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
