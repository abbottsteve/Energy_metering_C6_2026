'use client';

interface Props {
  label: string;
  value: number | null | undefined;
  display: string;
  min?: number;
  max: number;
  thresholds?: { at: number; color: string }[];
  color?: string;
}

export default function Gauge({ label, value, display, min = 0, max, thresholds, color = '#007BFF' }: Props) {
  const frac = value == null ? 0 : Math.max(0, Math.min(1, (value - min) / (max - min)));
  const C = 2 * Math.PI * 42;
  const fillColor = thresholds?.find((t) => frac >= t.at)?.color ?? color;

  return (
    <div className="card flex flex-col items-center">
      <svg viewBox="0 0 110 110" className="h-28 w-28">
        <circle cx="55" cy="55" r="42" fill="none" stroke="#343434" strokeWidth="9" />
        <circle
          cx="55"
          cy="55"
          r="42"
          fill="none"
          stroke={fillColor}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${C * frac} ${C}`}
          transform="rotate(-90 55 55)"
          style={{ transition: 'stroke-dasharray 0.4s ease, stroke 0.4s ease' }}
        />
        <text x="55" y="52" textAnchor="middle" className="fill-ink" fontSize="13" fontWeight="600">
          {value == null ? '—' : display}
        </text>
        <text x="55" y="68" textAnchor="middle" className="fill-mute" fontSize="8">
          {label}
        </text>
      </svg>
    </div>
  );
}
