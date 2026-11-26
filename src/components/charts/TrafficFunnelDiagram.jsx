import React, { useState } from 'react';
import { Surface, EmptyState, Skeleton } from '../ui/Primitives';
import { formatNumber, formatPct } from '../../lib/format';
import { GitMerge, ArrowDownRight } from 'lucide-react';

const DEFAULT_STAGES = [
  { key: 'landing', label: 'Visitors', color: '#6366F1' },
  { key: 'step1', label: 'Resume Upload', color: '#7C3AED' },
  { key: 'step2', label: 'LinkedIn / Role', color: '#0EA5E9' },
  { key: 'step3', label: 'Context', color: '#3B82F6' },
  { key: 'report', label: 'Report', color: '#10B981' },
  { key: 'callBooked', label: 'Call Booked', color: '#F59E0B' },
  { key: 'unlocked', label: 'Unlocked', color: '#059669' },
];

export default function TrafficFunnelDiagram({
  funnelData,
  liveByStep = {},
  badge = null,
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
      liveByStep[stage.key] ?? liveByStep[stage.label] ?? 0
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
          description="Visitor stage progression will appear here as candidates move from Visitors through Unlocked."
        />
      </Surface>
    );
  }

  const topCount = stages[0].count || maxCount;

  return (
    <Surface className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Interactive Conversion Funnel
            </h2>
            {badge}
          </div>
          <p className="text-xs text-slate-500">
            Visitors → Resume Upload → LinkedIn/Role → Context → Report → Call Booked → Unlocked
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            Active now
          </span>
          <span className="font-mono-num font-medium text-[#0F172A]">
            Overall Conv:{' '}
            {topCount > 0
              ? formatPct((stages[stages.length - 1].count / topCount) * 100)
              : '—'}
          </span>
        </div>
      </div>

      <div className="space-y-2.5">
        {stages.map((stage, idx) => {
          const prevCount = idx === 0 ? stage.count : stages[idx - 1].count;
          const hasPrev = idx > 0 && prevCount > 0;
          const stepConv = hasPrev ? (stage.count / prevCount) * 100 : null;
          const dropOff = hasPrev ? Math.max(0, 100 - stepConv) : null;
          const widthPct =
            maxCount > 0 && stage.count > 0
              ? Math.max(4, (stage.count / maxCount) * 100)
              : 0;
          const isHovered = hoveredIdx === idx;

          return (
            <div
              key={stage.key}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`rounded-lg border px-3 py-2 transition-colors duration-150 ${
                isHovered
                  ? 'border-indigo-200 bg-indigo-50/30'
                  : 'border-[#E2E8F0] bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-[180px] items-center gap-2.5">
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
                      {dropOff !== null ? (
                        <>
                          <ArrowDownRight className="h-3 w-3" />
                          -{formatPct(dropOff)} drop
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </span>
                  )}
                  <span className="font-mono-num w-16 text-right text-[11px] font-medium text-slate-600">
                    {idx === 0
                      ? '100%'
                      : stepConv !== null
                        ? `${formatPct(stepConv)} conv`
                        : '—'}
                  </span>
                  <span className="font-mono-num w-14 text-right text-xs font-semibold text-[#0F172A]">
                    {formatNumber(stage.count)}
                  </span>
                </div>
              </div>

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
