import React, { useEffect, useState, useMemo, useCallback, Suspense, lazy } from 'react';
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
import {
  formatInr,
  formatUsd,
  getScoreTone,
  normalizeWhatsAppUrl,
} from '../lib/format';
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  EmptyState,
  ErrorBanner,
} from '../components/ui/Primitives';
/* PERF: drawer pulls the PDF/DOCX chain; load it on first candidate click, not with the CRM table. */
const CandidateDossierDrawer = lazy(() => import('../components/crm/CandidateDossierDrawer'));
import AccessSourceBadge, { getAccessSourceInfo } from '../components/crm/AccessSourceBadge';
import { listRowV2Badges, latestAttemptDisplay, displayText as v2DisplayText, displayNumber, bottleneckText, atsMatchPct } from '../lib/v2Display';
const KanbanBoard = lazy(() => import('../components/crm/KanbanBoard'));
import { useCostMode, CostModeToggle, COST_MODES, runCostForMode } from '../lib/costMode';
import { useFxRate } from '../lib/fxRate';


const displayText = v2DisplayText;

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
        (l) => String(l._id || l.id) === String(leadIdParam)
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
        (l) => ({
          ...l,
          name: displayText(l.candidateName || l.name || l.fullName),
          email: displayText(l.email), phone: displayText(l.phone || l.whatsapp),
          yoe: displayText(l.yoe),
          overallScore: displayNumber(l.overallScore ?? l.atsScore ?? l.resumeScore) ?? 0,
          atsMatchPct: atsMatchPct(l.atsMatchPct, l.v2?.keyword_alignment, l.keywordAlignment),
          bottleneckPhase: bottleneckText(l.bottleneckPhase, l.bottleneck, l.primaryBottleneck, l.detectedPhase, l.v2?.diagnosis?.bottleneck, l.v2?.diagnosis),
          targetRole: displayText(l.targetRole || l.role), role: displayText(l.role || l.targetRole),
          isUnlocked: Boolean(l.reportUnlocked || l.isUnlocked || l.unlocked),
          callBooked: Boolean(l.callBooked || l.leadStage === 'scheduled'),
        })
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
      const score = Number(row.overallScore ?? row.score ?? row.atsScore ?? 0);
      if (scoreRange === 'lt50' && score >= 50) return false;
      if (scoreRange === '50-75' && (score < 50 || score > 75)) return false;
      if (scoreRange === '75+' && score < 75) return false;

      if (roleFilter && (row.targetRole || row.role) !== roleFilter) {
        return false;
      }
      if (phaseFilter !== 'all' && row.bottleneckPhase !== phaseFilter) {
        return false;
      }

      const unlocked = Boolean(
        row.isUnlocked ||
          row.unlocked ||
          row.accessStatus === 'unlocked' ||
          row.accessLevel === 'full'
      );
      if (accessFilter === 'unlocked' && !unlocked) return false;
      if (accessFilter === 'teaser' && unlocked) return false;

      if (stageFilter !== 'all') {
        const st = String(
          row.leadStage || row.pipelineStage || 'new'
        ).toLowerCase();
        if (st !== stageFilter) return false;
      }

      // Smart Preset filters
      if (activePreset === 'needs_unlock' && unlocked) return false;
      if (activePreset === 'calls_booked') {
        const isBooked = Boolean(
          row.callBooked ||
            row.isCallBooked ||
            row.leadStage === 'scheduled' ||
            row.pipelineStage === 'scheduled'
        );
        if (!isBooked) return false;
      }
      if (activePreset === 'follow_up') {
        const todayIso = new Date().toISOString().slice(0, 10);
        const isFollowStage =
          row.leadStage === 'follow_up' || row.pipelineStage === 'follow_up';
        const isDue =
          row.followUpDate &&
          String(row.followUpDate).slice(0, 10) <= todayIso;
        if (!isFollowStage && !isDue) return false;
      }
      if (activePreset === 'high_score' && score < 75) return false;

      const booked = Boolean(row.callBooked || row.isCallBooked);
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
          row.name,
          row.fullName,
          row.email,
          row.phone,
          row.whatsapp,
          row.jobTitle,
          row.targetRole,
          row.role,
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
        String(l._id || l.id) === String(id)
          ? { ...l, leadStage: targetStage, pipelineStage: targetStage }
          : l
      )
    );
    try {
      await api.updateLead(id, { stage: targetStage });
      // Success toast only after the API confirms the move (previously the
      // Kanban board toasted before the call, so a failed move still
      // reported success).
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
      .map((row) =>
        row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
      )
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
              checked={Boolean(selectedIds[id])}
              onChange={(e) => {
                setSelectedIds((prev) => ({
                  ...prev,
                  [id]: e.target.checked,
                }));
              }}
              onClick={(e) => e.stopPropagation()}
              className="accent-[#15803D]"
              aria-label={`Select ${row.original.name || 'candidate'}`}
            />
          );
        },
      },
      {
        id: 'name',
        accessorFn: (r) => r.name || r.fullName || 'Unnamed',
        header: 'Candidate',
        cell: ({ row }) => {
          const r = row.original;
          const name = r.name || r.fullName || 'Unnamed';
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
                {(r.jobTitle || r.email) && (
                  <div className="max-w-[220px] truncate text-[11px] text-slate-500">
                    {[r.jobTitle, r.email].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: 'phone',
        accessorFn: (r) => r.phone || r.whatsapp || '',
        header: 'Phone / WhatsApp',
        cell: ({ row }) => {
          const r = row.original;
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
                  href={wa}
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
                  {r.yoe} YOE
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'score',
        accessorFn: (r) => Number(r.overallScore ?? r.score ?? r.atsScore ?? -1),
        header: 'Score',
        cell: ({ row }) => {
          const raw =
            row.original.overallScore ?? row.original.score ?? row.original.atsScore ?? null;
          if (raw === null || !Number.isFinite(Number(raw))) {
            return <span className="text-xs text-slate-400 italic">Not assessed</span>;
          }
          const val = Number(raw);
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
        accessorFn: (r) => getAccessSourceInfo(r).label,
        header: 'Access',
        cell: ({ row }) => <AccessSourceBadge lead={row.original} />,
      },
      {
        id: 'v2Status',
        accessorFn: (r) => listRowV2Badges(r).map((b) => b.label).join(' '),
        header: 'V2',
        cell: ({ row }) => {
          const badges = listRowV2Badges(row.original);
          if (badges.length === 0) {
            return <span className="text-slate-400">—</span>;
          }
          return (
            <div className="flex max-w-[180px] flex-wrap gap-1">
              {badges.map((b) => (
                <Badge key={b.key} tone={b.tone} className="whitespace-normal">
                  <span title={b.title}>{b.label}</span>
                </Badge>
              ))}
            </div>
          );
        },
      },
      {
        id: 'pipelineStage',
        accessorFn: (r) => r.leadStage || r.pipelineStage || 'new',
        header: 'Stage',
        cell: ({ getValue }) => {
          const val = String(getValue() || 'new').toLowerCase();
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
          return (
            <Badge tone={toneMap[val] || 'neutral'}>
              {labelMap[val] || val}
            </Badge>
          );
        },
      },
      {
        id: 'runCost',
        accessorFn: (r) => runCostForMode(r, isOrOnly).usd,
        header: () =>
          isOrOnly ? 'Run Cost (OpenRouter only)' : 'Run Cost (All cost)',
        cell: ({ row, getValue }) => {
          const usd = getValue();
          const { estimated } = runCostForMode(row.original, isOrOnly);
          return (
            <span
              className="font-mono-num text-[11px] text-slate-600"
              title={
                estimated
                  ? 'Includes an Apify estimate — the actual scrape charge was not returned for this run'
                  : undefined
              }
            >
              {estimated ? '~' : ''}
              {formatCostUsd(usd)} / {formatCostInr(usd)}
              {estimated ? ' (est.)' : ''}
            </span>
          );
        },
      },
      {
        id: 'attempts',
        accessorFn: (r) => {
          const times = (Array.isArray(r.attempts) ? r.attempts : [])
            .map((a) => new Date(a?.attemptedAt || a?.reportGeneratedAt || 0).getTime())
            .filter((t) => Number.isFinite(t) && t > 0);
          return times.length
            ? Math.max(...times)
            : new Date(r.createdAt || 0).getTime() || 0;
        },
        header: 'Attempt / Report (IST)',
        cell: ({ row }) => {
          const latest = latestAttemptDisplay(row.original);
          if (!latest) return <span className="text-slate-400">—</span>;
          return (
            <div className="min-w-[170px] text-[11px] leading-snug">
              <div className="font-mono-num font-medium whitespace-nowrap text-[#0F172A]">
                {latest.isFallback ? 'Created ' : 'Attempt '}
                {latest.attemptedAt || '—'}
                {!latest.isFallback && latest.count > 1 && (
                  <span className="ml-1 text-slate-400">({latest.count} attempts)</span>
                )}
              </div>
              <div className="font-mono-num whitespace-nowrap text-slate-500">
                {latest.isFallback
                  ? latest.reportGeneratedAt
                    ? `Updated ${latest.reportGeneratedAt}`
                    : 'Attempts data not returned'
                  : latest.reportGeneratedAt
                    ? `Report ${latest.reportGeneratedAt}`
                    : 'Report not generated'}
              </div>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          const unlocked = Boolean(
            r.isUnlocked || r.unlocked || r.accessStatus === 'unlocked'
          );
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
    <div className="space-y-4">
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
          <Suspense fallback={<Surface className="p-5"><Skeleton className="h-64 w-full" /></Surface>}>
          <KanbanBoard
            leads={filteredData}
            onMoveStage={handleMoveStage}
            onSelectLead={setSelectedLead}
            onQuickUnlock={handleQuickUnlock}
          />
          </Suspense>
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
            <div className="overflow-x-auto">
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
          <Suspense fallback={null}>
            <CandidateDossierDrawer
            lead={selectedLead}
            onClose={() => setSelectedLead(null)}
            onUpdated={loadLeads}
          />
          </Suspense>
        )}
      </AnimatePresence>
    </div>
  );
}
