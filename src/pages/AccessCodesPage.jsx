import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ticket,
  Plus,
  Copy,
  Check,
  Download,
  Search,
  Ban,
  RefreshCw,
  Calendar,
  Layers,
  CheckCircle2,
  Clock,
  AlertOctagon,
  X,
} from 'lucide-react';
import { api, triggerBlobDownload } from '../lib/api';
import { formatDate, formatNumber } from '../lib/format';
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  EmptyState,
  ErrorBanner,
} from '../components/ui/Primitives';
import { useToast } from '../components/ui/ToastProvider';

const STATUS_CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'redeemed', label: 'Redeemed' },
  { id: 'revoked', label: 'Revoked' },
  { id: 'expired', label: 'Expired' },
];

const STATUS_TONE = {
  active: 'emerald',
  redeemed: 'sky',
  revoked: 'rose',
  expired: 'amber',
};

const STATUS_LABEL = {
  active: 'Active',
  redeemed: 'Redeemed',
  revoked: 'Revoked',
  expired: 'Expired',
};

function deriveStatus(code) {
  const raw = String(code?.status || '').toLowerCase().trim();
  if (raw === 'revoked' || code?.revokedAt) return 'revoked';
  if (raw === 'redeemed' || raw === 'used' || code?.redeemedAt || code?.usedAt) {
    return 'redeemed';
  }
  if (raw === 'expired') return 'expired';
  if (code?.expiresAt) {
    const exp = new Date(code.expiresAt);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
      return 'expired';
    }
  }
  return 'active';
}

function normalizeCode(raw) {
  const id = raw?._id || raw?.id || raw?.code;
  const status = deriveStatus(raw);
  const redeemedBy = raw?.redeemedBy || raw?.usedBy || null;
  const redeemedEmail =
    raw?.redeemedByEmail ||
    raw?.usedByEmail ||
    (typeof redeemedBy === 'object' ? redeemedBy?.email : '') ||
    (typeof redeemedBy === 'string' && redeemedBy.includes('@') ? redeemedBy : '');
  const redeemedName =
    raw?.redeemedByName ||
    raw?.usedByName ||
    (typeof redeemedBy === 'object'
      ? redeemedBy?.name || redeemedBy?.candidateName || redeemedBy?.fullName
      : '') ||
    (typeof redeemedBy === 'string' && !redeemedBy.includes('@') ? redeemedBy : '');

  return {
    ...raw,
    id,
    code: String(raw?.code || ''),
    batchLabel: raw?.batchLabel || raw?.batch || '',
    status,
    redeemedEmail: redeemedEmail || '',
    redeemedName: redeemedName || '',
    redeemedAt: raw?.redeemedAt || raw?.usedAt || null,
    expiresAt: raw?.expiresAt || null,
    createdAt: raw?.createdAt || null,
  };
}

function exportCodesCsv(rows, filenamePrefix = 'access-codes') {
  const headers = ['Code', 'Batch Label', 'Status', 'Expires At', 'Created At'];
  const csvRows = rows.map((r) => [
    r.code || '',
    r.batchLabel || '',
    r.status || 'active',
    r.expiresAt ? new Date(r.expiresAt).toISOString().slice(0, 10) : '',
    r.createdAt ? new Date(r.createdAt).toISOString() : '',
  ]);
  const csv = [headers, ...csvRows]
    .map((line) =>
      line.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
    )
    .join('\r\n');
  triggerBlobDownload(
    new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' }),
    `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`
  );
}

