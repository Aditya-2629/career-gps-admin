import React, { useState } from 'react';
import { Surface, EmptyState, Skeleton } from '../ui/Primitives';
import { formatNumber, formatPct } from '../../lib/format';
import { GitMerge, ArrowDownRight } from 'lucide-react';

const DEFAULT_STAGES = [
  { key: 'landing', label: 'Landing Page', color: '#6366F1' },
  { key: 'step1', label: 'Step 1 · Resume Upload', color: '#7C3AED' },
  { key: 'step2', label: 'Step 2 · LinkedIn / Role', color: '#0EA5E9' },
  { key: 'step3', label: 'Step 3 · Career Context', color: '#3B82F6' },
  { key: 'report', label: 'Report Generated', color: '#10B981' },
  { key: 'callBooked', label: 'Call Booked', color: '#F59E0B' },
  { key: 'unlocked', label: 'Full Unlocked', color: '#059669' },
];

export default function TrafficFunnelDiagram({
  funnelData,
  liveByStep = {},
  loading = false,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (loading) {
    return (
      <Surface className="p-5">
        <Skeleton className="mb-4 h-5 w-48" />
        <div className="space-y-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      </Surface>
    );
  }

  // Normalize incoming funnel object or array into our 7 canonical stages
  const stages = DEFAULT_STAGES.map((stage) => {
    let count = 0;
    if (Array.isArray(funnelData)) {
      const found = funnelData.find(
        (item) =>
          item.key === stage.key ||
          item.step === stage.key ||
          item.stage === stage.key
      );
      count = Number(found?.count ?? found?.value ?? 0);
    } else if (funnelData && typeof funnelData === 'object') {
      count = Number(
        funnelData[stage.key] ??
          funnelData[stage.label] ??
          (stage.key === 'step1' ? funnelData.resumeUpload : undefined) ??
          (stage.key === 'step2' ? funnelData.linkedinRole : undefined) ??
          (stage.key === 'step3' ? funnelData.context : undefined) ??
          (stage.key === 'report' ? funnelData.reportGenerated : undefined) ??
          (stage.key === 'unlocked' ? funnelData.fullUnlocked : undefined) ??
          0
      );
    }

    const activeNow = Number(
      liveByStep[stage.key] ??
        liveByStep[stage.label] ??
        0
    );

    return {
      ...stage,
      count: Number.isFinite(count) ? count : 0,
      activeNow: Number.isFinite(activeNow) ? activeNow : 0,
    };
  });

  const maxCount = Math.max(...stages.map((s) => s.count), 0);

  if (maxCount === 0) {
    return (
      <Surface className="p-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Conversion Funnel
          </h2>
        </div>
        <EmptyState
          icon={GitMerge}
          title="No funnel traffic recorded yet"
          description="Visitor stage progression will appear here as candidates move from Landing through Full Unlock."
        />
      </Surface>
    );
  }

  const topCount = stages[0].count || maxCount;

  return (
    <Surface className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Interactive Conversion Funnel
          </h2>
          <p className="text-xs text-slate-500">
            Stage-by-stage progression, step conversion, and drop-off telemetry
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            Active visitors now
          </span>
          <span className="font-mono-num font-medium text-[#0F172A]">
            Overall Conv:{' '}
            {topCount > 0
              ? formatPct((stages[stages.length - 1].count / topCount) * 100)
              : '0%'}
          </span>
        </div>
      </div>

      <div className="space-y-2.5">
        {stages.map((stage, idx) => {
          const prevCount = idx === 0 ? stage.count : stages[idx - 1].count;
          const stepConv =
            idx === 0
              ? 100
              : prevCount > 0
                ? (stage.count / prevCount) * 100
                : 0;
          const dropOff = idx === 0 ? 0 : Math.max(0, 100 - stepConv);
          const widthPct =
            maxCount > 0 ? Math.max(4, (stage.count / maxCount) * 100) : 0;
          const isHovered = hoveredIdx === idx;

          return (
            <div
              key={stage.key}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`group rounded-lg border px-3 py-2 transition-colors duration-150 ${
                isHovered
                  ? 'border-indigo-200 bg-indigo-50/30'
                  : 'border-[#E2E8F0] bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-[200px] items-center gap-2.5">
                  <span
                    className="font-mono-num flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-semibold text-white"
                    style={{ backgroundColor: stage.color }}
                  >
                    {idx + 1}
                  </span>
                  <span className="text-xs font-medium text-[#0F172A]">
                    {stage.label}
                  </span>
                  {stage.activeNow > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#10B981]" />
                      <span className="font-mono-num">{stage.activeNow}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 text-xs">
                  {idx > 0 && (
                    <span className="font-mono-num flex items-center gap-1 text-[11px] text-rose-600">
                      <ArrowDownRight className="h-3 w-3" />
                      -{formatPct(dropOff)} drop
                    </span>
                  )}
                  <span className="font-mono-num w-16 text-right text-[11px] font-medium text-slate-600">
                    {idx === 0 ? '100%' : `${formatPct(stepConv)} conv`}
                  </span>
                  <span className="font-mono-num w-16 text-right text-xs font-semibold text-[#0F172A]">
                    {formatNumber(stage.count)}
                  </span>
                </div>
              </div>

              {/* Proportional SVG/Bar Funnel Track */}
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: stage.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Surface>
  );
}
