import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, Unlock, ExternalLink, GripVertical } from 'lucide-react';
import { Badge } from '../ui/Primitives';
import { useCostMode, COST_MODES } from '../../lib/costMode';
import { listRowV2Badges, latestAttemptDisplay } from '../../lib/v2Display';
import {
  formatInr,
  formatUsd,
  getScoreTone,
  normalizeWhatsAppUrl,
} from '../../lib/format';

/* Adaptive cost formatting: a real run cost must never render as ₹0.00
   just because it is smaller than the display precision. */
function formatCostUsd(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return '$0.00';
  if (n < 0.0001) {
    return `$${n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}`;
  }
  if (n < 0.01) return formatUsd(n, 4);
  return formatUsd(n, 2);
}

function formatCostInr(usd) {
  const n = Number(usd);
  if (!Number.isFinite(n) || n <= 0) return '₹0';
  const s = formatInr(n, n < 0.01 ? 4 : 2);
  if (Number(s.replace(/[^0-9.]/g, '')) === 0) return '₹<0.01';
  return s;
}

const COLUMNS = [
  { key: 'new', label: 'New', dot: 'bg-slate-400' },
  { key: 'scheduled', label: 'Call Booked', dot: 'bg-[#7C3AED]' },
  { key: 'follow_up', label: 'Follow-Up', dot: 'bg-[#F59E0B]' },
  { key: 'unlocked', label: 'Unlocked', dot: 'bg-[#0EA5E9]' },
  { key: 'converted', label: 'Converted', dot: 'bg-[#10B981]' },
];

function normalizeStage(row) {
  if (!row || typeof row !== 'object') return 'new';
  const raw = String(row.leadStage || row.pipelineStage || 'new').toLowerCase();
  if (raw === 'call_booked') return 'scheduled';
  if (raw === 'placed') return 'converted';
  if (COLUMNS.some((c) => c.key === raw)) return raw;
  return 'new';
}

