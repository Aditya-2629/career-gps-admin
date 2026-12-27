import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  RefreshCw,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatIstTimestamp } from '../lib/v2Display';
import {
  normalizeErrorList,
  normalizeErrorDetail,
  summarizeErrors,
  filterErrors,
  stepsPresent,
  statusLabel,
} from '../lib/errorDisplay';
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  EmptyState,
} from '../components/ui/Primitives';
import { useToast } from '../components/ui/ToastProvider';

const STATUS_FILTERS = [
  { id: 'all', label: 'Sab' },
  { id: 'open', label: 'Abhi chal raha hai' },
  { id: 'resolved', label: 'Theek ho gaya' },
];

function chipClass(active) {
  return `inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
    active
      ? 'border-[#15803D] bg-[#15803D] text-white'
      : 'border-[#E2E8F0] bg-white text-slate-600 hover:border-[#15803D] hover:text-[#15803D]'
  }`;
}

function SummaryCard({ label, value, sub, tone = 'text-[#0F172A]' }) {
  return (
    <Surface className="px-4 py-3.5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className={`mt-1 text-[22px] font-semibold leading-7 ${tone}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </Surface>
  );
}

function DetailRow({ label, children }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-0.5 py-1.5">
      <span className="w-36 shrink-0 text-xs font-medium text-slate-400">
        {label}
      </span>
      <span className="min-w-0 flex-1 text-[13px] text-[#0F172A]">{children}</span>
    </div>
  );
}

function ErrorDetail({ item, detailState, onRetryDetail }) {
  const detail = detailState?.data || null;
  const firstSeen = formatIstTimestamp(detail?.firstSeenAt || item.firstSeenAt);
  const lastSeen = formatIstTimestamp(detail?.lastSeenAt || item.lastSeenAt);
  const count = detail?.count ?? item.count;
  const affected = detail?.affectedCandidates ?? item.affectedCandidates;
  const code = detail?.code || item.code;
  const reopenedCount = detail?.reopenedCount ?? item.reopenedCount ?? 0;
  const resolvedAt = formatIstTimestamp(detail?.resolvedAt || item.resolvedAt);

  return (
    <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-5">
      {detailState?.loading && (
        <div className="space-y-2 py-1" aria-label="Detail load ho raha hai">
          <Skeleton className="h-3.5 w-2/3" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
      )}

      {detailState?.error && (
        <div className="flex flex-wrap items-center gap-3 py-1 text-[13px] text-slate-600">
          <span>Poori detail load nahi ho payi. Neeche jo hai, wahi pakka hai.</span>
          <Button variant="secondary" size="sm" onClick={onRetryDetail}>
            <RefreshCw className="h-3 w-3" /> Dobara try karo
          </Button>
        </div>
      )}

      <div className="divide-y divide-[#E2E8F0]/70">
        {detail?.message && (
          <DetailRow label="Asal error">
            <span className="break-words">{detail.message}</span>
          </DetailRow>
        )}
        {code && (
          <DetailRow label="Error code">
            <span className="font-mono-num break-all text-xs">{code}</span>
          </DetailRow>
        )}
        <DetailRow label="Pehli baar">{firstSeen || '—'}</DetailRow>
        <DetailRow label="Aakhri baar">{lastSeen || '—'}</DetailRow>
        <DetailRow label="Kitni baar hua">
          {count != null ? `${count} baar` : '—'}
        </DetailRow>
        <DetailRow label="Candidate affected">
          {affected != null ? `${affected} candidate` : '—'}
        </DetailRow>
        {reopenedCount > 0 && (
          <DetailRow label="Wapas aaya">
            {`Theek karne ke baad ${reopenedCount} baar wapas aaya — fix kaam nahi kiya lagta hai`}
          </DetailRow>
        )}
        {resolvedAt && (
          <DetailRow label="Theek kab hua">{resolvedAt}</DetailRow>
        )}
        {detail && detail.affectedUserIds.length > 0 && (
          <DetailRow label="Affected candidate">
            <span className="flex flex-wrap gap-1.5">
              {detail.affectedUserIds.slice(0, 20).map((id) => (
                <span
                  key={id}
                  className="font-mono-num rounded-md border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[11px] text-slate-600"
                >
                  {id}
                </span>
              ))}
              {detail.affectedUserIds.length > 20 && (
                <span className="px-1 py-0.5 text-[11px] text-slate-500">
                  +{detail.affectedUserIds.length - 20} aur
                </span>
              )}
            </span>
          </DetailRow>
        )}
        {detail && detail.reportRefs.length > 0 && (
          <DetailRow label="Affected reports">
            <span className="flex flex-wrap gap-1.5">
              {detail.reportRefs.slice(0, 20).map((ref) => (
                <span
                  key={ref}
                  className="font-mono-num rounded-md border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[11px] text-slate-600"
                >
                  {ref}
                </span>
              ))}
              {detail.reportRefs.length > 20 && (
                <span className="px-1 py-0.5 text-[11px] text-slate-500">
                  +{detail.reportRefs.length - 20} aur
                </span>
              )}
            </span>
          </DetailRow>
        )}
        {detail &&
          detail.metaRows.map((row) => (
            <DetailRow key={row.label} label={row.label}>
              <span className="break-words">{row.value}</span>
            </DetailRow>
          ))}
      </div>
    </div>
  );
}

