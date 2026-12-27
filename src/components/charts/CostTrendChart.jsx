import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from 'recharts';
import { Surface, EmptyState, Skeleton } from '../ui/Primitives';
import { formatInr, formatNumber, formatUsd } from '../../lib/format';
import { TrendingUp } from 'lucide-react';

// One simple bar graph at a time. The old chart mixed an area, bars, a line
// and two Y-axes in one picture, which was hard to read. Now the three
// totals sit on top as big clear boxes; clicking a box shows only that
// one thing as plain daily bars.

const METRICS = [
  {
    key: 'visits',
    label: 'Visits',
    help: 'People who opened Career GPS each day',
    color: '#0284C7',
    softBg: 'bg-sky-50 border-sky-200',
    format: (v) => formatNumber(v),
    axisFormat: (v) => formatNumber(v),
  },
  {
    key: 'completed',
    label: 'Completed reports',
    help: 'Reports finished each day',
    color: '#15803D',
    softBg: 'bg-emerald-50 border-emerald-200',
    format: (v) => formatNumber(v),
    axisFormat: (v) => formatNumber(v),
  },
  {
    key: 'costUsd',
    label: 'LLM spend',
    help: 'AI cost each day (OpenRouter)',
    color: '#D97706',
    softBg: 'bg-amber-50 border-amber-200',
    format: (v) => `${formatInr(v, 0)} (${formatUsd(v, 2)})`,
    axisFormat: (v) => formatInr(v, 0),
  },
];

function shortDate(raw) {
  if (!raw) return '';
  const d = new Date(`${String(raw).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function SimpleTooltip({ active, payload, metric }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-lg border border-[#152E22] bg-[#0B1A13] px-3 py-2 text-xs text-white shadow-xl">
      <div className="font-medium text-slate-300">{row.dateLabel}</div>
      <div className="mt-0.5 font-semibold">
        {metric.label}: {metric.format(row[metric.key])}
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
  const [activeKey, setActiveKey] = useState('completed');

  if (loading) {
    return (
      <Surface className="p-5">
        <Skeleton className="mb-4 h-5 w-52" />
        <Skeleton className="h-[260px] w-full" />
      </Surface>
    );
  }

  const normalized = (Array.isArray(data) ? data : []).map((d) => ({
    date: d.date || d.day || d._id || '',
    dateLabel: shortDate(d.date || d.day || d._id || ''),
    visits: Number(d.visits ?? d.totalVisits ?? d.sessions ?? 0),
    completed: Number(d.completed ?? d.completedAssessments ?? d.reports ?? 0),
    costUsd: Number(
      d.costUsd ?? d.llmCostUsd ?? d.spendUsd ?? d.dailyCostUsd ?? d.openrouterCostUsd ?? 0
    ),
  }));

  const metric = METRICS.find((m) => m.key === activeKey) || METRICS[1];
  const totals = Object.fromEntries(
    METRICS.map((m) => [m.key, normalized.reduce((sum, d) => sum + d[m.key], 0)])
  );
  const rangeLabel =
    range === '7d' ? 'last 7 days' : range === '30d' ? 'last 30 days' : 'last 14 days';

  return (
    <Surface className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Daily traffic, reports &amp; AI cost
          </h2>
          <p className="text-xs text-slate-500">
            Pick one box below — the graph shows only that, one bar per day.
          </p>
        </div>

        {onRangeChange && (
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
            {[
              ['7d', '7 days'],
              ['14d', '14 days'],
              ['30d', '30 days'],
            ].map(([r, label]) => (
              <button
                key={r}
                type="button"
                onClick={() => onRangeChange(r)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  range === r
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-500 hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {normalized.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="No daily data yet"
          description="This graph will fill up once daily traffic records exist."
        />
      ) : (
        <>
          {/* Three big totals — click one to see its graph */}
          <div className="mb-4 grid grid-cols-3 gap-2">
            {METRICS.map((m) => {
              const isActive = m.key === activeKey;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setActiveKey(m.key)}
                  aria-pressed={isActive}
                  className={`cursor-pointer rounded-xl border p-3 text-left transition-all ${
                    isActive
                      ? `${m.softBg} ring-2 ring-offset-1`
                      : 'border-[#E2E8F0] bg-white hover:border-slate-300'
                  }`}
                  style={isActive ? { '--tw-ring-color': m.color } : undefined}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: m.color }}
                    />
                    {m.label}
                  </div>
                  <div className="font-mono-num mt-1 text-lg font-bold leading-tight text-[#0F172A]">
                    {m.format(totals[m.key])}
                  </div>
                  <div className="text-[11px] text-slate-500">total, {rangeLabel}</div>
                </button>
              );
            })}
          </div>

          <p className="mb-2 text-xs text-slate-500">
            <span className="font-semibold" style={{ color: metric.color }}>
              {metric.label}
            </span>{' '}
            — {metric.help}. Taller bar = more on that day.
          </p>

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={normalized}
                margin={{ top: 18, right: 8, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  allowDecimals={metric.key === 'costUsd'}
                  tickFormatter={metric.axisFormat}
                />
                <Tooltip
                  content={<SimpleTooltip metric={metric} />}
                  cursor={{ fill: 'rgba(15,23,42,0.04)' }}
                />
                <Bar
                  dataKey={metric.key}
                  name={metric.label}
                  fill={metric.color}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                  isAnimationActive={true}
                  animationDuration={500}
                >
                  {normalized.length <= 14 && (
                    <LabelList
                      dataKey={metric.key}
                      position="top"
                      formatter={(v) =>
                        metric.key === 'costUsd' ? formatInr(v, 0) : formatNumber(v)
                      }
                      style={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                    />
                  )}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Surface>
  );
}