export default function AccessCodesPage() {
  const toast = useToast();

  const [codes, setCodes] = useState([]);
  const [serverSummary, setServerSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Bulk Generator form
  const [count, setCount] = useState(10);
  const [batchLabel, setBatchLabel] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [generating, setGenerating] = useState(false);

  // Newly generated result panel
  const [generatedBatch, setGeneratedBatch] = useState(null);
  const [copiedAll, setCopiedAll] = useState(false);

  // Row copy & revoke state
  const [copiedId, setCopiedId] = useState(null);
  const [revokingId, setRevokingId] = useState(null);

  const loadCodes = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listAccessCodes({ limit: 500 });
      const rawList =
        res?.codes ||
        res?.accessCodes ||
        res?.data?.codes ||
        res?.data ||
        (Array.isArray(res) ? res : []);
      const normalized = (Array.isArray(rawList) ? rawList : []).map(normalizeCode);
      setCodes(normalized);

      const summary = res?.summary || res?.counts || res?.stats || null;
      setServerSummary(summary && typeof summary === 'object' ? summary : null);
    } catch (err) {
      setError(err.message || 'Failed to load access codes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCodes();
    const onRefresh = () => loadCodes();
    window.addEventListener('cgps:refresh', onRefresh);
    return () => window.removeEventListener('cgps:refresh', onRefresh);
  }, [loadCodes]);

  const counts = useMemo(() => {
    const computed = { active: 0, redeemed: 0, revoked: 0, expired: 0 };
    codes.forEach((c) => {
      if (computed[c.status] !== undefined) computed[c.status] += 1;
    });
    return {
      active: serverSummary?.active ?? computed.active,
      redeemed: serverSummary?.redeemed ?? computed.redeemed,
      revoked: serverSummary?.revoked ?? computed.revoked,
      expired: serverSummary?.expired ?? computed.expired,
    };
  }, [codes, serverSummary]);

  const filteredCodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return codes.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q) {
        const hay = [c.code, c.batchLabel, c.redeemedEmail, c.redeemedName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [codes, statusFilter, search]);

  async function handleGenerate(e) {
    e.preventDefault();
    const parsedCount = Math.min(200, Math.max(1, Number(count) || 10));
    setCount(parsedCount);
    setGenerating(true);
    setError('');
    try {
      const payload = {
        count: parsedCount,
        batchLabel: batchLabel.trim() || undefined,
        expiresAt: expiresAt || undefined,
      };
      const res = await api.bulkGenerateAccessCodes(payload);
      const rawCreated =
        res?.codes ||
        res?.accessCodes ||
        res?.data?.codes ||
        res?.data ||
        (Array.isArray(res) ? res : []);
      const normalized = (Array.isArray(rawCreated) ? rawCreated : []).map((item) =>
        typeof item === 'string'
          ? normalizeCode({
              code: item,
              batchLabel: payload.batchLabel,
              status: 'active',
              expiresAt: payload.expiresAt,
              createdAt: new Date().toISOString(),
            })
          : normalizeCode(item)
      );

      setGeneratedBatch({
        codes: normalized,
        batchLabel: payload.batchLabel || 'Untitled Batch',
        expiresAt: payload.expiresAt || null,
        createdAt: new Date().toISOString(),
      });
      setCopiedAll(false);
      toast.success(
        `Generated ${normalized.length || parsedCount} access code(s).`,
        'Codes Generated'
      );
      await loadCodes();
    } catch (err) {
      setError(err.message || 'Failed to generate access codes.');
      toast.error(err.message || 'Failed to generate access codes.', 'Error');
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopyAllGenerated() {
    if (!generatedBatch?.codes?.length) return;
    const text = generatedBatch.codes.map((c) => c.code).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAll(true);
      toast.success(`Copied ${generatedBatch.codes.length} codes to clipboard.`, 'Copied All');
      setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      toast.error('Clipboard copy failed.', 'Copy Error');
    }
  }

  function handleDownloadGeneratedCsv() {
    if (!generatedBatch?.codes?.length) return;
    const slug = String(generatedBatch.batchLabel || 'access-codes')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    exportCodesCsv(generatedBatch.codes, slug || 'access-codes');
    toast.info('Downloaded CSV for newly generated codes.', 'CSV Exported');
  }

  async function handleCopySingle(item) {
    try {
      await navigator.clipboard.writeText(item.code);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast.error('Failed to copy code.', 'Copy Error');
    }
  }

  async function handleRevoke(item) {
    const ok = window.confirm(
      `Revoke access code "${item.code}"? Candidates will no longer be able to redeem it.`
    );
    if (!ok) return;
    setRevokingId(item.id);
    setError('');
    try {
      await api.revokeAccessCode(item.id);
      toast.success(`Revoked code ${item.code}.`, 'Code Revoked');
      await loadCodes();
    } catch (err) {
      setError(err.message || 'Failed to revoke access code.');
      toast.error(err.message || 'Failed to revoke access code.', 'Revoke Error');
    } finally {
      setRevokingId(null);
    }
  }

  const kpiCards = [
    {
      label: 'Active',
      value: counts.active,
      icon: CheckCircle2,
      iconClass: 'text-emerald-600',
      bgClass: 'bg-emerald-50 border-emerald-200',
      valueClass: 'text-emerald-700',
    },
    {
      label: 'Redeemed',
      value: counts.redeemed,
      icon: Ticket,
      iconClass: 'text-sky-600',
      bgClass: 'bg-sky-50 border-sky-200',
      valueClass: 'text-sky-700',
    },
    {
      label: 'Revoked',
      value: counts.revoked,
      icon: AlertOctagon,
      iconClass: 'text-rose-600',
      bgClass: 'bg-rose-50 border-rose-200',
      valueClass: 'text-rose-700',
    },
    {
      label: 'Expired',
      value: counts.expired,
      icon: Clock,
      iconClass: 'text-amber-600',
      bgClass: 'bg-amber-50 border-amber-200',
      valueClass: 'text-amber-700',
    },
  ];

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Access Codes"
        subtitle="Generate, distribute, and manage coupon codes for report unlocks"
        actions={
          <Button variant="secondary" size="sm" onClick={loadCodes} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      <ErrorBanner error={error} onRetry={loadCodes} />

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map(({ label, value, icon: Icon, iconClass, bgClass, valueClass }) => (
          <Surface key={label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {label}
              </span>
              <span className={`flex h-7 w-7 items-center justify-center rounded-lg border ${bgClass}`}>
                <Icon className={`h-3.5 w-3.5 ${iconClass}`} />
              </span>
            </div>
            <div className={`font-mono-num mt-2 text-2xl font-bold tracking-tight ${valueClass}`}>
              {loading && codes.length === 0 ? '—' : formatNumber(value)}
            </div>
          </Surface>
        ))}
      </div>

      {/* Bulk Generator Card */}
      <Surface className="p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#DCFCE7] text-[#15803D]">
            <Plus className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">Bulk Generate Codes</h2>
            <p className="text-[11px] text-slate-500">
              Create 1–200 single-use coupon codes grouped under a batch label.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleGenerate}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
        >
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              Count (1–200)
            </label>
            <input
              type="number"
              min={1}
              max={200}
              required
              value={count}
              onChange={(e) => setCount(e.target.value)}
              className="font-mono-num h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#15803D] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-5">
            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-600">
              <Layers className="h-3 w-3 text-slate-400" />
              Batch Label
            </label>
            <input
              type="text"
              value={batchLabel}
              onChange={(e) => setBatchLabel(e.target.value)}
              placeholder='e.g. "Team - Rahul"'
              className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#15803D] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-600">
              <Calendar className="h-3 w-3 text-slate-400" />
              Expiry Date (Optional)
            </label>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="font-mono-num h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#15803D] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={generating}
              className="w-full"
            >
              <Ticket className="h-3.5 w-3.5" />
              {generating ? 'Generating…' : 'Generate Codes'}
            </Button>
          </div>
        </form>
      </Surface>

      {/* Generated Result Panel */}
      {generatedBatch && generatedBatch.codes.length > 0 && (
        <Surface className="border-[#86EFAC] bg-emerald-50/40 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Badge tone="forest">
                  {generatedBatch.codes.length} new code
                  {generatedBatch.codes.length === 1 ? '' : 's'}
                </Badge>
                <span className="text-xs font-semibold text-[#0F172A]">
                  {generatedBatch.batchLabel}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                Plain newline-separated list ready to paste into WhatsApp, Slack, or Telegram.
                {generatedBatch.expiresAt && (
                  <span className="ml-1 font-mono-num">
                    Expires {formatDate(generatedBatch.expiresAt)}.
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" size="sm" onClick={handleCopyAllGenerated}>
                {copiedAll ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedAll ? 'Copied All' : 'Copy All'}
              </Button>
              <Button variant="secondary" size="sm" onClick={handleDownloadGeneratedCsv}>
                <Download className="h-3.5 w-3.5" />
                Download CSV
              </Button>
              <button
                type="button"
                onClick={() => setGeneratedBatch(null)}
                className="cursor-pointer rounded-md p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
                title="Dismiss panel"
                aria-label="Dismiss generated codes panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <pre className="font-mono-num mt-3 max-h-56 overflow-y-auto rounded-lg border border-emerald-200 bg-white p-3 text-xs leading-relaxed text-[#0F172A] select-all">
            {generatedBatch.codes.map((c) => c.code).join('\n')}
          </pre>
        </Surface>
      )}

      {/* Codes Table Card */}
      <Surface className="overflow-hidden">
        {/* Search & Status Filter Chips */}
        <div className="flex flex-col gap-3 border-b border-[#E2E8F0] p-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, batch, or email…"
              className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pr-3 pl-8 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#15803D] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_CHIPS.map((chip) => {
              const chipCount = chip.id === 'all' ? codes.length : counts[chip.id] ?? 0;
              const active = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#15803D] bg-[#15803D] text-white'
                      : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`font-mono-num rounded px-1 text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {formatNumber(chipCount)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Table Body */}
        {loading && codes.length === 0 ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : filteredCodes.length === 0 ? (
          <EmptyState
            icon={Ticket}
            title="No access codes found"
            description={
              codes.length === 0
                ? 'Use the Bulk Generator above to create your first batch of coupon codes.'
                : 'Adjust your search query or status filter.'
            }
            action={
              codes.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('all');
                  }}
                >
                  Clear Filters
                </Button>
              )
            }
          />
        ) : (
          <div className="max-w-full overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 whitespace-nowrap">Code</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Batch</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Redeemed By</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Used / Created At</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredCodes.map((item) => {
                  const isActive = item.status === 'active';
                  return (
                    <tr key={item.id} className="hover:bg-emerald-50/30">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="font-mono-num rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                          {item.code}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-700">
                        {item.batchLabel || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <Badge tone={STATUS_TONE[item.status] || 'neutral'}>
                          {STATUS_LABEL[item.status] || item.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {item.redeemedEmail || item.redeemedName ? (
                          <div>
                            {item.redeemedName && (
                              <div className="font-medium text-[#0F172A]">
                                {item.redeemedName}
                              </div>
                            )}
                            {item.redeemedEmail && (
                              <div className="text-[11px] text-slate-500">
                                {item.redeemedEmail}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="font-mono-num text-[11px] text-slate-700">
                          {item.redeemedAt ? (
                            <>Used: {formatDate(item.redeemedAt)}</>
                          ) : (
                            <>Created: {formatDate(item.createdAt)}</>
                          )}
                        </div>
                        {item.expiresAt && (
                          <div className="font-mono-num text-[10px] text-slate-400">
                            Exp: {formatDate(item.expiresAt)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {isActive ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleCopySingle(item)}
                              title="Copy code"
                            >
                              {copiedId === item.id ? (
                                <Check className="h-3 w-3 text-[#10B981]" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              {copiedId === item.id ? 'Copied' : 'Copy'}
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={revokingId === item.id}
                              onClick={() => handleRevoke(item)}
                              className="border-rose-200 text-rose-700 hover:bg-rose-50"
                              title="Revoke code"
                            >
                              <Ban className="h-3 w-3" />
                              {revokingId === item.id ? 'Revoking…' : 'Revoke'}
                            </Button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Surface>
    </div>
  );
}
