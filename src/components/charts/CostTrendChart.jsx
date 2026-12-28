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
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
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
            Daily visits vs completed assessments &amp; OpenRouter spend (USD / ₹)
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
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="visitsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#15803D" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#15803D" stopOpacity={0} />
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
              />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tickFormatter={(v) => `$${v}`}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<CustomTooltip />} />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="visits"
                name="Visits"
                stroke="#15803D"
                strokeWidth={2}
                fill="url(#visitsFill)"
                isAnimationActive={true}
                animationDuration={650}
              />
              <Bar
                yAxisId="left"
                dataKey="completed"
                name="Completed Reports"
                fill="#10B981"
                radius={[4, 4, 0, 0]}
                barSize={16}
                isAnimationActive={true}
                animationDuration={650}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="costUsd"
                name="LLM Cost (USD)"
                stroke="#F59E0B"
                strokeWidth={2}
                dot={{ r: 2.5, fill: '#F59E0B' }}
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
