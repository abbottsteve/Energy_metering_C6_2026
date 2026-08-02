'use client';
import {
  Area,
  CartesianGrid,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmtChartTime } from '@/lib/format';

export interface SeriesDef {
  key: string;
  name: string;
  color: string;
  kind: 'line' | 'area';
  unit?: (v: number) => string;
}

const GRANULARITIES = ['raw', '1m', '15m', 'hourly', 'daily'] as const;
export type Granularity = (typeof GRANULARITIES)[number];

interface Props {
  data: Array<Record<string, unknown>>;
  series: SeriesDef[];
  granularity: Granularity;
  onGranularity?: (g: Granularity) => void;
  height?: number;
}

export default function LoadCurveChart({ data, series, granularity, onGranularity, height = 260 }: Props) {
  return (
    <div>
      {onGranularity && (
        <div className="mb-3 flex flex-wrap items-center gap-1">
          {GRANULARITIES.map((g) => (
            <button
              key={g}
              onClick={() => onGranularity(g)}
              className={`rounded-md px-2 py-1 text-xs font-medium ${
                granularity === g ? 'bg-electric text-white' : 'text-mute hover:text-ink'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      )}
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={data} margin={{ top: 5, right: 10, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#2a2a2a" strokeDasharray="3 3" />
          <XAxis
            dataKey="time"
            tickFormatter={(v) => fmtChartTime(String(v), granularity)}
            stroke="#6b7280"
            fontSize={11}
            minTickGap={40}
          />
          <YAxis stroke="#6b7280" fontSize={11} width={60} tickFormatter={(v: number) => String(Math.round(v))} />
          <Tooltip
            labelFormatter={(label) => fmtChartTime(String(label), granularity)}
            formatter={(value: number | string, name: string) => {
              const s = series.find((x) => x.name === name);
              const n = Number(value);
              return [s?.unit ? s.unit(n) : Number.isFinite(n) ? n.toFixed(1) : '—', name];
            }}
            contentStyle={{ background: '#262626', border: '1px solid #343434', borderRadius: 8, fontSize: 12 }}
            itemStyle={{ color: '#E5E5E5' }}
          />
          {series.map((s) =>
            s.kind === 'area' ? (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.name}
                stroke={s.color}
                fill={s.color}
                fillOpacity={0.12}
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            ) : (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.name}
                stroke={s.color}
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            ),
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
