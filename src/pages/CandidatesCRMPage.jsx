import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../components/ui/ToastProvider';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
} from '@tanstack/react-table';
import {
  Search,
  Download,
  Copy,
  Check,
  ExternalLink,
  ArrowUpDown,
  Columns3,
  Unlock,
  Eye,
  Users,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Table2,
  LayoutGrid,
} from 'lucide-react';
import { api, triggerBlobDownload } from '../lib/api';
import { csvCell } from '../lib/csvCell'; // Round35 formula-injection-safe CSV
import {
  formatDate,
  formatInr,
  formatUsd,
  getScoreTone,
  normalizeWhatsAppUrl,
} from '../lib/format';
import { safeHref } from '../lib/safeHref'; // Round28 href scheme guard
import { chartNumber } from '../lib/chartNumbers'; // Round57 array/true score-cost fake nahi
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  EmptyState,
  ErrorBanner,
} from '../components/ui/Primitives';
import CandidateDossierDrawer from '../components/crm/CandidateDossierDrawer';
import KanbanBoard from '../components/crm/KanbanBoard';
import { useCostMode, CostModeToggle, COST_MODES } from '../lib/costMode';
import { useFxRate } from '../lib/fxRate';

const SMART_PRESETS = [
  { id: 'all', label: 'All Leads' },
  { id: 'needs_unlock', label: 'Needs Unlock' },
  { id: 'calls_booked', label: 'Calls Booked' },
  { id: 'follow_up', label: 'Follow-up Today' },
  { id: 'high_score', label: 'High Score 75+' },
];

/* Adaptive cost formatting: a real run cost must never render as $0.000
   (or ₹0.00) just because it is smaller than the display precision. */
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

