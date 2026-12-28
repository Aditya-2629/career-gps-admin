import React from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts';
import { Surface, EmptyState, Skeleton } from '../ui/Primitives';
import { formatNumber, formatUsd, formatInr } from '../../lib/format';
import { chartNumber } from '../../lib/chartNumbers';
import { PieChart as PieIcon } from 'lucide-react';

const PALETTE = ['#15803D', '#10B981', '#0D9488', '#0EA5E9', '#F59E0B', '#F43F5E'];
const s72=(v)=>typeof v==='string'?v:'' // Round72 array title/subtitle asal fake nahi
const s67=(v)=>typeof v==='string'?v:'' // Round67: array naam/date asal fake nahi


function DonutTooltip({ active, payload, isCurrency }) {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  return (
    <div className="rounded-lg border border-[#152E22] bg-[#0B1A13] px-3 py-1.5 text-xs text-white shadow-xl">
      <div className="font-medium text-slate-200">{s67(item?.name) || 'Unknown'}</div>
      <div className="font-mono-num mt-0.5 font-semibold">
        {isCurrency
          ? `${formatUsd(item.value, 3)} (${formatInr(item.value, 0)})`
          : formatNumber(item?.value)}
      </div>
    </div>
  );
}

function DonutBlock({ title, subtitle, items, isCurrency = false }) {
  const valid = (Array.isArray(items)?items:[]).filter((d) => d && typeof d==='object' && !Array.isArray(d) && s67(d.name) && chartNumber(d?.value) > 0);
  const total = valid.reduce((acc, d) => acc + chartNumber(d?.value), 0);

  return (
    <Surface className="p-5">
      <h3 className="text-sm font-semibold text-[#0F172A]">{s72(title)}</h3>
      <p className="text-xs text-slate-500">{s72(subtitle)}</p>

      {valid.length === 0 ? (
        <EmptyState
          icon={PieIcon}
          title="No breakdown available"
          description="Distribution will appear as telemetry and candidate assessments accumulate."
        />
      ) : (
        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
          <div className="h-[170px] w-[170px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={valid}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={74}
                  paddingAngle={2}
                  isAnimationActive={true}
                  animationDuration={650}
                >
                  {valid.map((_, idx) => (
                    <Cell
                      key={idx}
                      fill={PALETTE[idx % PALETTE.length]}
                      stroke="none"
                    />
                  ))}
                </Pie>
                <Tooltip content={<DonutTooltip isCurrency={isCurrency} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="w-full min-w-0 flex-1 space-y-2">
            {valid.map((item, idx) => {
              const pct = total > 0 ? (chartNumber(item?.value) / total) * 100 : 0;
              return (
                <div
                  key={s67(item.name)}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                    />
                    <span className="truncate font-medium text-slate-700">
                      {s67(item.name)}
                    </span>
                  </div>
                  <div className="font-mono-num shrink-0 text-[11px] text-slate-600">
                    {isCurrency
                      ? formatUsd(item.value, 2)
                      : formatNumber(item?.value)}{' '}
                    <span className="text-slate-400">({pct.toFixed(0)}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Surface>
  );
}

export default function ModelBreakdownDonut({
  modelSpend = [],
  bottleneckSplit = [],
  loading = false,
}) {
  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Surface className="p-5">
          <Skeleton className="mb-3 h-5 w-40" />
          <Skeleton className="h-[170px] w-full" />
        </Surface>
        <Surface className="p-5">
          <Skeleton className="mb-3 h-5 w-40" />
          <Skeleton className="h-[170px] w-full" />
        </Surface>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <DonutBlock
        title="LLM Spend by Model / Provider"
        subtitle="OpenRouter & Apify cost allocation"
        items={modelSpend}
        isCurrency
      />
      <DonutBlock
        title="Candidate Bottleneck Phase"
        subtitle="Phase 1–4 drop-off & friction distribution"
        items={bottleneckSplit}
      />
    </div>
  );
}
