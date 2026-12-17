import React, { useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts';
import { Surface, EmptyState, Skeleton } from '../ui/Primitives';
import { formatNumber, formatUsd, formatInr } from '../../lib/format';
import { PieChart as PieIcon } from 'lucide-react';

const PALETTE = ['#15803D', '#10B981', '#0D9488', '#0EA5E9', '#F59E0B', '#F43F5E'];

function DonutTooltip({ active, payload, isCurrency }) {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  return (
    <div className="rounded-lg border border-[#152E22] bg-[#0B1A13] px-3 py-1.5 text-xs text-white shadow-xl">
      <div className="font-medium text-slate-200">{item.name}</div>
      <div className="font-mono-num mt-0.5 font-semibold">
        {isCurrency
          ? `${formatUsd(item.value, 3)} (${formatInr(item.value, 0)})`
          : formatNumber(item.value)}
      </div>
    </div>
  );
}

function DonutBlock({ title, subtitle, items, isCurrency = false, headerRight = null }) {
  const valid = (items || []).filter((d) => Number(d.value) > 0);
  const total = valid.reduce((acc, d) => acc + Number(d.value), 0);

  return (
    <Surface className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        {headerRight}
      </div>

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
              const pct = total > 0 ? (Number(item.value) / total) * 100 : 0;
              return (
                <div
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                    />
                    <span className="truncate font-medium text-slate-700" title={item.name}>
                      {item.name}
                    </span>
                  </div>
                  <div className="font-mono-num shrink-0 text-[11px] text-slate-600">
                    {isCurrency
                      ? formatUsd(item.value, 3)
                      : formatNumber(item.value)}{' '}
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
  candidateModelSpend = [],
  marketModelSpend = [],
  candidateCostTotalUsd = 0,
  marketCostTotalUsd = 0,
  bottleneckSplit = [],
  bottleneckTitle = 'CRM Pipeline Status',
  bottleneckSubtitle = 'Lead distribution across CRM stages',
  loading = false,
}) {
  const [costScope, setCostScope] = useState('all');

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

  const hasSplit =
    (Array.isArray(candidateModelSpend) && candidateModelSpend.length > 0) ||
    (Array.isArray(marketModelSpend) && marketModelSpend.length > 0);

  const displayedModels =
    costScope === 'candidate' && hasSplit
      ? candidateModelSpend
      : costScope === 'market' && hasSplit
        ? marketModelSpend
        : modelSpend;

  const costSubtitle =
    candidateCostTotalUsd > 0 || marketCostTotalUsd > 0
      ? `Candidate Report Cost: ${formatUsd(candidateCostTotalUsd, 3)} · Market JD Scrape Cost: ${formatUsd(marketCostTotalUsd, 3)}`
      : 'Candidate Report Cost vs Market JD Scrape Cost';

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <DonutBlock
        title="LLM Spend by Model (Provider)"
        subtitle={costSubtitle}
        items={displayedModels}
        isCurrency
        headerRight={
          hasSplit ? (
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-[11px]">
              {[
                { key: 'all', label: 'All' },
                { key: 'candidate', label: 'Candidate Report' },
                { key: 'market', label: 'Market Scrape' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setCostScope(opt.key)}
                  className={`cursor-pointer rounded-md px-2 py-0.5 font-medium transition-colors ${
                    costScope === opt.key
                      ? 'bg-white text-[#15803D] shadow-xs'
                      : 'text-slate-500 hover:text-[#0F172A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null
        }
      />
      <DonutBlock
        title={bottleneckTitle}
        subtitle={bottleneckSubtitle}
        items={bottleneckSplit}
      />
    </div>
  );
}