// Round63: array naam/email/stage/date String()/React-render se asal fake
const s63=(v)=>typeof v==='string'?v:'';
const s73=s63; // Round73 array candidate naam/jobTitle split-crash ya asal naam fake nahi
const s76=s63; // Round76 array naam/unlock/booked asal fake nahi
export default function CandidatesCRMPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  // View & Presets
  const [viewMode, setViewMode] = useState('table');
  const [activePreset, setActivePreset] = useState(
    searchParams.get('preset') || 'all'
  );
  const [selectedIds, setSelectedIds] = useState({});
  const [bulkBusy, setBulkBusy] = useState(false);

  // Filters
  const [globalFilter, setGlobalFilter] = useState(searchParams.get('q') || '');
  const [roleFilter, setRoleFilter] = useState('');
  const [scoreRange, setScoreRange] = useState('all');
  const [phaseFilter, setPhaseFilter] = useState('all');
  const [accessFilter, setAccessFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [callFilter, setCallFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Table state
  const [sorting, setSorting] = useState([{ id: 'createdAt', desc: true }]);
  const [columnVisibility, setColumnVisibility] = useState({});
  const [showColMenu, setShowColMenu] = useState(false);

  // Active drawer & copy feedback
  const [selectedLead, setSelectedLead] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const costMode = useCostMode();
  // Subscribe to the live FX rate so ₹ figures re-render when the rate
  // changes in Settings (formatInr reads a snapshot otherwise). This page
  // has no auto-refresh interval, so without this the ₹ column goes stale.
  useFxRate();
  const isOrOnly = costMode === COST_MODES.OPENROUTER;

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setGlobalFilter(q);
    const preset = searchParams.get('preset');
    if (preset) setActivePreset(preset);
    const leadIdParam = searchParams.get('leadId');
    if (leadIdParam && leads.length > 0) {
      const match = leads.find(
        (l) => (typeof l._id === 'string' ? l._id : typeof l.id === 'string' ? l.id : '') === leadIdParam // Round80
      );
      if (match) setSelectedLead(match);
    }
  }, [searchParams, leads]);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getLeads({ limit: 100 });
      const rows = (res?.leads || res?.data || (Array.isArray(res) ? res : [])).map(
        (l) => {
          const phoneSkipped =
            l.phoneSkipped === true ||
            String(l.phoneStatus || '').toLowerCase().trim() === 'skipped';
          return {
            ...l,
            phoneSkipped,
            phone: phoneSkipped ? '' : l.phone,
            whatsapp: phoneSkipped ? '' : l.whatsapp,
            name: s76(l.candidateName) || s76(l.name) || s76(l.fullName),
            overallScore:
              l.overallScore ?? l.healthScore ?? l.atsScore ?? l.resumeScore ?? 0,
            isUnlocked: l.reportUnlocked === true || l.isUnlocked === true || l.unlocked === true,
            callBooked: l.callBooked === true || l.leadStage === 'scheduled',
          };
        }
      );
      setLeads(rows);
    } catch (err) {
      setError(err.message || 'Failed to load candidates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeads();
    const onRefresh = () => loadLeads();
    window.addEventListener('cgps:refresh', onRefresh);
    return () => window.removeEventListener('cgps:refresh', onRefresh);
  }, [loadLeads]);

  const uniqueRoles = useMemo(() => {
    const set = new Set();
    leads.forEach((l) => {
      const r = l.targetRole || l.role;
      if (r) set.add(r);
    });
    return Array.from(set).sort();
  }, [leads]);

  const uniquePhases = useMemo(() => {
    const set = new Set();
    leads.forEach((l) => {
      if (l.bottleneckPhase) set.add(l.bottleneckPhase);
    });
    return Array.from(set).sort();
  }, [leads]);

  // Faceted filtering
  const filteredData = useMemo(() => {
    return leads.filter((row) => {
      const score = chartNumber(row.overallScore ?? row.score ?? row.atsScore ?? 0);
      if (scoreRange === 'lt50' && score >= 50) return false;
      if (scoreRange === '50-75' && (score < 50 || score > 75)) return false;
      if (scoreRange === '75+' && score < 75) return false;

      if (roleFilter && (row.targetRole || row.role) !== roleFilter) {
        return false;
      }
      if (phaseFilter !== 'all' && row.bottleneckPhase !== phaseFilter) {
        return false;
      }

      const unlocked =
        row.isUnlocked === true ||
        row.unlocked === true ||
        row.accessStatus === 'unlocked' ||
        row.accessLevel === 'full';
      if (accessFilter === 'unlocked' && !unlocked) return false;
      if (accessFilter === 'teaser' && unlocked) return false;

      if (stageFilter !== 'all') {
        const st = (s63(row.leadStage) || s63(row.pipelineStage) || 'new').toLowerCase();
        if (st !== stageFilter) return false;
      }

      // Smart Preset filters
      if (activePreset === 'needs_unlock' && unlocked) return false;
      if (activePreset === 'calls_booked') {
        const isBooked =
          row.callBooked === true ||
          row.isCallBooked === true ||
          row.leadStage === 'scheduled' ||
          row.pipelineStage === 'scheduled';
        if (!isBooked) return false;
      }
      if (activePreset === 'follow_up') {
        const todayIso = new Date().toISOString().slice(0, 10);
        const isFollowStage =
          row.leadStage === 'follow_up' || row.pipelineStage === 'follow_up';
        const isDue =
          s63(row.followUpDate) &&
          s63(row.followUpDate).slice(0, 10) <= todayIso;
        if (!isFollowStage && !isDue) return false;
      }
      if (activePreset === 'high_score' && score < 75) return false;

      const booked = row.callBooked === true || row.isCallBooked === true;
      if (callFilter === 'yes' && !booked) return false;
      if (callFilter === 'no' && booked) return false;

      if (dateFrom && row.createdAt) {
        if (new Date(row.createdAt) < new Date(dateFrom)) return false;
      }
      if (dateTo && row.createdAt) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        if (new Date(row.createdAt) > end) return false;
      }

      if (globalFilter.trim()) {
        const q = globalFilter.trim().toLowerCase();
        const hay = [
          s76(row.name),
          s76(row.fullName),
          s76(row.email),
          s76(row.phone),
          s76(row.whatsapp),
          s76(row.jobTitle),
          s76(row.targetRole),
          s76(row.role),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    leads,
    scoreRange,
    roleFilter,
    phaseFilter,
    accessFilter,
    stageFilter,
    activePreset,
    callFilter,
    dateFrom,
    dateTo,
    globalFilter,
  ]);

  async function handleCopyPhone(e, id, phone) {
    e.stopPropagation();
    if (!phone) return;
    await navigator.clipboard.writeText(phone);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  async function handleQuickUnlock(e, row) {
    e.stopPropagation();
    try {
      await api.unlockLead(row._id || row.id);
      await loadLeads();
    } catch (err) {
      setError(err.message || 'Unlock failed.');
    }
  }

  async function handleExportCsv() {
    setExporting(true);
    try {
      await api.exportLeadsCsv({
        q: globalFilter || undefined,
        role: roleFilter || undefined,
        access: accessFilter !== 'all' ? accessFilter : undefined,
      });
    } catch (err) {
      setError(err.message || 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  }

  function applyPreset(presetId) {
    setActivePreset(presetId);
    const next = new URLSearchParams(searchParams);
    if (presetId === 'all') {
      next.delete('preset');
    } else {
      next.set('preset', presetId);
    }
    setSearchParams(next);
  }

  async function handleMoveStage(leadRow, targetStage) {
    const id = leadRow._id || leadRow.id;
    // Optimistic update
    setLeads((prev) =>
      prev.map((l) =>
        (typeof l._id === 'string' ? l._id : typeof l.id === 'string' ? l.id : '') === (typeof id === 'string' ? id : '')
          ? { ...l, leadStage: targetStage, pipelineStage: targetStage }
          : l
      )
    );
    try {
      const res = await api.updateLead(id, { stage: targetStage });
      // Round81: server ne asal mein stage save kiya ya nahi, response
      // se verify karo — mismatch par optimistic move wapas lo, jhootha
      // "Stage Updated" toast kabhi nahi.
      const savedStage = res?.lead?.leadStage || res?.lead?.pipelineStage || res?.leadPipeline?.stage;
      if (savedStage && savedStage !== targetStage) {
        throw new Error(`Stage save nahi hua (server: ${savedStage}). Refresh karke phir try karo.`);
      }
      toast.success(
        `Moved ${leadRow.name || leadRow.candidateName || 'Candidate'} to ${targetStage}`,
        'Stage Updated'
      );
    } catch (err) {
      setError(err.message || 'Failed to update stage.');
      await loadLeads();
    }
  }

  const selectedIdList = useMemo(
    () => Object.keys(selectedIds).filter((k) => selectedIds[k]),
    [selectedIds]
  );

  async function handleBulkUnlock() {
    if (selectedIdList.length === 0) return;
    const count = selectedIdList.length;
    setBulkBusy(true);
    try {
      await Promise.allSettled(
        selectedIdList.map((id) => api.unlockLead(id))
      );
      toast.success(`Successfully unlocked ${count} candidate report(s)!`, 'Bulk Unlock Complete');
      setSelectedIds({});
      await loadLeads();
    } catch (err) {
      toast.error('Failed to unlock selected leads', 'Bulk Action Error');
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBulkMoveStage(targetStage) {
    if (!targetStage || selectedIdList.length === 0) return;
    const count = selectedIdList.length;
    setBulkBusy(true);
    try {
      await Promise.allSettled(
        selectedIdList.map((id) => api.updateLead(id, { stage: targetStage }))
      );
      toast.success(`Moved ${count} candidate(s) to "${targetStage}"`, 'Stage Updated');
      setSelectedIds({});
      await loadLeads();
    } catch (err) {
      toast.error('Failed to move candidates', 'Bulk Action Error');
    } finally {
      setBulkBusy(false);
    }
  }

  function handleExportSelectedCsv() {
    const chosen = leads.filter((l) => selectedIds[l._id || l.id]);
    if (chosen.length === 0) return;
    const headers = [
      'Name',
      'Email',
      'Phone',
      'Target Role',
      'Score',
      'Stage',
      'Unlocked',
      'Created',
    ];
    const rows = chosen.map((r) => [
      r.name || r.candidateName || '',
      r.email || '',
      r.phone || '',
      r.targetRole || '',
      r.overallScore ?? '',
      r.leadStage || r.pipelineStage || 'new',
      r.isUnlocked ? 'Yes' : 'No',
      r.createdAt || '',
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map(csvCell).join(','))
      .join('\r\n');
    triggerBlobDownload(
      new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' }),
      `selected-leads-${new Date().toISOString().slice(0, 10)}.csv`
    );
    toast.info(`Exported ${chosen.length} selected candidate(s) to CSV`, 'Export Generated');
  }

  function resetFilters() {
    setGlobalFilter('');
    setRoleFilter('');
    setScoreRange('all');
    setPhaseFilter('all');
    setAccessFilter('all');
    setStageFilter('all');
    setActivePreset('all');
    setCallFilter('all');
    setDateFrom('');
    setDateTo('');
    setSearchParams({});
  }

  const columns = useMemo(
    () => [
      {
        id: 'select',
        enableSorting: false,
        header: () => {
          const allSelected =
            filteredData.length > 0 &&
            filteredData.every((r) => selectedIds[r._id || r.id]);
          return (
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) => {
                if (e.target.checked) {
                  const next = {};
                  filteredData.forEach((r) => {
                    next[r._id || r.id] = true;
                  });
                  setSelectedIds(next);
                } else {
                  setSelectedIds({});
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="accent-[#15803D]"
              aria-label="Select all visible rows"
            />
          );
        },
        cell: ({ row }) => {
          const id = row.original._id || row.original.id;
          return (
            <input
              type="checkbox"
              checked={selectedIds[id] === true} /* Round79 array selected check fake nahi */
              onChange={(e) => {
                setSelectedIds((prev) => ({
                  ...prev,
                  [id]: e.target.checked,
                }));
              }}
              onClick={(e) => e.stopPropagation()}
              className="accent-[#15803D]"
              aria-label={`Select ${s73(row.original.name) || 'candidate'}`}
            />
          );
        },
      },
      {
        id: 'name',
        accessorFn: (r) => s73(r.name) || s73(r.fullName) || 'Unnamed',
        header: 'Candidate',
        cell: ({ row }) => {
          const r = row.original;
          const name = s73(r.name) || s73(r.fullName) || 'Unnamed';
          const initials = name
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() || '')
            .join('');
          return (
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[11px] font-semibold text-[#15803D]">
                {initials || 'C'}
              </div>
              <div className="min-w-0">
                <div className="truncate font-medium text-[#0F172A]">
                  {name}
                </div>
                {s73(r.jobTitle) && (
                  <div className="truncate text-[11px] text-slate-500">
                    {s73(r.jobTitle)}
                  </div>
                )}
                {(r.resumeHeld === true || r.prepHeld === true) && (
                  <Badge tone="rose" className="mt-0.5">Resume/prep held — safety flag</Badge>
                )}
                {r.resumeHeld !== true && r.needsAdminReview === true && (
                  <Badge tone="amber" className="mt-0.5">Needs review — delivery allowed</Badge>
                )}
                {r.reportStale === true && (
                  <Badge tone="sky" className="mt-0.5">New report being made</Badge>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'phone',
        accessorFn: (r) => (r.phoneSkipped ? '' : r.phone || r.whatsapp || ''),
        header: 'Phone / WhatsApp',
        cell: ({ row }) => {
          const r = row.original;
          if (r.phoneSkipped) {
            return <span className="italic text-slate-400">Skipped</span>;
          }
          const phone = r.phone || r.whatsapp;
          const id = r._id || r.id;
          const wa = normalizeWhatsAppUrl(phone);
          if (!phone) return <span className="text-slate-400">—</span>;
          return (
            <div className="flex items-center gap-1.5">
              <span className="font-mono-num text-slate-700">{phone}</span>
              <button
                type="button"
                onClick={(e) => handleCopyPhone(e, id, phone)}
                className="cursor-pointer rounded p-0.5 text-slate-400 hover:text-slate-700"
                title="Copy phone"
              >
                {copiedId === id ? (
                  <Check className="h-3 w-3 text-[#10B981]" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
              {wa && (
                <a
                  href={safeHref(wa)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="rounded p-0.5 text-[#10B981] hover:text-emerald-700"
                  title="Open WhatsApp"
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          );
        },
      },
      {
        id: 'email',
        accessorKey: 'email',
        header: 'Email',
        cell: ({ getValue }) => (
          <span className="text-slate-600">{getValue() || '—'}</span>
        ),
      },
      {
        id: 'targetRole',
        accessorFn: (r) => r.targetRole || r.role || '',
        header: 'Target Role & YOE',
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div>
              <div className="font-medium text-slate-800">
                {r.targetRole || r.role || '—'}
              </div>
              {r.yoe != null && (
                <div className="font-mono-num text-[11px] text-slate-500">
                  {(() => {
                    const s = String(r.yoe)
                      .trim()
                      .replace(/\b(yrs?|years?|yoe)\s+\1\b/gi, '$1')
                      .replace(/\s+/g, ' ');
                    if (!s) return '—';
                    return /\b(yrs?|years?|yoe)\b/i.test(s) ? s : `${s} YOE`;
                  })()}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'score',
        accessorFn: (r) => chartNumber(r.overallScore ?? r.score ?? r.atsScore ?? 0),
        header: 'Score',
        cell: ({ getValue }) => {
          const val = getValue();
          return (
            <Badge tone={getScoreTone(val)}>
              <span className="font-mono-num font-semibold">{val}/100</span>
            </Badge>
          );
        },
      },
      {
        id: 'bottleneckPhase',
        accessorKey: 'bottleneckPhase',
        header: 'Bottleneck',
        cell: ({ getValue }) => {
          const val = getValue();
          return val ? (
            <Badge tone="amber">{val}</Badge>
          ) : (
            <span className="text-slate-400">—</span>
          );
        },
      },
      {
        id: 'accessStatus',
        accessorFn: (r) =>
          r.isUnlocked || r.unlocked || r.accessStatus === 'unlocked'
            ? 'Unlocked'
            : '50% Teaser',
        header: 'Access',
        cell: ({ getValue }) => {
          const val = getValue();
          return (
            <Badge tone={val === 'Unlocked' ? 'emerald' : 'amber'}>
              {val}
            </Badge>
          );
        },
      },
      {
        id: 'pipelineStage',
        accessorFn: (r) => s63(r.leadStage) || s63(r.pipelineStage) || 'new',
        header: 'Stage',
        cell: ({ getValue, row }) => {
          const val = (s63(getValue()) || 'new').toLowerCase();
          const toneMap = {
            new: 'neutral',
            scheduled: 'emerald',
            call_booked: 'emerald',
            follow_up: 'amber',
            unlocked: 'sky',
            converted: 'emerald',
            placed: 'emerald',
            lost: 'rose',
          };
          const labelMap = {
            new: 'New',
            scheduled: 'Call Booked',
            call_booked: 'Call Booked',
            follow_up: 'Follow-Up',
            unlocked: 'Unlocked',
            converted: 'Converted',
            placed: 'Converted',
            lost: 'Lost',
          };
          // Round81: stage yahin se badlo — pehle sirf badge tha aur
          // kanban drag phone/touch par chalta hi nahi tha, isliye
          // "pipeline stage update nahi hota" lagta tha.
          const selectVal = val === 'call_booked' ? 'scheduled' : val === 'placed' ? 'converted' : val;
          return (
            <select
              aria-label="Pipeline stage"
              value={['new','scheduled','follow_up','unlocked','converted','lost'].includes(selectVal) ? selectVal : 'new'}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => { e.stopPropagation(); handleMoveStage(row.original, e.target.value); }}
              className="h-7 rounded-md border border-[#E2E8F0] bg-white px-1.5 text-[11px] font-medium text-slate-700 focus:border-[#15803D] focus:outline-none"
            >
              <option value="new">New</option>
              <option value="scheduled">Call Booked</option>
              <option value="follow_up">Follow-Up</option>
              <option value="unlocked">Unlocked</option>
              <option value="converted">Converted</option>
              <option value="lost">Lost</option>
            </select>
          );
        },
      },
      {
        id: 'runCost',
        accessorFn: (r) => {
          const total = chartNumber(r.aiCostUsd ?? r.runCostUsd ?? r.costUsd ?? 0);
          if (isOrOnly) {
            return chartNumber(
              r.openrouterCostUsd ??
                r.orCostUsd ??
                (r.costBreakdown?.apify != null
                  ? Math.max(0, total - chartNumber(r.costBreakdown.apify))
                  : total)
            );
          }
          return total;
        },
        header: () => (isOrOnly ? 'Run Cost (OR)' : 'Run Cost (All)'),
        cell: ({ getValue }) => {
          const usd = getValue();
          return (
            <span className="font-mono-num text-[11px] text-slate-600">
              {formatCostUsd(usd)} / {formatCostInr(usd)}
            </span>
          );
        },
      },
      {
        id: 'callBooked',
        accessorFn: (r) => r.callBooked === true || r.isCallBooked === true,
        header: 'Call Booked',
        cell: ({ getValue }) =>
          getValue() ? (
            <Badge tone="emerald">Booked</Badge>
          ) : (
            <span className="text-xs text-slate-400">No</span>
          ),
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: 'Created',
        cell: ({ getValue }) => (
          <span className="font-mono-num text-[11px] text-slate-500">
            {formatDate(getValue())}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          const unlocked =
            r.isUnlocked === true || r.unlocked === true || r.accessStatus === 'unlocked';
          return (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedLead(r);
                }}
                className="cursor-pointer rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                title="Open dossier"
              >
                <Eye className="h-3 w-3" />
              </button>
              {!unlocked && (
                <button
                  type="button"
                  onClick={(e) => handleQuickUnlock(e, r)}
                  className="cursor-pointer rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                  title="1-Click Unlock"
                >
                  <Unlock className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        },
      },
    ],
    [copiedId, filteredData, selectedIds, isOrOnly]
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting, columnVisibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 25 },
    },
  });

  return (
    <div className="min-w-0 space-y-4">
      <SectionHeader
        title="Candidates CRM"
        subtitle="Leads, dossiers, unlock & export"
        actions={
          <>
            {/* Table | Board Toggle */}
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-500 hover:text-[#0F172A]'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('board')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'board'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-500 hover:text-[#0F172A]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Board
              </button>
            </div>

            <div className="relative">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowColMenu((v) => !v)}
              >
                <Columns3 className="h-3.5 w-3.5" />
                Columns
              </Button>
              {showColMenu && (
                <div className="absolute right-0 z-20 mt-1.5 w-48 rounded-lg border border-[#E2E8F0] bg-white p-2 shadow-lg">
                  {table.getAllLeafColumns().map((col) => (
                    <label
                      key={col.id}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={col.getIsVisible()}
                        onChange={col.getToggleVisibilityHandler()}
                        className="accent-[#15803D]"
                      />
                      <span>
                        {typeof col.columnDef.header === 'string'
                          ? col.columnDef.header
                          : col.id}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={handleExportCsv}
              disabled={exporting}
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Exporting…' : 'Export Filtered CSV'}
            </Button>
          </>
        }
      />

      <ErrorBanner error={error} onRetry={loadLeads} />

      {/* 1-Click Smart Filter Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SMART_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p.id)}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              activePreset === p.id
                ? 'border-[#15803D] bg-[#15803D] text-white'
                : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Faceted Filter Bar */}
      <Surface className="p-3.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              placeholder="Search name, email, phone, title, role…"
              className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAF9] pr-2.5 pl-8 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#15803D] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs text-slate-700 focus:border-[#15803D] focus:outline-none"
          >
            <option value="">All Target Roles</option>
            {uniqueRoles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={scoreRange}
            onChange={(e) => setScoreRange(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs text-slate-700 focus:border-[#15803D] focus:outline-none"
          >
            <option value="all">All Scores</option>
            <option value="lt50">Score &lt; 50</option>
            <option value="50-75">Score 50–75</option>
            <option value="75+">Score 75+</option>
          </select>

          <select
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs text-slate-700 focus:border-[#15803D] focus:outline-none"
          >
            <option value="all">All Bottlenecks</option>
            {uniquePhases.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={accessFilter}
            onChange={(e) => setAccessFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs text-slate-700 focus:border-[#15803D] focus:outline-none"
          >
            <option value="all">All Access</option>
            <option value="teaser">50% Teaser</option>
            <option value="unlocked">Full Unlocked</option>
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs text-slate-700 focus:border-[#15803D] focus:outline-none"
          >
            <option value="all">All Stages</option>
            <option value="new">New</option>
            <option value="scheduled">Call Booked</option>
            <option value="follow_up">Follow-Up</option>
            <option value="unlocked">Unlocked</option>
            <option value="converted">Converted</option>
            <option value="lost">Lost</option>
          </select>

          <div className="flex items-center gap-1.5">
            <select
              value={callFilter}
              onChange={(e) => setCallFilter(e.target.value)}
              className="h-8 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs text-slate-700 focus:border-[#15803D] focus:outline-none"
            >
              <option value="all">Call: Any</option>
              <option value="yes">Call Booked</option>
              <option value="no">Not Booked</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-slate-500 hover:bg-slate-50 hover:text-[#0F172A]"
              title="Reset filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-2">
            <span>Date range:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="font-mono-num h-7 rounded border border-[#E2E8F0] px-2 text-[11px] text-slate-700"
            />
            <span>to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="font-mono-num h-7 rounded border border-[#E2E8F0] px-2 text-[11px] text-slate-700"
            />
          </div>
          <div className="flex items-center gap-3">
            <CostModeToggle />
            <div className="font-mono-num">
              Showing <strong>{filteredData.length}</strong> of{' '}
              <strong>{leads.length}</strong> candidates
            </div>
          </div>
        </div>
      </Surface>

      {/* Excel-Grade Data Grid OR Kanban Board */}
      {viewMode === 'board' ? (
        loading ? (
          <Surface className="p-5">
            <Skeleton className="h-64 w-full" />
          </Surface>
        ) : (
          <KanbanBoard
            leads={filteredData}
            onMoveStage={handleMoveStage}
            onSelectLead={setSelectedLead}
            onQuickUnlock={handleQuickUnlock}
          />
        )
      ) : (
        <Surface className="overflow-hidden">
        {loading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : filteredData.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No matching candidates found"
            description="Adjust search or filters."
            action={
              leads.length > 0 && (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Clear Filters
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="max-w-full w-full overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header, idx) => (
                        <th
                          key={header.id}
                          onClick={header.column.getToggleSortingHandler()}
                          className={`px-3.5 py-2.5 whitespace-nowrap select-none ${
                            header.column.getCanSort()
                              ? 'cursor-pointer hover:text-[#0F172A]'
                              : ''
                          } ${
                            idx === 0
                              ? 'sticky left-0 z-10 border-r border-[#E2E8F0] bg-[#F8FAFC]'
                              : ''
                          }`}
                        >
                          <div className="flex items-center gap-1">
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )}
                            {header.column.getCanSort() && (
                              <ArrowUpDown className="h-3 w-3 text-slate-400" />
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedLead(row.original)}
                      className="cursor-pointer transition-colors hover:bg-emerald-50/40"
                    >
                      {row.getVisibleCells().map((cell, idx) => (
                        <td
                          key={cell.id}
                          className={`px-3.5 py-2.5 whitespace-nowrap ${
                            idx === 0
                              ? 'sticky left-0 z-10 border-r border-[#E2E8F0] bg-white'
                              : ''
                          }`}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={table.getState().pagination.pageSize}
                  onChange={(e) => table.setPageSize(Number(e.target.value))}
                  className="font-mono-num h-7 rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  {[25, 50, 100].map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono-num">
                  Page {table.getState().pagination.pageIndex + 1} of{' '}
                  {table.getPageCount()}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => table.previousPage()}
                  disabled={!table.getCanPreviousPage()}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => table.nextPage()}
                  disabled={!table.getCanNextPage()}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Surface>
      )}

      {/* Floating Bottom Bulk Action Bar with spring physics */}
      <AnimatePresence>
        {viewMode === 'table' && selectedIdList.length > 0 && (
          <motion.div
            initial={{ y: 32, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 32, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', damping: 26, stiffness: 350 }}
            className="fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs text-[#0F172A] shadow-xl max-w-[calc(100vw-1.5rem)]"
          >
            <span className="font-mono-num font-semibold text-[#15803D]">
              Selected {selectedIdList.length}
            </span>
            <span className="h-4 w-px bg-[#E2E8F0]" />
            <Button
              size="sm"
              variant="primary"
              disabled={bulkBusy}
              onClick={handleBulkUnlock}
            >
              <Unlock className="h-3 w-3" />
              Unlock All
            </Button>
            <select
              defaultValue=""
              disabled={bulkBusy}
              onChange={(e) => {
                if (e.target.value) handleBulkMoveStage(e.target.value);
                e.target.value = '';
              }}
              className="h-7 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-slate-700 focus:border-[#15803D] focus:outline-none"
            >
              <option value="" disabled>
                Move Stage…
              </option>
              <option value="new">New</option>
              <option value="scheduled">Call Booked</option>
              <option value="follow_up">Follow-Up</option>
              <option value="unlocked">Unlocked</option>
              <option value="converted">Converted</option>
            </select>
            <Button
              size="sm"
              variant="secondary"
              onClick={handleExportSelectedCsv}
            >
              <Download className="h-3 w-3" />
              Export Selected CSV
            </Button>
            <button
              type="button"
              onClick={() => setSelectedIds({})}
              className="cursor-pointer text-[11px] text-slate-500 hover:text-[#0F172A] transition-colors ml-1"
            >
              Clear
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedLead && (
          <CandidateDossierDrawer
            lead={selectedLead}
            onClose={() => setSelectedLead(null)}
            onUpdated={loadLeads}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
