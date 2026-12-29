import React, { useState, useMemo } from 'react';
// Round68: array naam/label asal fake nahi — string-only.
const s68=(v)=>typeof v==='string'?v:'';
import { motion, AnimatePresence } from 'framer-motion';
import { Surface, EmptyState, Skeleton } from '../ui/Primitives';
import { formatNumber, formatPct } from '../../lib/format';
import { chartNumber } from '../../lib/chartNumbers'; // Round59
import {
  GitMerge,
  ArrowDownRight,
  Users,
  FileUp,
  Linkedin,
  Compass,
  FileCheck,
  PhoneCall,
  Unlock,
} from 'lucide-react';

const STAGE_CONFIG = [
  { key: 'landing', label: 'Visitors', shortName: 'Visitors', icon: Users, gradient: ['#15803D', '#166534'] },
  { key: 'step1', label: 'Resume Upload', shortName: 'Resume', icon: FileUp, gradient: ['#16A34A', '#15803D'] },
  { key: 'step2', label: 'LinkedIn / Role', shortName: 'Role', icon: Linkedin, gradient: ['#10B981', '#059669'] },
  { key: 'step3', label: 'Context', shortName: 'Context', icon: Compass, gradient: ['#0D9488', '#0F766E'] },
  { key: 'report', label: 'Report Generated', shortName: 'Report', icon: FileCheck, gradient: ['#0284C7', '#0369A1'] },
  { key: 'callBooked', label: 'Call Booked', shortName: 'Booked', icon: PhoneCall, gradient: ['#F59E0B', '#D97706'] },
  { key: 'unlocked', label: 'Full Unlocked', shortName: 'Unlocked', icon: Unlock, gradient: ['#059669', '#047857'] },
];

const DB_STAGE_CONFIG = [
  { key: 'started', label: 'Started / Leads', shortName: 'Leads', icon: Users, gradient: ['#15803D', '#166534'] },
  { key: 'report', label: 'Report Completed', shortName: 'Completed', icon: FileCheck, gradient: ['#0284C7', '#0369A1'] },
  { key: 'callBooked', label: 'Call Booked', shortName: 'Booked', icon: PhoneCall, gradient: ['#F59E0B', '#D97706'] },
  { key: 'unlocked', label: 'Unlocked', shortName: 'Unlocked', icon: Unlock, gradient: ['#059669', '#047857'] },
];

/**
 * Generates an SVG path for a smooth, rounded trapezoid slice.
 */
function getTrapezoidPath(x0t, x1t, y0, x0b, x1b, y1, rt = 5, rb = 5) {
  const round = (n) => Math.round(n * 10) / 10;
  const rTop = Math.min(rt, (x1t - x0t) / 4, (y1 - y0) / 4);
  const rBot = Math.min(rb, (x1b - x0b) / 4, (y1 - y0) / 4);
  const h = y1 - y0;

  return [
    `M ${round(x0t + rTop)} ${round(y0)}`,
    `L ${round(x1t - rTop)} ${round(y0)}`,
    `Q ${round(x1t)} ${round(y0)} ${round(x1t - (x1t - x1b) * (rTop / h))} ${round(y0 + rTop)}`,
    `L ${round(x1b + (x1t - x1b) * (rBot / h))} ${round(y1 - rBot)}`,
    `Q ${round(x1b)} ${round(y1)} ${round(x1b - rBot)} ${round(y1)}`,
    `L ${round(x0b + rBot)} ${round(y1)}`,
    `Q ${round(x0b)} ${round(y1)} ${round(x0b - (x0b - x0t) * (rBot / h))} ${round(y1 - rBot)}`,
    `L ${round(x0t + (x0b - x0t) * (rTop / h))} ${round(y0 + rTop)}`,
    `Q ${round(x0t)} ${round(y0)} ${round(x0t + rTop)} ${round(y0)}`,
    'Z',
  ].join(' ');
}

/**
 * Computes monotonic descending boundary widths [W0..W7]
 */
function computeFunnelWidths(counts, maxW = 480, minW = 120) {
  const c0 = counts[0] || 1;
  const n = counts.length;
  const rawRatios = counts.map((c, i) => {
    if (i === 0) return 1;
    if (c <= 0) return (minW / maxW) * Math.pow(0.88, i);
    const scaled = Math.pow(c / c0, 0.32);
    const floor = (minW / maxW);
    return Math.max(floor, floor + (1 - floor) * scaled * 0.88);
  });

  const widths = [maxW];
  for (let i = 1; i <= n; i++) {
    const prevW = widths[i - 1];
    const targetW = maxW * (rawRatios[i] ?? rawRatios[n - 1] * 0.85);
    const clamped = Math.max(minW + (n - i) * 6, Math.min(prevW - 20, targetW));
    widths.push(clamped);
  }
  return widths;
}

