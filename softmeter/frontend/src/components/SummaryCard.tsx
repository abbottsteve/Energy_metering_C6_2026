'use client';

interface Props {
  label: string;
  value: string;
  sub?: string;
  icon?: React.ReactNode;
  color?: string;
  onClick?: () => void;
}

export default function SummaryCard({ label, value, sub, icon, color = '#007BFF', onClick }: Props) {
  return (
    <button
      onClick={onClick}
      className={`card text-left transition-transform hover:-translate-y-0.5 ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-mute">{label}</span>
        {icon && <span style={{ color }}>{icon}</span>}
      </div>
      <div className="tabular mt-2 text-2xl font-semibold" style={{ color }}>
        {value}
      </div>
      {sub && <div className="mt-1 text-xs text-mute">{sub}</div>}
    </button>
  );
}
