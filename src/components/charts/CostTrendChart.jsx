import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Surface, EmptyState, Skeleton } from '../ui/Primitives';
import { formatInr, formatNumber, formatUsd } from '../../lib/format';
import { chartNumber } from '../../lib/chartNumbers';
const s67=(v)=>typeof v==='string'?v:'' // Round67: array naam/date asal fake nahi

import { TrendingUp } from 'lucide-react';

// Single source for series identity: legend, colours and tooltip names all
// read from here so they can never drift apart. Count series (Visits,
// Completed Reports) use the LEFT axis; LLM Cost uses the RIGHT axis (USD).
// Colours are deliberately distinct hues — the old green area + green bars
// overlapped into one unreadable shape.
const SERIES = [
  { key: 'visits', name: 'Visits', axis: 'left axis · count', color: '#15803D', swatch: 'area' },
  { key: 'completed', name: 'Completed Reports', axis: 'left axis · count', color: '#2563EB', swatch: 'bar' },
  { key: 'costUsd', name: 'LLM Cost (USD)', axis: 'right axis · USD', color: '#D97706', swatch: 'line' },
];
const seriesByKey = Object.fromEntries(SERIES.map((s) => [s.key, s]));

// Compact count ticks (1,200 -> 1.2k) so the left axis never crowds the plot.
function formatCountTick(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  if (Math.abs(n) >= 1000) return `${parseFloat((n / 1000).toFixed(1))}k`;
  return formatNumber(n);
}

// USD ticks sized to the spend magnitude ($0.05 / $1.25 / $12), never raw
// floats like $0.123456.
function formatUsdTick(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  const decimals = Math.abs(n) < 0.1 ? 3 : Math.abs(n) < 10 ? 2 : 0;
  return formatUsd(n, decimals);
}

function SeriesLegend() {
  return (
    <ul
      aria-label="Chart legend"
      className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs"
    >
      {SERIES.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          {s.swatch === 'bar' ? (
            <span
              aria-hidden="true"
              className="h-3 w-2.5 shrink-0 rounded-[2px]"
              style={{ backgroundColor: s.color }}
            />
          ) : s.swatch === 'line' ? (
            <span aria-hidden="true" className="relative h-0.5 w-5 shrink-0 rounded" style={{ backgroundColor: s.color }}>
              <span
                className="absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{ backgroundColor: s.color }}
              />
            </span>
          ) : (
            <span
              aria-hidden="true"
              className="h-2.5 w-5 shrink-0 rounded-[2px] border-t-2"
              style={{ borderColor: s.color, backgroundColor: `${s.color}33` }}
            />
          )}
          <span className="font-medium text-slate-700">{s.name}</span>
          <span className="text-slate-400">({s.axis})</span>
        </li>
      ))}
    </ul>
  );
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-[#152E22] bg-[#0B1A13] px-3 py-2 text-xs text-white shadow-xl">
      <div className="mb-1.5 font-medium text-slate-300">{s67(label)}</div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={entry.dataKey}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    seriesByKey[entry.dataKey]?.color || entry.color,
                }}
              />
              {s67(entry?.name)}
            </span>
            <span className="font-mono-num font-semibold">
              {entry.dataKey === 'costUsd'
                ? `${formatUsd(entry.value, 3)} (${formatInr(entry.value, 0)})`
                : formatNumber(entry.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CostTrendChart({
  data = [],
  range = '14d',
  onRangeChange,
  loading = false,
}) {
  if (loading) {
    return (
      <Surface className="p-5">
        <Skeleton className="mb-4 h-5 w-52" />
        <SeriesLegend />
        <Skeleton className="h-[260px] w-full" />
      </Surface>
    );
  }

  const normalized = (Array.isArray(data) ? data : []).map((d) => ({
    date: s67(d?.date) || s67(d?.day) || s67(d?._id),
    visits: chartNumber(d.visits ?? d.totalVisits ?? d.sessions ?? 0),
    completed: chartNumber(d.completed ?? d.completedAssessments ?? d.reports ?? 0),
    costUsd: chartNumber(d.costUsd ?? d.llmCostUsd ?? d.spendUsd ?? 0),
  }));

  return (
    <Surface className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Traffic, Completions &amp; LLM Spend
          </h2>
          <p className="text-xs text-slate-500">
            Visits &amp; completed reports on the left axis (count), LLM cost
            on the right axis (USD)
          </p>
        </div>

        {onRangeChange && (
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
            {['7d', '14d', '30d'].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRangeChange(r)}
                className={`font-mono-num cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  range === r
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-500 hover:text-[#0F172A]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        )}
      </div>

      <SeriesLegend />

      {normalized.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="No daily trend data"
          description="Daily aggregated analytics will populate once DailyAnalyticsSummary records exist."
        />
      ) : (
        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={normalized}
              margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
            >
              <defs>
                <linearGradient id="visitsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={seriesByKey.visits.color} stopOpacity={0.22} />
                  <stop offset="95%" stopColor={seriesByKey.visits.color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#E2E8F0"
              />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                yAxisId="left"
                width={56}
                domain={[0, 'auto']}
                allowDecimals={false}
                tickFormatter={formatCountTick}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                label={{
                  value: 'Count',
                  angle: -90,
                  position: 'insideLeft',
                  offset: 12,
                  style: { fontSize: 11, fill: '#475569', fontWeight: 600 },
                }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                width={64}
                domain={[0, 'auto']}
                tickFormatter={formatUsdTick}
                tick={{ fontSize: 11, fill: seriesByKey.costUsd.color }}
                axisLine={false}
                tickLine={false}
                label={{
                  value: 'LLM Cost (USD)',
                  angle: 90,
                  position: 'insideRight',
                  offset: 14,
                  style: {
                    fontSize: 11,
                    fill: seriesByKey.costUsd.color,
                    fontWeight: 600,
                  },
                }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="visits"
                name={seriesByKey.visits.name}
                stroke={seriesByKey.visits.color}
                strokeWidth={2}
                fill="url(#visitsFill)"
                isAnimationActive={true}
                animationDuration={650}
              />
              <Bar
                yAxisId="left"
                dataKey="completed"
                name={seriesByKey.completed.name}
                fill={seriesByKey.completed.color}
                fillOpacity={0.85}
                radius={[4, 4, 0, 0]}
                maxBarSize={18}
                isAnimationActive={true}
                animationDuration={650}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="costUsd"
                name={seriesByKey.costUsd.name}
                stroke={seriesByKey.costUsd.color}
                strokeWidth={2}
                dot={{ r: 2.5, fill: seriesByKey.costUsd.color }}
                isAnimationActive={true}
                animationDuration={650}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </Surface>
  );
}