export default function KanbanBoard({
  leads = [],
  onMoveStage,
  onSelectLead,
  onQuickUnlock,
}) {
  const costMode = useCostMode();
  const isOrOnly = costMode === COST_MODES.OPENROUTER;
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const rows = (leads || []).filter(Boolean);

  function handleDragStart(e, leadId) {
    setDraggingId(leadId);
    e.dataTransfer.setData('text/plain', String(leadId));
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleDrop(e, targetStage) {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDragOverCol(null);
    if (!id) return;
    const item = rows.find((l) => String(l._id || l.id) === String(id));
    if (!item) return;
    // No toast here: the parent toasts only after the API confirms the move.
    // Toasting before the call reported success for moves that then failed.
    if (normalizeStage(item) !== targetStage) {
      onMoveStage?.(item, targetStage);
    }
  }

  return (
    <div className="flex gap-3.5 overflow-x-auto pb-2">
      {COLUMNS.map((col) => {
        const items = rows.filter((l) => normalizeStage(l) === col.key);
        const isOver = dragOverCol === col.key;

        return (
          <div
            key={col.key}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverCol(col.key);
            }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={(e) => handleDrop(e, col.key)}
            className={`flex min-w-[270px] flex-1 flex-col rounded-xl border transition-colors ${
              isOver
                ? 'border-[#15803D] bg-emerald-50/60'
                : 'border-[#E2E8F0] bg-[#F8FAFC]'
            }`}
          >
            {/* Column Header */}
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-white px-3.5 py-2.5 rounded-t-xl">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                <span className="text-xs font-semibold text-[#0F172A]">
                  {col.label}
                </span>
              </div>
              <span className="font-mono-num rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                {items.length}
              </span>
            </div>

            {/* Cards */}
            <div className="flex-1 space-y-2.5 p-2.5 min-h-[320px]">
              {items.length === 0 ? (
                <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-[#E2E8F0] text-[11px] text-slate-400">
                  Drop lead here
                </div>
              ) : (
                items.map((row, cardIdx) => {
                  const id = row._id || row.id || `card-${cardIdx}`;
                  const rawScore =
                    row.overallScore ?? row.score ?? row.atsScore ?? null;
                  const score =
                    rawScore !== null && Number.isFinite(Number(rawScore))
                      ? Number(rawScore)
                      : null;
                  const v2Badges = listRowV2Badges(row);
                  const latestAttempt = latestAttemptDisplay(row);
                  // Same cost-mode rule as the table's Run Cost column:
                  // OR-only mode strips the Apify share; Complete shows total.
                  const totalCostUsd = Number(
                    row.aiCostUsd ?? row.runCostUsd ?? row.costUsd ?? 0
                  );
                  const costUsd = isOrOnly
                    ? Number(
                        row.openrouterCostUsd ??
                          row.orCostUsd ??
                          (row.costBreakdown?.apify != null
                            ? Math.max(
                                0,
                                totalCostUsd - Number(row.costBreakdown.apify)
                              )
                            : totalCostUsd)
                      )
                    : totalCostUsd;
                  const unlocked = Boolean(
                    row.isUnlocked ||
                      row.reportUnlocked ||
                      row.unlocked ||
                      row.accessStatus === 'unlocked'
                  );
                  const phone = row.phone || row.whatsapp;
                  const wa = normalizeWhatsAppUrl(phone);

                  return (
                    <motion.div
                      key={id}
                      layout
                      draggable
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      onDragStart={(e) => handleDragStart(e, id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverCol(null);
                      }}
                      onClick={() => onSelectLead?.(row)}
                      className={`group cursor-pointer rounded-xl border border-[#E2E8F0] bg-white p-3 transition-shadow hover:border-emerald-300 hover:shadow-md ${
                        draggingId === id
                          ? 'opacity-40 ring-2 ring-emerald-500/50 shadow-xl scale-[1.02]'
                          : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[#0F172A]">
                            {row.name || row.candidateName || 'Unnamed'}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {row.targetRole || row.role || '—'}
                          </div>
                        </div>
                        <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-slate-500" />
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {score === null ? (
                          <Badge tone="neutral">Not assessed</Badge>
                        ) : (
                          <Badge tone={getScoreTone(score)}>
                            <span className="font-mono-num">{score}/100</span>
                          </Badge>
                        )}
                        {row.bottleneckPhase && (
                          <Badge tone="amber">{row.bottleneckPhase}</Badge>
                        )}
                        {v2Badges.map((b) => (
                          <Badge key={b.key} tone={b.tone}>
                            <span title={b.title}>{b.label}</span>
                          </Badge>
                        ))}
                      </div>

                      {latestAttempt && (
                        <div className="font-mono-num mt-2 text-[10px] leading-snug text-slate-500">
                          {latestAttempt.isFallback ? 'Created ' : 'Attempt '}
                          {latestAttempt.attemptedAt}
                          {!latestAttempt.isFallback && latestAttempt.count > 1
                            ? ` (${latestAttempt.count} attempts)`
                            : ''}
                          {!latestAttempt.isFallback && latestAttempt.reportGeneratedAt
                            ? ` · Report ${latestAttempt.reportGeneratedAt}`
                            : ''}
                        </div>
                      )}

                      <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                        <span className="font-mono-num text-[11px] text-slate-500">
                          {formatCostUsd(costUsd)} / {formatCostInr(costUsd)}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectLead?.(row);
                            }}
                            className="cursor-pointer rounded border border-[#E2E8F0] bg-white p-1 text-slate-600 hover:bg-slate-50"
                            title="Open Dossier"
                          >
                            <Eye className="h-3 w-3" />
                          </button>

                          {!unlocked && (
                            <button
                              type="button"
                              onClick={(e) => onQuickUnlock?.(e, row)}
                              className="cursor-pointer rounded border border-emerald-200 bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100"
                              title="1-Click Unlock"
                            >
                              <Unlock className="h-3 w-3" />
                            </button>
                          )}

                          {wa && (
                            <a
                              href={wa}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="rounded border border-[#E2E8F0] bg-white p-1 text-[#10B981] hover:bg-emerald-50"
                              title="Open WhatsApp"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
