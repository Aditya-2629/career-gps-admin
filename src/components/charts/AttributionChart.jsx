import React from 'react';
// Round68: array naam/label asal fake nahi — string-only.
const s68=(v)=>typeof v==='string'?v:'';

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Share2 } from 'lucide-react';
import { Surface, EmptyState, Skeleton } from '../ui/Primitives';
import { formatNumber, formatPct } from '../../lib/format';
import { chartNumber } from '../../lib/chartNumbers';

function AttributionTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-[#152E22] bg-[#0B1A13] px-3 py-2 text-xs text-white shadow-xl">
      <div className="mb-1 font-medium text-slate-300">{s68(label)}</div>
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
            {s68(entry.name)}
          </span>
          <span className="font-mono-num font-semibold">
            {formatNumber(entry.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function AttributionChart({ data = [], loading = false }) {
  if (loading) {
    return (
      <Surface className="p-5">
        <Skeleton className="mb-4 h-5 w-48" />
        <Skeleton className="h-[240px] w-full" />
      </Surface>
    );
  }

  // Round62: source ['LinkedIn'] array asal channel fake + null row crash
  const s62=(v)=>typeof v==='string'&&v.trim()?v.trim():''
  const rows = (Array.isArray(data) ? data : []).map((raw) => { const d=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
    const visits = chartNumber(d.visits ?? d.sessions ?? 0);
    const leads = chartNumber(d.leads ?? d.completed ?? 0);
    const callsBooked = chartNumber(d.callsBooked ?? d.booked ?? 0);
    const convPct =
      d.conversionPct != null
        ? chartNumber(d.conversionPct)
        : visits > 0
          ? (callsBooked / visits) * 100
          : 0;
    return {
      source: s62(d.source) || s62(d.utmSource) || s62(d._id) || 'Direct',
      visits,
      leads,
      callsBooked,
      convPct,
    };
  });

  return (
    <Surface className="p-5">
      <div className="mb-4">
        <h2 className="text-sm font-semibold text-[#0F172A]">
          UTM &amp; Traffic Source Attribution
        </h2>
        <p className="text-xs text-slate-500">
          Channel visits, captured leads, calls booked, and conversion %
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Share2}
          title="No UTM attribution data yet"
          description="Source breakdown (LinkedIn, Instagram, Direct) will appear as tagged visitor sessions arrive."
        />
      ) : (
        <div className="space-y-4">
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rows}
                margin={{ top: 6, right: 8, left: -14, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  dataKey="source"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<AttributionTooltip />} />
                <Bar
                  dataKey="visits"
                  name="Visits"
                  fill="#15803D"
                  radius={[4, 4, 0, 0]}
                  barSize={14}
                  isAnimationActive={true}
                  animationDuration={650}
                />
                <Bar
                  dataKey="leads"
                  name="Leads"
                  fill="#0EA5E9"
                  radius={[4, 4, 0, 0]}
                  barSize={14}
                  isAnimationActive={true}
                  animationDuration={650}
                />
                <Bar
                  dataKey="callsBooked"
                  name="Calls Booked"
                  fill="#10B981"
                  radius={[4, 4, 0, 0]}
                  barSize={14}
                  isAnimationActive={true}
                  animationDuration={650}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="max-w-full overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-2">Source</th>
                  <th className="px-3 py-2 text-right">Visits</th>
                  <th className="px-3 py-2 text-right">Leads</th>
                  <th className="px-3 py-2 text-right">Calls</th>
                  <th className="px-3 py-2 text-right">Conv %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {rows.map((r) => (
                  <tr key={r.source} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-medium text-[#0F172A]">
                      {r.source}
                    </td>
                    <td className="font-mono-num px-3 py-2 text-right text-slate-600">
                      {formatNumber(r.visits)}
                    </td>
                    <td className="font-mono-num px-3 py-2 text-right text-slate-600">
                      {formatNumber(r.leads)}
                    </td>
                    <td className="font-mono-num px-3 py-2 text-right font-medium text-[#10B981]">
                      {formatNumber(r.callsBooked)}
                    </td>
                    <td className="font-mono-num px-3 py-2 text-right font-semibold text-[#0F172A]">
                      {formatPct(r.convPct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Surface>
  );
}