export default function TrafficFunnelDiagram({
  funnelData,
  mode = 'posthog',
  liveByStep = {},
  badge = null,
  loading = false,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (loading) {
    return (
      <Surface className="p-5">
        <Skeleton className="mb-4 h-5 w-48" />
        <Skeleton className="h-[280px] w-full" />
      </Surface>
    );
  }

  const activeConfig = mode === 'db' ? DB_STAGE_CONFIG : STAGE_CONFIG;

  const mapSourceToStages = (source) =>
    activeConfig.map((stage) => {
      let count = 0;
      if (Array.isArray(source)) {
        const found = source.find(
          (item) =>
            item.key === stage.key ||
            item.step === stage.key ||
            item.stage === stage.key
        );
        count = chartNumber(found?.count ?? found?.value ?? 0);
      } else if (source && typeof source === 'object') {
        count = chartNumber(
          source[stage.key] ??
            source[stage.label] ??
            (stage.key === 'started' ? source.leads ?? source.totalLeads : undefined) ??
            (stage.key === 'landing' ? source.visitors : undefined) ??
            (stage.key === 'step1' ? source.resumeUpload : undefined) ??
            (stage.key === 'step2' ? source.linkedinRole : undefined) ??
            (stage.key === 'step3' ? source.context : undefined) ??
            (stage.key === 'report' ? source.reportGenerated ?? source.completed : undefined) ??
            (stage.key === 'unlocked' ? source.fullUnlocked : undefined) ??
            0
        );
      }

      const activeNow = chartNumber(
        liveByStep[stage.key] ?? liveByStep[stage.label] ?? 0
      );

      return {
        ...stage,
        count: Number.isFinite(count) ? count : 0,
        activeNow: Number.isFinite(activeNow) ? activeNow : 0,
      };
    });

  const stages = mapSourceToStages(funnelData);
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
  const counts = stages.map((s) => s.count);

  // SVG Geometry Dimensions
  const SVG_W = 540;
  const STAGE_H = 38;
  const GAP = 5;
  const Y_OFFSET = 12;
  const SVG_H = Y_OFFSET + stages.length * (STAGE_H + GAP) + 8;
  const CX = SVG_W / 2;

  const widths = computeFunnelWidths(counts, 490, 140);
  const activeStage = hoveredIdx !== null ? stages[hoveredIdx] : null;

  return (
    <Surface className="p-5 overflow-hidden">
      {/* Funnel Card Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Interactive Conversion Funnel
            </h2>
            {badge}
          </div>
          <p className="text-xs text-slate-500">
            End-to-end candidate drop-off &amp; conversion through each assessment phase
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#10B981] animate-pulse" />
            Active now
          </span>
          <span className="font-mono-num font-semibold text-[#0F172A]">
            Total Conv:{' '}
            {topCount > 0
              ? formatPct((stages[stages.length - 1].count / topCount) * 100)
              : '—'}
          </span>
        </div>
      </div>

      {/* Tapered Funnel SVG Canvas */}
      <div className="relative w-full max-w-xl mx-auto py-1">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-auto select-none overflow-visible"
          role="img"
          aria-label="Tapered Candidate Conversion Funnel"
        >
          <defs>
            {stages.map((s, i) => (
              <linearGradient
                key={`grad-${s.key}`}
                id={`funnel-grad-${i}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor={s.gradient[0]} />
                <stop offset="100%" stopColor={s.gradient[1]} />
              </linearGradient>
            ))}
            <filter id="funnel-glow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#15803D" floodOpacity="0.25" />
            </filter>
          </defs>

          {stages.map((stage, i) => {
            const y0 = Y_OFFSET + i * (STAGE_H + GAP);
            const y1 = y0 + STAGE_H;
            const wTop = widths[i];
            const wBot = widths[i + 1];

            const x0t = CX - wTop / 2;
            const x1t = CX + wTop / 2;
            const x0b = CX - wBot / 2;
            const x1b = CX + wBot / 2;

            const pathD = getTrapezoidPath(x0t, x1t, y0, x0b, x1b, y1, 5, 5);
            const isHovered = hoveredIdx === i;

            const prevCount = i === 0 ? stage.count : stages[i - 1].count;
            const stepConv = i > 0 && prevCount > 0 ? (stage.count / prevCount) * 100 : null;

            return (
              <g
                key={stage.key}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(hoveredIdx === i ? null : i)}
                className="cursor-pointer transition-all duration-200"
                style={{ filter: isHovered ? 'url(#funnel-glow)' : 'none' }}
              >
                {/* Trapezoid Slice */}
                <motion.path
                  initial={{ opacity: 0, scaleY: 0.6 }}
                  animate={{
                    opacity: isHovered ? 1 : 0.92,
                    scaleY: 1,
                    scale: isHovered ? 1.01 : 1,
                  }}
                  transition={{ duration: 0.35, delay: i * 0.04 }}
                  d={pathD}
                  fill={`url(#funnel-grad-${i})`}
                  stroke={isHovered ? '#FFFFFF' : 'rgba(255, 255, 255, 0.2)'}
                  strokeWidth={isHovered ? 1.5 : 0.75}
                />

                {/* Left Step Conversion Pill inside SVG */}
                {i > 0 && (
                  <text
                    x={x0t - 8}
                    y={y0 + STAGE_H / 2 + 3.5}
                    textAnchor="end"
                    className="font-mono-num text-[10px] font-semibold fill-slate-500"
                  >
                    {stepConv !== null ? `${formatPct(stepConv)}` : ''}
                  </text>
                )}

                {/* Slice Content: Centered Stage Name & Count */}
                <text
                  x={CX}
                  y={y0 + STAGE_H / 2 - 2}
                  textAnchor="middle"
                  className="text-[11px] font-semibold fill-white drop-shadow-xs pointer-events-none"
                >
                  {s68(stage.label)}
                </text>
                <text
                  x={CX}
                  y={y0 + STAGE_H / 2 + 11}
                  textAnchor="middle"
                  className="font-mono-num text-[11px] font-medium fill-emerald-100/90 pointer-events-none"
                >
                  {formatNumber(stage.count)}
                </text>

                {/* Right: Active Live Indicator inside SVG */}
                {stage.activeNow > 0 && (
                  <g transform={`translate(${x1t + 8}, ${y0 + STAGE_H / 2 - 6})`}>
                    <circle cx="5" cy="5" r="4" fill="#10B981" />
                    <text x="13" y="8" className="font-mono-num text-[10px] font-semibold fill-emerald-700">
                      {stage.activeNow} live
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Sleek Floating Pine Tooltip (#0B1A13) on Hover/Tap */}
        <AnimatePresence>
          {activeStage && (
            <motion.div
              initial={{ opacity: 0, y: 4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 2, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className="mt-3 rounded-xl border border-[#152E22] bg-[#0B1A13] p-3 text-white shadow-xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#152E22] pb-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: activeStage.gradient[0] }}
                  />
                  <span className="text-xs font-semibold text-white">
                    {s68(activeStage.label)}
                  </span>
                  <span className="font-mono-num text-[11px] text-emerald-400">
                    Stage {hoveredIdx + 1} of {stages.length}
                  </span>
                </div>
                <div className="font-mono-num text-xs font-bold text-white">
                  {formatNumber(activeStage.count)} candidates
                </div>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                <div>
                  <span className="text-slate-400 block">Funnel Share</span>
                  <span className="font-mono-num font-semibold text-white">
                    {topCount > 0
                      ? formatPct((activeStage.count / topCount) * 100)
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Step Conv</span>
                  <span className="font-mono-num font-semibold text-emerald-400">
                    {hoveredIdx === 0
                      ? '100% baseline'
                      : stages[hoveredIdx - 1]?.count > 0
                        ? formatPct((activeStage.count / stages[hoveredIdx - 1].count) * 100)
                        : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Step Drop-off</span>
                  <span className="font-mono-num font-semibold text-rose-400">
                    {hoveredIdx === 0
                      ? '0%'
                      : stages[hoveredIdx - 1]?.count > 0
                        ? `-${formatPct(Math.max(0, 100 - (activeStage.count / stages[hoveredIdx - 1].count) * 100))}`
                        : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Live Now</span>
                  <span className="font-mono-num font-semibold text-emerald-300">
                    {activeStage.activeNow > 0 ? `${activeStage.activeNow} online` : '0 active'}
                  </span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Horizontal Stage Progression Strip */}
      <div
        className={`mt-4 grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-3 ${
          stages.length <= 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-4 lg:grid-cols-7'
        }`}
      >
        {stages.map((stage, idx) => {
          const prevCount = idx === 0 ? stage.count : stages[idx - 1].count;
          const stepConv = idx > 0 && prevCount > 0 ? (stage.count / prevCount) * 100 : null;
          const isSelected = hoveredIdx === idx;

          return (
            <button
              key={stage.key}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => setHoveredIdx(hoveredIdx === idx ? null : idx)}
              className={`flex flex-col justify-between rounded-lg border p-2 text-left transition-all ${
                isSelected
                  ? 'border-[#15803D] bg-emerald-50/60 shadow-xs'
                  : 'border-[#E2E8F0] bg-[#F8FAF9] hover:bg-slate-100/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span className="font-medium text-slate-600 truncate">
                  {stage.shortName}
                </span>
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: stage.gradient[0] }}
                />
              </div>
              <div className="font-mono-num mt-1 text-xs font-semibold text-[#0F172A]">
                {formatNumber(stage.count)}
              </div>
              <div className="font-mono-num mt-0.5 text-[10px] text-slate-500">
                {idx === 0 ? 'Base' : stepConv !== null ? `${formatPct(stepConv)}` : '—'}
              </div>
            </button>
          );
        })}
      </div>
    </Surface>
  );
}
