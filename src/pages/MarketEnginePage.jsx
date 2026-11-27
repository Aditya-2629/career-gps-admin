import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  Database,
  Play,
  Save,
  CheckCircle2,
  SlidersHorizontal,
  Cpu,
  Plus,
  Trash2,
  Eye,
  X,
  RefreshCw,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatNumber, formatRelativeTime } from '../lib/format';
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  EmptyState,
  ErrorBanner,
} from '../components/ui/Primitives';
import KeyPoolMatrix from '../components/telemetry/KeyPoolMatrix';
import BucketInspectorDrawer from '../components/market/BucketInspectorDrawer';
import { useToast } from '../components/ui/ToastProvider';

export default function MarketEnginePage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [buckets, setBuckets] = useState([]);
  const [schedulerState, setSchedulerState] = useState(null);
  const [statsMeta, setStatsMeta] = useState(null);
  const [rrPools, setRrPools] = useState(null);
  const [config, setConfig] = useState({});
  const [configText, setConfigText] = useState('{}');
  const [savingConfig, setSavingConfig] = useState(false);
  const [scrapingBucket, setScrapingBucket] = useState('');

  // Bucket Inspector & New Bucket Modal
  const [inspectedBucket, setInspectedBucket] = useState(null);
  const [showNewBucket, setShowNewBucket] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newExpTier, setNewExpTier] = useState('3-5');
  const [creatingBucket, setCreatingBucket] = useState(false);

  const loadEngine = useCallback(async () => {
    setError('');
    try {
      const [libRes, cfgRes, keysRes] = await Promise.allSettled([
        api.getMarketLibrary(),
        api.getEngineConfig(),
        api.getEngineKeys(),
      ]);

      if (libRes.status === 'fulfilled') {
        const val = libRes.value || {};
        const list =
          val.buckets ||
          val.data ||
          (Array.isArray(val) ? val : []);
        setBuckets(list);
        setSchedulerState(val.schedulerState || val.scheduler || null);
        setStatsMeta({
          totalBuckets: val.totalBuckets ?? list.length,
          healthy: val.healthy ?? 0,
          needsRefresh: val.needsRefresh ?? 0,
          refreshing: val.refreshing ?? 0,
          empty: val.empty ?? 0,
          lastFullRefresh: val.lastFullRefresh ?? null,
        });
      }
      if (cfgRes.status === 'fulfilled') {
        const c = cfgRes.value || {};
        const targets = c.scrapeTargets || {};
        setConfig(targets);
        setConfigText(JSON.stringify(targets, null, 2));
      }
      if (keysRes.status === 'fulfilled') {
        setRrPools(keysRes.value?.pools || keysRes.value);
      }

      if (libRes.status === 'rejected' && cfgRes.status === 'rejected') {
        setError(
          libRes.reason?.message || 'Failed to load Market Engine endpoints.'
        );
      }
    } catch (err) {
      setError(err.message || 'Failed to load Market Engine data.');
    } finally {
      setLoading(false);
    }
  }, []);

  const schedulerInfo = useMemo(() => {
    const raw = schedulerState;
    const refreshingBucket = buckets.find(
      (b) => b.status === 'refreshing' || scrapingBucket === (b.bucketKey || b.key)
    );
    const staleCount =
      raw?.staleCount ??
      statsMeta?.needsRefresh ??
      buckets.filter((b) => Number(b.jobCount ?? 0) < 8 || b.status === 'needs_refresh').length;
    const pendingCount = raw?.pendingCount ?? raw?.queueLength ?? 0;

    if (raw) {
      if (typeof raw === 'string') {
        if (raw.toLowerCase().includes('defer')) {
          return {
            status: 'deferred',
            label: 'Deferred (Live Traffic)',
            detail: staleCount > 0 ? `${staleCount} stale queued` : 'Queue paused',
            staleCount,
            pendingCount,
          };
        }
        if (raw.toLowerCase().includes('enrich') || raw.toLowerCase().includes('run')) {
          const bName = refreshingBucket?.roleName || refreshingBucket?.bucketKey || 'market';
          return {
            status: 'enriching',
            label: `Enriching ${bName}...`,
            detail: pendingCount > 0 ? `${pendingCount} in queue` : 'Active',
            staleCount,
            pendingCount,
          };
        }
        return {
          status: 'ready',
          label: 'Idle Queue: Ready',
          detail: staleCount > 0 ? `${staleCount} stale` : 'All fresh',
          staleCount,
          pendingCount,
        };
      }

      if (raw.isDeferred || raw.status === 'deferred') {
        return {
          status: 'deferred',
          label: 'Deferred (Live Traffic)',
          detail: raw.deferredReason
            ? `${raw.deferredReason}${staleCount > 0 ? ` · ${staleCount} stale` : ''}`
            : staleCount > 0
              ? `${staleCount} stale queued`
              : 'Traffic guard active',
          staleCount,
          pendingCount,
        };
      }

      if (raw.status === 'enriching' || raw.status === 'running' || raw.activeCount > 0 || refreshingBucket) {
        const bucketName =
          raw.currentBucket ||
          refreshingBucket?.roleName ||
          refreshingBucket?.bucketKey ||
          'market';
        return {
          status: 'enriching',
          label: `Enriching ${bucketName}...`,
          detail: pendingCount > 0 ? `${pendingCount} in queue` : 'Active',
          staleCount,
          pendingCount,
        };
      }

      return {
        status: 'ready',
        label: 'Idle Queue: Ready',
        detail: staleCount > 0 ? `${staleCount} stale` : pendingCount > 0 ? `${pendingCount} queued` : 'All fresh',
        staleCount,
        pendingCount,
      };
    }

    if (refreshingBucket || (statsMeta?.refreshing && statsMeta.refreshing > 0)) {
      const bucketName = refreshingBucket?.roleName || refreshingBucket?.bucketKey || 'market';
      return {
        status: 'enriching',
        label: `Enriching ${bucketName}...`,
        detail: staleCount > 0 ? `${staleCount} stale` : 'Active',
        staleCount,
        pendingCount,
      };
    }

    return {
      status: 'ready',
      label: 'Idle Queue: Ready',
      detail: staleCount > 0 ? `${staleCount} stale` : 'All fresh',
      staleCount,
      pendingCount,
    };
  }, [schedulerState, buckets, scrapingBucket, statsMeta]);

  useEffect(() => {
    loadEngine();
    const onRefresh = () => loadEngine();
    window.addEventListener('cgps:refresh', onRefresh);
    return () => window.removeEventListener('cgps:refresh', onRefresh);
  }, [loadEngine]);

  async function handleCreateBucket(e) {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    setCreatingBucket(true);
    setError('');
    setStatusMsg('');
    try {
      await api.createMarketBucket({
        roleName: newRoleName.trim(),
        experienceBucket: newExpTier,
      });
      setNewRoleName('');
      setShowNewBucket(false);
      setStatusMsg('New role bucket created.');
      await loadEngine();
    } catch (err) {
      setError(err.message || 'Failed to create role bucket.');
    } finally {
      setCreatingBucket(false);
    }
  }

  async function handleDeleteBucket(bucketKey) {
    if (!window.confirm(`Delete bucket "${bucketKey}" and its JDs?`)) return;
    setError('');
    try {
      await api.deleteMarketBucket(bucketKey);
      setStatusMsg(`Bucket "${bucketKey}" deleted.`);
      await loadEngine();
    } catch (err) {
      setError(err.message || 'Failed to delete bucket.');
    }
  }

  async function handleScrape(bucketKey) {
    setScrapingBucket(bucketKey);
    setStatusMsg('');
    setError('');
    try {
      const res = await api.scrapeBucket(bucketKey);
      const msg = res?.message || `Scrape triggered for "${bucketKey}".`;
      setStatusMsg(msg);
      toast.success(msg, 'Scraper Triggered');
      await loadEngine();
    } catch (err) {
      const errMsg = err.message || `Scrape failed for "${bucketKey}".`;
      setError(errMsg);
      toast.error(errMsg, 'Scraper Failed');
    } finally {
      setScrapingBucket('');
    }
  }

  async function handleSaveConfig(e) {
    e.preventDefault();
    setSavingConfig(true);
    setStatusMsg('');
    setError('');
    try {
      const parsed = JSON.parse(configText);
      await api.updateEngineConfig(parsed);
      setConfig(parsed);
      setStatusMsg('Engine configuration updated.');
      toast.success('Engine configuration updated successfully.', 'Config Saved');
    } catch (err) {
      setError(err.message || 'Invalid JSON or failed to update config.');
      toast.error('Invalid JSON or failed to update config.', 'Config Error');
    } finally {
      setSavingConfig(false);
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Market JD & Scraper Engine"
        subtitle="Role bucket JD quality gates, skill weightages, 1-click Apify scraping & multi-key pool"
        actions={
          <>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setShowNewBucket(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              New Role Bucket
            </Button>
            <Link
              to="/telemetry#model-switcher"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A] hover:bg-slate-50"
            >
              <Cpu className="h-3.5 w-3.5 text-[#15803D]" />
              Task Model Switcher
            </Link>
          </>
        }
      />

      <ErrorBanner error={error} onRetry={loadEngine} />

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Role Buckets & Quality Gate */}
      <Surface className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Role Buckets &amp; JD Quality Gate
            </h2>
            <p className="text-xs text-slate-500">
              Target 8–10 fresh JDs per bucket for accurate ATS &amp; market benchmarking (100 full target)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live Idle-Scheduler Status Badge */}
            {schedulerInfo.status === 'deferred' ? (
              <div
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 shadow-xs"
                title="Background JD refresh scheduler deferred while candidates take live assessments to protect quota & latency"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                <span className="font-semibold">{schedulerInfo.label}</span>
                {schedulerInfo.detail && (
                  <span className="font-mono-num text-amber-700/80">
                    ({schedulerInfo.detail})
                  </span>
                )}
              </div>
            ) : schedulerInfo.status === 'enriching' ? (
              <div
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 shadow-xs"
                title="Scheduler is actively enriching role bucket JDs via Apify"
              >
                <RefreshCw className="h-3 w-3 animate-spin text-[#15803D]" />
                <span className="font-semibold">{schedulerInfo.label}</span>
                {schedulerInfo.detail && (
                  <span className="font-mono-num text-emerald-700/80">
                    ({schedulerInfo.detail})
                  </span>
                )}
              </div>
            ) : (
              <div
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-xs"
                title="Background scheduler is active and monitoring stale buckets"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                <span className="font-semibold">{schedulerInfo.label}</span>
                {schedulerInfo.detail && (
                  <span className="font-mono-num text-slate-500">
                    ({schedulerInfo.detail})
                  </span>
                )}
              </div>
            )}

            <Badge tone="emerald">
              <span className="font-mono-num">{buckets.length}</span> buckets
            </Badge>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : buckets.length === 0 ? (
          <EmptyState
            icon={Database}
            title="No role buckets configured"
            description="Create a new role bucket or inspect /api/admin/market-library."
          />
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {buckets.map((role, idx) => {
              const bucketKey = role.bucketKey || role.key || role._id;
              const jdCount = Number(role.jobCount ?? role.jdCount ?? 0);
              const target = Number(role.targetCount ?? role.targetJdCount ?? 100);
              const pct = Math.min(100, Math.round((jdCount / target) * 100));
              const meetsGate = jdCount >= 8;

              return (
                <div
                  key={bucketKey || idx}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/70"
                >
                  <div className="min-w-[240px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#0F172A]">
                        {role.roleName || role.label || bucketKey}
                      </span>
                      <Badge tone={meetsGate ? 'emerald' : 'amber'}>
                        {meetsGate ? 'Gate Met (8+)' : 'Needs JDs'}
                      </Badge>
                      <span
                        className="font-mono-num inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700"
                        title={`${jdCount} of ${target} JDs collected for this role bucket`}
                      >
                        {formatNumber(jdCount)}/{target}
                      </span>
                    </div>
                    <div className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                      {bucketKey} · Last scraped:{' '}
                      {formatRelativeTime(role.lastScrapedAt || role.updatedAt)}
                    </div>
                  </div>

                  <div className="flex min-w-[160px] max-w-xs flex-1 items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          meetsGate ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-slate-700">
                      {formatNumber(jdCount)}/{target}
                      <span className="ml-1 text-[10px] font-normal text-slate-400">
                        ({pct}%)
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setInspectedBucket(role)}
                    >
                      <Eye className="h-3 w-3 text-[#15803D]" />
                      Inspect / Skills &amp; JDs
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={scrapingBucket === bucketKey}
                      onClick={() => handleScrape(bucketKey)}
                    >
                      <Play className="h-3 w-3 text-[#10B981]" />
                      {scrapingBucket === bucketKey ? 'Scraping…' : 'Scrape'}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleDeleteBucket(bucketKey)}
                      title="Delete Bucket"
                    >
                      <Trash2 className="h-3 w-3 text-rose-500" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Surface>

      {/* API Key Pool & Round-Robin Matrix */}
      <KeyPoolMatrix
        pools={rrPools}
        loading={loading}
        onRefresh={loadEngine}
      />

      {/* Engine Config */}
      <Surface className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#15803D]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Gateway &amp; Scrape Target Config
            </h2>
          </div>
          <span className="font-mono-num text-[11px] text-slate-400">
            {config.primaryModel || 'JSON Editor'}
          </span>
        </div>

        <form onSubmit={handleSaveConfig} className="space-y-3">
          <textarea
            rows={8}
            value={configText}
            onChange={(e) => setConfigText(e.target.value)}
            className="font-mono-num w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAF9] p-3 text-xs text-[#0F172A] focus:border-[#15803D] focus:bg-white focus:outline-none"
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={savingConfig}>
              <Save className="h-3.5 w-3.5" />
              {savingConfig ? 'Saving…' : 'Save Engine Config'}
            </Button>
          </div>
        </form>
      </Surface>

      {/* New Role Bucket Modal */}
      {showNewBucket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setShowNewBucket(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Create New Role Bucket
              </h3>
              <button
                type="button"
                onClick={() => setShowNewBucket(false)}
                className="cursor-pointer rounded p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateBucket} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Target Role Name
                </label>
                <input
                  type="text"
                  required
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="e.g. Staff ML Engineer"
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#15803D] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Experience Tier
                </label>
                <select
                  value={newExpTier}
                  onChange={(e) => setNewExpTier(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs focus:border-[#15803D] focus:outline-none"
                >
                  <option value="0-2">0–2 Years (Junior)</option>
                  <option value="3-5">3–5 Years (Mid)</option>
                  <option value="6-8">6–8 Years (Senior)</option>
                  <option value="8+">8+ Years (Staff / Lead)</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setShowNewBucket(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={creatingBucket}>
                  {creatingBucket ? 'Creating…' : 'Create Bucket'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AnimatePresence>
        {inspectedBucket && (
          <BucketInspectorDrawer
            bucket={inspectedBucket}
            onClose={() => setInspectedBucket(null)}
            onUpdated={loadEngine}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
