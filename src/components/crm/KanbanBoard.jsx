import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, Unlock, ExternalLink, GripVertical } from 'lucide-react';
import { Badge } from '../ui/Primitives';
import { useCostMode, COST_MODES } from '../../lib/costMode';
import {
  formatInr,
  formatUsd,
  getScoreTone,
  normalizeWhatsAppUrl,
} from '../../lib/format';
import { safeHref } from '../../lib/safeHref'; // Round28 href scheme guard
import { chartNumber } from '../../lib/chartNumbers'; // Round60 array cost/score fake nahi
const s64=(v)=>typeof v==='string'?v:''; // Round64 array naam/role/stage asal fake nahi

/* Adaptive cost formatting: a real run cost must never render as ₹0.00
   just because it is smaller than the display precision. */
function formatCostUsd(v) {
  const n = chartNumber(v);
  if (!Number.isFinite(n) || n <= 0) return '$0.00';
  if (n < 0.0001) {
    return `$${n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}`;
  }
  if (n < 0.01) return formatUsd(n, 4);
  return formatUsd(n, 2);
}

function formatCostInr(usd) {
  const n = chartNumber(usd);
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
  const raw = (typeof row.leadStage === 'string' ? row.leadStage : typeof row.pipelineStage === 'string' ? row.pipelineStage : 'new').toLowerCase();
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
    e.dataTransfer.setData('text/plain', typeof leadId === 'string' ? leadId : ''); // Round80
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleDrop(e, targetStage) {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDragOverCol(null);
    if (!id) return;
    const item = rows.find((l) => { const lid = typeof l._id === 'string' ? l._id : (typeof l.id === 'string' ? l.id : ''); return lid !== '' && lid === id; }); // Round79 array _id String match fake move nahi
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
                  const score = chartNumber(
                    row.overallScore ?? row.score ?? row.atsScore ?? 0
                  );
                  // Same cost-mode rule as the table's Run Cost column:
                  // OR-only mode strips the Apify share; Complete shows total.
                  const totalCostUsd = chartNumber(
                    row.aiCostUsd ?? row.runCostUsd ?? row.costUsd ?? 0
                  );
                  const costUsd = isOrOnly
                    ? chartNumber(
                        row.openrouterCostUsd ??
                          row.orCostUsd ??
                          (row.costBreakdown?.apify != null
                            ? Math.max(
                                0,
                                totalCostUsd - chartNumber(row.costBreakdown.apify)
                              )
                            : totalCostUsd)
                      )
                    : totalCostUsd;
                  // Round75: array unlock flag par card unlocked fake tha.
                  const unlocked = row.isUnlocked === true || row.reportUnlocked === true || row.unlocked === true || row.accessStatus === 'unlocked';
                  const phone = s64(row.phone) || s64(row.whatsapp);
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
                            {s64(row.name) || s64(row.candidateName) || 'Unnamed'}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {s64(row.targetRole) || s64(row.role) || '—'}
                          </div>
                        </div>
                        <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-slate-500" />
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <Badge tone={getScoreTone(score)}>
                          <span className="font-mono-num">{score}/100</span>
                        </Badge>
                        {s64(row.bottleneckPhase) && (
                          <Badge tone="amber">{s64(row.bottleneckPhase)}</Badge>
                        )}
                      </div>

                      {/* Round81: touch par HTML5 drag nahi chalta — card par hi stage select */}
                      <select
                        aria-label="Move to stage"
                        value={normalizeStage(row)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => { e.stopPropagation(); if (e.target.value !== normalizeStage(row)) onMoveStage?.(row, e.target.value); }}
                        className="mt-2.5 h-7 w-full rounded-md border border-[#E2E8F0] bg-white px-1.5 text-[11px] font-medium text-slate-700 focus:border-[#15803D] focus:outline-none"
                      >
                        {COLUMNS.map((c) => (
                          <option key={c.key} value={c.key}>{c.label}</option>
                        ))}
                      </select>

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
                              href={safeHref(wa)}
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