export default function ErrorsPage() {
  const toast = useToast();
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [stepFilter, setStepFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedKey, setExpandedKey] = useState(null);
  const [details, setDetails] = useState({});
  const [resolvingKey, setResolvingKey] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.listErrors();
      setErrors(normalizeErrorList(res));
    } catch (err) {
      setErrors([]);
      setLoadError(
        err?.status === 404
          ? 'Error tracking abhi backend par live nahi hai (API nahi mili). Backend ready hote hi yahan errors dikhenge.'
          : 'Error list load nahi ho payi. Backend chal raha hai ya nahi, ek baar check karo.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const onRefresh = () => load();
    window.addEventListener('cgps:refresh', onRefresh);
    return () => window.removeEventListener('cgps:refresh', onRefresh);
  }, [load]);

  const summary = useMemo(() => summarizeErrors(errors), [errors]);
  const stepChips = useMemo(() => stepsPresent(errors), [errors]);
  const visible = useMemo(
    () => filterErrors(errors, { step: stepFilter, status: statusFilter }),
    [errors, stepFilter, statusFilter]
  );

  const loadDetail = useCallback(async (item) => {
    if (!item.id) return;
    setDetails((prev) => ({ ...prev, [item.key]: { loading: true } }));
    try {
      const res = await api.getErrorDetail(item.id);
      setDetails((prev) => ({
        ...prev,
        [item.key]: { data: normalizeErrorDetail(res) },
      }));
    } catch {
      setDetails((prev) => ({ ...prev, [item.key]: { error: true } }));
    }
  }, []);

  function toggleExpand(item) {
    if (expandedKey === item.key) {
      setExpandedKey(null);
      return;
    }
    setExpandedKey(item.key);
    if (item.id && !details[item.key]?.data && !details[item.key]?.loading) {
      loadDetail(item);
    }
  }

  async function handleResolve(item) {
    if (!item.id || resolvingKey) return;
    setResolvingKey(item.key);
    try {
      await api.resolveError(item.id);
      setErrors((prev) =>
        prev.map((e) => (e.key === item.key ? { ...e, status: 'resolved' } : e))
      );
      toast.success('Error "Theek ho gaya" mark kar diya.', 'Resolved');
    } catch (err) {
      toast.error(
        err?.message || 'Resolve mark nahi ho paya. Dobara try karo.',
        'Error'
      );
    } finally {
      setResolvingKey(null);
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Errors"
        subtitle="Kya toota, kis step par, kab — aur kitne candidate affected. Ek nazar mein."
        actions={
          <Button variant="secondary" onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {/* Summary strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SummaryCard
          label="Aaj ke error"
          value={loading ? '—' : summary.todayCount}
          sub="aaj aakhri baar dikhe hue error"
          tone={summary.todayCount > 0 ? 'text-rose-600' : 'text-[#0F172A]'}
        />
        <SummaryCard
          label="Abhi open"
          value={loading ? '—' : summary.openCount}
          sub={
            summary.openCount > 0
              ? 'inpar dhyaan dena hai'
              : 'kuch bhi open nahi hai'
          }
          tone={summary.openCount > 0 ? 'text-rose-600' : 'text-[#15803D]'}
        />
        <SummaryCard
          label="Sabse zyada dikkat"
          value={loading ? '—' : summary.topStep ? summary.topStep.label : '—'}
          sub={
            summary.topStep
              ? `${summary.topStep.label} step par ${summary.topStep.total} baar error aaya`
              : 'koi step dikkat mein nahi hai'
          }
        />
      </div>

      {/* Filters */}
      {!loading && !loadError && errors.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Step filter">
            <button
              type="button"
              className={chipClass(stepFilter === 'all')}
              onClick={() => setStepFilter('all')}
            >
              Sab steps
            </button>
            {stepChips.map((s) => (
              <button
                key={s.id}
                type="button"
                className={chipClass(stepFilter === s.id)}
                onClick={() => setStepFilter(s.id)}
              >
                {s.label}
                <span className="opacity-70">{s.count}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Status filter">
            {STATUS_FILTERS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={chipClass(statusFilter === s.id)}
                onClick={() => setStatusFilter(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Body states */}
      {loading ? (
        <Surface className="space-y-3 px-5 py-5" aria-label="Errors load ho rahe hain">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </Surface>
      ) : loadError ? (
        <Surface>
          <EmptyState
            icon={AlertTriangle}
            title="Error list nahi mil payi"
            description={loadError}
            action={
              <Button variant="secondary" onClick={load}>
                <RefreshCw className="h-3.5 w-3.5" /> Dobara try karo
              </Button>
            }
          />
        </Surface>
      ) : errors.length === 0 ? (
        <Surface>
          <EmptyState
            icon={CheckCircle2}
            title="Koi error nahi hai"
            description="Sab steps theek chal rahe hain. Kuch tootta hai to yahan saaf dikhega — kya toota, kab, kitne candidate affected."
          />
        </Surface>
      ) : visible.length === 0 ? (
        <Surface>
          <EmptyState
            icon={CheckCircle2}
            title="Is filter mein koi error nahi hai"
            description="Filter badal kar dekho, ya sab errors ek saath dekho."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setStepFilter('all');
                  setStatusFilter('all');
                }}
              >
                Sab errors dikhao
              </Button>
            }
          />
        </Surface>
      ) : (
        <Surface className="divide-y divide-[#E2E8F0] overflow-hidden">
          {visible.map((item) => {
            const open = item.status === 'open';
            const expanded = expandedKey === item.key;
            const lastSeen = formatIstTimestamp(item.lastSeenAt);
            return (
              <div key={item.key} className={open ? '' : 'opacity-75'}>
                <div className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                  <span
                    className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                      open ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    className="min-w-0 flex-1 cursor-pointer text-left"
                    onClick={() => toggleExpand(item)}
                    aria-expanded={expanded}
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-medium text-[#0F172A]">
                        {item.summary}
                      </span>
                      <Badge tone="slate">{item.stepLabel}</Badge>
                      <Badge tone={open ? 'rose' : 'emerald'}>
                        {statusLabel(item.status)}
                      </Badge>
                      {item.reopenedCount > 0 && (
                        <Badge tone="rose">
                          {`Wapas aaya ×${item.reopenedCount}`}
                        </Badge>
                      )}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                      {lastSeen && <span>Aakhri baar: {lastSeen}</span>}
                      {item.count != null && <span>{item.count} baar hua</span>}
                      {item.affectedCandidates != null && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {item.affectedCandidates} candidate affected
                        </span>
                      )}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-2">
                    {open && item.id && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleResolve(item)}
                        disabled={resolvingKey === item.key}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" />
                        {resolvingKey === item.key ? 'Mark ho raha…' : 'Theek ho gaya'}
                      </Button>
                    )}
                    <button
                      type="button"
                      className="cursor-pointer rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      onClick={() => toggleExpand(item)}
                      aria-expanded={expanded}
                      aria-label={expanded ? 'Detail band karo' : 'Detail dekho'}
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>
                </div>
                {expanded && (
                  <ErrorDetail
                    item={item}
                    detailState={details[item.key]}
                    onRetryDetail={() => loadDetail(item)}
                  />
                )}
              </div>
            );
          })}
        </Surface>
      )}
    </div>
  );
}
