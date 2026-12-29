import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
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
  Search,
  Layers,
  FileText,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatNumber, formatRelativeTime, formatDate } from '../lib/format';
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
import {
  SpecializationTag,
  GateChip,
  RelevantJdCount,
  PoolViewNote,
} from '../components/market/SpecializationTag';
import { specializationOf, relevantJdCount, totalJdCount } from '../lib/bucketMeta';
import { useToast } from '../components/ui/ToastProvider';
import { chartNumber } from '../lib/chartNumbers'; // Round57 array/true JD-count/weight fake nahi
const s66 = (v) => (typeof v === 'string' ? v : ''); // Round66: array role/label/skill React-render se asal fake nahi
const s74 = (v) => (typeof v === 'string' ? v : ''); // Round74: array skill name .toLowerCase crash nahi

// Tier is weight-derived (task spec): Core >= 12%, Supporting 5–11%, Bonus < 5%.
function tierFor(weight) {
  const w = chartNumber(weight);
  if (w >= 12) return 'Core';
  if (w >= 5) return 'Supporting';
  return 'Bonus';
}

function normalizeSkill(item, totalJds) {
  const jdCount = chartNumber(
    item.jdCount ?? item.count ?? item.occurrences ?? item.frequency ?? 0
  );
  const rawWeight =
    item.weight ?? item.weightage ?? item.pct ?? item.percentage ?? item.score;
  const weight =
    rawWeight !== undefined && rawWeight !== null
      ? chartNumber(rawWeight)
      : totalJds > 0 && jdCount > 0
        ? Math.round((jdCount / totalJds) * 100)
        : 0;
  return {
    name: s66(item.name) || s66(item.skill) || s66(item.skillName),
    category: tierFor(weight),
    weight,
    jdCount,
    totalJds: chartNumber(item.totalJds ?? totalJds),
  };
}

function bucketKeyOf(b) {
  // Round49: object/array/true key "[object Object]" identity banta tha.
  for (const v of [b?.bucketKey, b?.key, b?._id]) {
    if (typeof v === 'string' && v) return v;
  }
  return '';
}

function yoeOf(b) {
  const direct =
    b.experienceBucket || b.expTier || b.yoeRange || b.experience || b.yoe || '';
  if (typeof direct === 'string' && direct) return direct;
  if (typeof direct === 'number' && Number.isFinite(direct)) return String(direct);
  const key = String(bucketKeyOf(b) || '');
  const parts = key.split('::');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

const TABS = [
  { id: 'overview', label: 'Buckets Overview', icon: Database },
  { id: 'inspector', label: 'JD & Skill Inspector', icon: Layers },
  { id: 'scraper', label: 'Scraper & Scheduler', icon: Play },
];

export default function MarketEnginePage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [tab, setTab] = useState('overview');

  const [buckets, setBuckets] = useState([]);
  const [skillCounts, setSkillCounts] = useState({});
  // Per-bucket Core/Supporting/Bonus counts are cached by bucket key so a
  // full loadEngine() (scrape, save, delete, refresh) does NOT fire one
  // getBucketSkills call per bucket per load. Only buckets without a cached
  // entry are fetched; mutate handlers invalidate just their bucket below.
  const skillCountsCache = useRef({});
  function invalidateBucketCounts(bucketKey) {
    if (bucketKey) delete skillCountsCache.current[bucketKey];
  }
  const [schedulerState, setSchedulerState] = useState(null);
  const [statsMeta, setStatsMeta] = useState(null);
  const [rrPools, setRrPools] = useState(null);
  const [config, setConfig] = useState({});
  const [configText, setConfigText] = useState('{}');
  const [savingConfig, setSavingConfig] = useState(false);
  const [scrapingBucket, setScrapingBucket] = useState('');

  // Inspector tab
  const [inspectorKey, setInspectorKey] = useState('');
  const [inspectorSkills, setInspectorSkills] = useState([]);
  const [inspectorJds, setInspectorJds] = useState([]);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [inspectorError, setInspectorError] = useState('');
  const [skillSearch, setSkillSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('All');
  const [newSkill, setNewSkill] = useState('');
  const [newWeight, setNewWeight] = useState(12);
  const [addingSkill, setAddingSkill] = useState(false);
  const [savingWeights, setSavingWeights] = useState(false);

  // New Bucket Modal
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
        // Per-bucket Core / Supporting / Bonus counts (weight-derived, real API data).
        // Cached: fetch getBucketSkills only for buckets with no cached counts.
        const cached = skillCountsCache.current;
        const liveKeys = new Set(list.map((b) => bucketKeyOf(b)).filter(Boolean));
        Object.keys(cached).forEach((k) => {
          if (!liveKeys.has(k)) delete cached[k];
        });
        const missing = list.filter((b) => {
          const key = bucketKeyOf(b);
          return key && !(key in cached);
        });
        if (missing.length > 0) {
          await Promise.allSettled(
            missing.map(async (b) => {
              const key = bucketKeyOf(b);
              if (!key) return;
              try {
                const res = await api.getBucketSkills(key);
                const totalJds = chartNumber(
                  res?.totalJds ?? b.jobCount ?? b.jdCount ?? 0
                );
                const raw =
                  res?.skills || res?.taxonomy || res?.data ||
                  (Array.isArray(res) ? res : []);
                const mapped = (Array.isArray(raw) ? raw : []).map((s) =>
                  normalizeSkill(s, totalJds)
                );
                cached[key] = {
                  core: mapped.filter((s) => s.category === 'Core').length,
                  supporting: mapped.filter((s) => s.category === 'Supporting').length,
                  bonus: mapped.filter((s) => s.category === 'Bonus').length,
                  total: mapped.length,
                };
              } catch {
                // Leave this bucket without counts; shown as "—".
              }
            })
          );
        }
        setSkillCounts({ ...cached });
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

  const loadInspector = useCallback(
    async (bucketKey) => {
      if (!bucketKey) return;
      setInspectorLoading(true);
      setInspectorError('');
      try {
        const [detailRes, skillsRes] = await Promise.allSettled([
          api.getMarketLibrary(`/${encodeURIComponent(bucketKey)}`),
          api.getBucketSkills(bucketKey),
        ]);
        if (detailRes.status === 'fulfilled') {
          const d =
            detailRes.value?.bucket || detailRes.value?.data || detailRes.value || {};
          const jdList =
            d.jds || d.jobs || d.scrapedJobs || detailRes.value?.jds || [];
          setInspectorJds(Array.isArray(jdList) ? jdList : []);
        }
        if (skillsRes.status === 'fulfilled') {
          const bucket = buckets.find((b) => bucketKeyOf(b) === bucketKey);
          const totalJds = chartNumber(
            skillsRes.value?.totalJds ?? bucket?.jobCount ?? bucket?.jdCount ?? 0
          );
          const raw =
            skillsRes.value?.skills ||
            skillsRes.value?.taxonomy ||
            skillsRes.value?.data ||
            (Array.isArray(skillsRes.value) ? skillsRes.value : []);
          const mapped = (Array.isArray(raw) ? raw : [])
            .map((s) => normalizeSkill(s, totalJds))
            .sort((a, b) => b.weight - a.weight);
          setInspectorSkills(mapped);
        }
      } catch (err) {
        setInspectorError(err.message || 'Failed to inspect bucket.');
      } finally {
        setInspectorLoading(false);
      }
    },
    [buckets]
  );

  const schedulerInfo = useMemo(() => {
    const raw = schedulerState;
    const refreshingBucket = buckets.find(
      (b) => b.status === 'refreshing' || scrapingBucket === (b.bucketKey || b.key)
    );
    const staleCount =
      raw?.staleCount ??
      statsMeta?.needsRefresh ??
      buckets.filter((b) => chartNumber(b.jobCount ?? 0) < 8 || b.status === 'needs_refresh').length;
    const pendingCount = raw?.pendingCount ?? raw?.queueLength ?? 0;

    if (raw) {
      if (typeof raw === 'string') {
        if (raw.toLowerCase().includes('defer')) {
          return { status: 'deferred', label: 'Deferred (Live Traffic)', detail: staleCount > 0 ? `${staleCount} stale queued` : 'Queue paused', staleCount, pendingCount };
        }
        if (raw.toLowerCase().includes('enrich') || raw.toLowerCase().includes('run')) {
          const bName = s66(refreshingBucket?.roleName) || s66(refreshingBucket?.bucketKey) || 'market';
          return { status: 'enriching', label: `Enriching ${bName}...`, detail: pendingCount > 0 ? `${pendingCount} in queue` : 'Active', staleCount, pendingCount };
        }
        return { status: 'ready', label: 'Idle Queue: Ready', detail: staleCount > 0 ? `${staleCount} stale` : 'All fresh', staleCount, pendingCount };
      }
      if (raw.isDeferred || raw.status === 'deferred') {
        return {
          status: 'deferred',
          label: 'Deferred (Live Traffic)',
          detail: raw.deferredReason
            ? `${raw.deferredReason}${staleCount > 0 ? ` · ${staleCount} stale` : ''}`
            : staleCount > 0 ? `${staleCount} stale queued` : 'Traffic guard active',
          staleCount,
          pendingCount,
        };
      }
      if (raw.status === 'enriching' || raw.status === 'running' || raw.activeCount > 0 || refreshingBucket) {
        const bucketName = raw.currentBucket || s66(refreshingBucket?.roleName) || s66(refreshingBucket?.bucketKey) || 'market';
        return { status: 'enriching', label: `Enriching ${bucketName}...`, detail: pendingCount > 0 ? `${pendingCount} in queue` : 'Active', staleCount, pendingCount };
      }
      return { status: 'ready', label: 'Idle Queue: Ready', detail: staleCount > 0 ? `${staleCount} stale` : pendingCount > 0 ? `${pendingCount} queued` : 'All fresh', staleCount, pendingCount };
    }
    if (refreshingBucket || (statsMeta?.refreshing && statsMeta.refreshing > 0)) {
      const bucketName = s66(refreshingBucket?.roleName) || s66(refreshingBucket?.bucketKey) || 'market';
      return { status: 'enriching', label: `Enriching ${bucketName}...`, detail: staleCount > 0 ? `${staleCount} stale` : 'Active', staleCount, pendingCount };
    }
    return { status: 'ready', label: 'Idle Queue: Ready', detail: staleCount > 0 ? `${staleCount} stale` : 'All fresh', staleCount, pendingCount };
  }, [schedulerState, buckets, scrapingBucket, statsMeta]);

  useEffect(() => {
    loadEngine();
    const onRefresh = () => loadEngine();
    window.addEventListener('cgps:refresh', onRefresh);
    return () => window.removeEventListener('cgps:refresh', onRefresh);
  }, [loadEngine]);

  useEffect(() => {
    if (tab === 'inspector' && !inspectorKey && buckets.length > 0) {
      setInspectorKey(bucketKeyOf(buckets[0]));
    }
  }, [tab, inspectorKey, buckets]);

  useEffect(() => {
    if (tab === 'inspector' && inspectorKey) loadInspector(inspectorKey);
  }, [tab, inspectorKey, loadInspector]);

  const inspectorBucket = buckets.find((b) => bucketKeyOf(b) === inspectorKey) || null;

  const filteredSkills = useMemo(() => {
    const q = skillSearch.trim().toLowerCase();
    return inspectorSkills.filter((s) => {
      if (tierFilter !== 'All' && s.category !== tierFilter) return false;
      if (q && !s74(s.name).toLowerCase().includes(q)) return false; // Round74
      return true;
    });
  }, [inspectorSkills, skillSearch, tierFilter]);

  const inspectorTierCounts = useMemo(
    () => ({
      core: inspectorSkills.filter((s) => s.category === 'Core').length,
      supporting: inspectorSkills.filter((s) => s.category === 'Supporting').length,
      bonus: inspectorSkills.filter((s) => s.category === 'Bonus').length,
    }),
    [inspectorSkills]
  );

  function openInspector(bucketKey) {
    setInspectorKey(bucketKey);
    setTab('inspector');
  }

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

  async function handleAddSkill(e) {
    e.preventDefault();
    if (!newSkill.trim() || !inspectorKey) return;
    setAddingSkill(true);
    setInspectorError('');
    try {
      const name = newSkill.trim();
      const weight = chartNumber(newWeight);
      await api.upsertBucketSkill(inspectorKey, {
        skillName: name,
        name,
        category: tierFor(weight),
        weight,
      });
      setNewSkill('');
      toast.success(`Added ${name} (${weight}%) to ${inspectorKey}`, 'Skill Added');
      await loadInspector(inspectorKey);
      invalidateBucketCounts(inspectorKey);
      await loadEngine();
    } catch (err) {
      setInspectorError(err.message || 'Failed to add skill.');
    } finally {
      setAddingSkill(false);
    }
  }

  async function handleSaveWeights() {
    if (!inspectorKey) return;
    setSavingWeights(true);
    setInspectorError('');
    try {
      await Promise.all(
        inspectorSkills.map((s) =>
          api.upsertBucketSkill(inspectorKey, {
            skillName: s.name,
            name: s.name,
            category: tierFor(s.weight),
            weight: chartNumber(s.weight),
          })
        )
      );
      toast.success(`Saved weights for ${inspectorSkills.length} skills in ${inspectorKey}`, 'Weights Saved');
      invalidateBucketCounts(inspectorKey);
      await loadEngine();
    } catch (err) {
      setInspectorError(err.message || 'Failed to save weights.');
    } finally {
      setSavingWeights(false);
    }
  }

  async function handleDeleteSkill(skillName) {
    if (!inspectorKey) return;
    try {
      await api.deleteBucketSkill(inspectorKey, skillName);
      setInspectorSkills((prev) => prev.filter((s) => s.name !== skillName));
      invalidateBucketCounts(inspectorKey);
      await loadEngine();
    } catch (err) {
      setInspectorError(err.message || 'Failed to delete skill.');
    }
  }

  async function handleDeleteJd(jdId) {
    if (!inspectorKey) return;
    try {
      await api.deleteBucketJd(inspectorKey, jdId);
      setInspectorJds((prev) => prev.filter((j) => (typeof j._id === 'string' ? j._id : typeof j.id === 'string' ? j.id : '') !== (typeof jdId === 'string' ? jdId : ''))); // Round80
      invalidateBucketCounts(inspectorKey);
      await loadEngine();
    } catch (err) {
      setInspectorError(err.message || 'Failed to delete JD.');
    }
  }

  const schedulerBadge =
    schedulerInfo.status === 'deferred' ? (
      <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
        <span className="font-semibold">{schedulerInfo.label}</span>
        {schedulerInfo.detail && <span className="font-mono-num text-amber-700/80">({schedulerInfo.detail})</span>}
      </div>
    ) : schedulerInfo.status === 'enriching' ? (
      <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
        <RefreshCw className="h-3 w-3 animate-spin text-[#15803D]" />
        <span className="font-semibold">{schedulerInfo.label}</span>
        {schedulerInfo.detail && <span className="font-mono-num text-emerald-700/80">({schedulerInfo.detail})</span>}
      </div>
    ) : (
      <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700">
        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
        <span className="font-semibold">{schedulerInfo.label}</span>
        {schedulerInfo.detail && <span className="font-mono-num text-slate-500">({schedulerInfo.detail})</span>}
      </div>
    );

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Market JD & Scraper Engine"
        subtitle="Role buckets, skill weightages, Apify scraping & key pools"
        actions={
          <>
            <Button size="sm" variant="primary" onClick={() => setShowNewBucket(true)}>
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

      {/* Tabs */}
      <div className="flex gap-1.5" role="tablist" aria-label="Market Engine sections">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                active ? 'bg-[#15803D] text-white' : 'bg-white text-slate-600 border border-[#E2E8F0] hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <>
          {/* Summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Buckets', value: statsMeta?.totalBuckets ?? buckets.length },
              { label: 'Healthy', value: statsMeta?.healthy ?? 0 },
              { label: 'Needs refresh', value: statsMeta?.needsRefresh ?? 0 },
              { label: 'Empty', value: statsMeta?.empty ?? 0 },
            ].map((s) => (
              <Surface key={s.label} className="px-4 py-3">
                <div className="font-mono-num text-lg font-semibold text-[#0F172A]">{formatNumber(s.value)}</div>
                <div className="text-[11px] text-[#64748B]">{s.label}</div>
              </Surface>
            ))}
          </div>

          <Surface className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#0F172A]">Role Buckets &amp; JD Quality Gate</h2>
              <div className="flex items-center gap-2">
                {schedulerBadge}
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
                  const key = bucketKeyOf(role);
                  const jdCount = chartNumber(role.jobCount ?? role.jdCount ?? 0);
                  const target = chartNumber(role.targetCount ?? role.targetJdCount ?? 100) || 100;
                  const pct = Math.min(100, Math.round((jdCount / target) * 100));
                  const meetsGate = jdCount >= 8;
                  const yoe = yoeOf(role);
                  const counts = skillCounts[key];
                  return (
                    <div key={key || idx} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/70">
                      <div className="min-w-[240px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[#0F172A]">
                            {s66(role.roleName) || s66(role.label) || key}
                            {yoe ? <span className="font-normal text-[#64748B]"> :: {yoe}y</span> : ''}
                          </span>
                          <SpecializationTag bucket={role} />
                          <GateChip bucket={role} />
                          <Badge tone={meetsGate ? 'emerald' : 'amber'}>
                            {meetsGate ? 'Gate Met (8+)' : 'Needs JDs'}
                          </Badge>
                        </div>
                        <div className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                          {key} · <PoolViewNote bucket={role} /> · Last scraped: {formatRelativeTime(role.lastScrapedAt || role.updatedAt)}
                        </div>
                        <div className="font-mono-num mt-1 flex gap-2 text-[11px] text-slate-500">
                          <span>Core <b className="text-emerald-700">{counts ? counts.core : '—'}</b></span>
                          <span>Supporting <b className="text-amber-700">{counts ? counts.supporting : '—'}</b></span>
                          <span>Bonus <b className="text-slate-700">{counts ? counts.bonus : '—'}</b></span>
                        </div>
                      </div>

                      <RelevantJdCount bucket={role} prominent />

                      <div className="flex min-w-[160px] max-w-xs flex-1 items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full ${meetsGate ? 'bg-[#10B981]' : 'bg-[#F59E0B]'}`} style={{ width: `${pct}%` }} />
                        </div>
                        <span className="font-mono-num text-xs font-semibold text-slate-700">
                          {formatNumber(jdCount)}/{target}
                          <span className="ml-1 text-[10px] font-normal text-slate-400">({pct}%)</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => openInspector(key)}>
                          <Eye className="h-3 w-3 text-[#15803D]" />
                          Inspect
                        </Button>
                        <Button size="sm" variant="secondary" disabled={scrapingBucket === key} onClick={() => handleScrape(key)}>
                          <Play className="h-3 w-3 text-[#10B981]" />
                          {scrapingBucket === key ? 'Scraping…' : 'Scrape'}
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => handleDeleteBucket(key)} title="Delete Bucket">
                          <Trash2 className="h-3 w-3 text-rose-500" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Surface>
        </>
      )}

      {tab === 'inspector' && (
        <div className="space-y-5">
          <Surface className="p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-medium text-slate-700">Bucket</label>
              <select
                value={inspectorKey}
                onChange={(e) => setInspectorKey(e.target.value)}
                className="h-8 min-w-[220px] rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs focus:border-[#15803D] focus:outline-none"
              >
                {buckets.map((b) => {
                  const key = bucketKeyOf(b);
                  const yoe = yoeOf(b);
                  const spec = specializationOf(b);
                  const relevant = relevantJdCount(b);
                  const total = totalJdCount(b);
                  // General pool with no relevant count: show its known
                  // pool total, not "— relevant JDs".
                  const countLabel =
                    !spec && relevant === null && total !== null
                      ? `${formatNumber(total)} JDs in pool`
                      : `${relevant === null ? '—' : formatNumber(relevant)} relevant JDs`;
                  return (
                    <option key={key} value={key}>
                      {s66(b.roleName) || s66(b.label) || key}{yoe ? ` :: ${yoe}y` : ''}
                      {spec && s66(spec.label) ? ` · [${s66(spec.label)}]` : ''}
                      {` · ${countLabel}`}
                    </option>
                  );
                })}
              </select>
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={skillSearch}
                  onChange={(e) => setSkillSearch(e.target.value)}
                  placeholder="Search skill…"
                  className="h-8 w-full rounded-lg border border-[#E2E8F0] pl-8 pr-3 text-xs focus:border-[#15803D] focus:outline-none"
                />
              </div>
              <div className="flex gap-1.5">
                {['All', 'Core', 'Supporting', 'Bonus'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTierFilter(t)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                      tierFilter === t
                        ? 'border-[#15803D] bg-[#15803D] text-white'
                        : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {t}
                    {t !== 'All' && (
                      <span className="font-mono-num ml-1">
                        {t === 'Core' ? inspectorTierCounts.core : t === 'Supporting' ? inspectorTierCounts.supporting : inspectorTierCounts.bonus}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-2 text-[11px] text-[#64748B]">Tiers by weight: Core ≥12% · Supporting 5–11% · Bonus &lt;5%</p>
          </Surface>

          <ErrorBanner error={inspectorError} onRetry={() => loadInspector(inspectorKey)} />

          <Surface className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
              <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#0F172A]">
                Skills — {s66(inspectorBucket?.roleName) || s66(inspectorBucket?.label) || inspectorKey || '—'}
                {inspectorBucket && <SpecializationTag bucket={inspectorBucket} />}
                {inspectorBucket && <GateChip bucket={inspectorBucket} />}
                {inspectorBucket && (
                  <span className="text-xs font-medium text-[#64748B]">
                    <RelevantJdCount bucket={inspectorBucket} />
                  </span>
                )}
              </h2>
              <Badge tone="neutral">
                <span className="font-mono-num">{filteredSkills.length}</span> / {inspectorSkills.length} skills
              </Badge>
            </div>

            <form onSubmit={handleAddSkill} className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
              <input
                type="text"
                required
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                placeholder="Add skill (e.g. Kubernetes)"
                className="h-8 min-w-[180px] flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs focus:border-[#15803D] focus:outline-none"
              />
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                Weight
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={newWeight}
                  onChange={(e) => setNewWeight(e.target.value)}
                  className="font-mono-num h-8 w-16 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs focus:border-[#15803D] focus:outline-none"
                />
                %
              </label>
              <Button type="submit" size="sm" disabled={addingSkill}>
                <Plus className="h-3 w-3" />
                {addingSkill ? 'Adding…' : 'Add'}
              </Button>
            </form>

            {inspectorLoading ? (
              <div className="space-y-2.5 p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : filteredSkills.length === 0 ? (
              <EmptyState icon={Layers} title="No skills match" description="Adjust the search or tier filter, or add a skill above." />
            ) : (
              <div className="max-w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Skill</th>
                      <th className="px-4 py-2.5">Tier</th>
                      <th className="px-4 py-2.5 text-right">Weight</th>
                      <th className="px-4 py-2.5 text-right">JDs</th>
                      <th className="px-4 py-2.5 text-right">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredSkills.map((s) => {
                      const idx = inspectorSkills.findIndex((x) => x.name === s.name);
                      return (
                        <tr key={s.name} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-medium text-[#0F172A]">{s.name}</td>
                          <td className="px-4 py-2.5">
                            <Badge tone={s.category === 'Core' ? 'emerald' : s.category === 'Supporting' ? 'amber' : 'neutral'}>
                              {s.category}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <span className="inline-flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={s.weight}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setInspectorSkills((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, weight: val, category: tierFor(val) } : item
                                    )
                                  );
                                }}
                                className="font-mono-num h-7 w-16 rounded border border-[#E2E8F0] px-1.5 text-right text-xs focus:border-[#15803D] focus:outline-none"
                              />
                              <span className="font-mono-num text-slate-500">%</span>
                            </span>
                          </td>
                          <td className="font-mono-num px-4 py-2.5 text-right text-slate-600">
                            {s.jdCount}{s.totalJds > 0 ? ` / ${s.totalJds}` : ''}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button type="button" onClick={() => handleDeleteSkill(s.name)} className="cursor-pointer rounded p-1 text-rose-500 hover:bg-rose-50" title="Delete skill">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex justify-end border-t border-[#E2E8F0] px-5 py-3">
              <Button type="button" size="sm" onClick={handleSaveWeights} disabled={savingWeights || inspectorSkills.length === 0}>
                <Save className="h-3.5 w-3.5" />
                {savingWeights ? 'Saving…' : 'Save Weights'}
              </Button>
            </div>
          </Surface>

          <Surface className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <FileText className="h-4 w-4 text-[#15803D]" />
                Scraped JDs
              </h2>
              <Badge tone="neutral">
                <span className="font-mono-num">{inspectorJds.length}</span> JDs
              </Badge>
            </div>
            {inspectorLoading ? (
              <div className="p-5"><Skeleton className="h-24 w-full" /></div>
            ) : inspectorJds.length === 0 ? (
              <EmptyState icon={FileText} title="No scraped JDs in this bucket" description="Run a scrape from the Scraper & Scheduler tab." />
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {inspectorJds.map((jd, i) => {
                  const jdId = jd._id || jd.id || i;
                  return (
                    <div key={jdId} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/70">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#0F172A]">{s66(jd.title) || s66(jd.jobTitle) || 'Untitled JD'}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {s66(jd.company) || s66(jd.companyName) || '—'} · <span className="font-mono-num">{formatDate(jd.postedAt || jd.createdAt)}</span>
                        </div>
                      </div>
                      <Button type="button" size="sm" variant="secondary" onClick={() => handleDeleteJd(jdId)} title="Delete JD">
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </Surface>
        </div>
      )}

      {tab === 'scraper' && (
        <div className="space-y-5">
          <Surface className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">Scheduler Status</h2>
                <p className="mt-0.5 text-xs text-[#64748B]">Idle queue defers while live assessments run.</p>
              </div>
              {schedulerBadge}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                <div className="font-mono-num text-lg font-semibold text-[#0F172A]">{formatNumber(schedulerInfo.staleCount)}</div>
                <div className="text-[11px] text-[#64748B]">Stale buckets</div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                <div className="font-mono-num text-lg font-semibold text-[#0F172A]">{formatNumber(schedulerInfo.pendingCount)}</div>
                <div className="text-[11px] text-[#64748B]">Queued</div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                <div className="font-mono-num text-lg font-semibold text-[#0F172A]">{formatNumber(statsMeta?.refreshing ?? 0)}</div>
                <div className="text-[11px] text-[#64748B]">Refreshing</div>
              </div>
            </div>
          </Surface>

          <Surface className="overflow-hidden">
            <div className="border-b border-[#E2E8F0] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#0F172A]">Manual Scrape Trigger</h2>
              <p className="mt-0.5 text-xs text-[#64748B]">One bucket at a time via the existing scrape endpoint.</p>
            </div>
            {loading ? (
              <div className="space-y-2.5 p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : buckets.length === 0 ? (
              <EmptyState icon={Database} title="No role buckets configured" description="Create a bucket from the Overview tab first." />
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {buckets.map((role) => {
                  const key = bucketKeyOf(role);
                  const jdCount = chartNumber(role.jobCount ?? role.jdCount ?? 0);
                  return (
                    <div key={key} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50/70">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F172A]">
                          <span>
                            {s66(role.roleName) || s66(role.label) || key}
                            {yoeOf(role) ? <span className="font-normal text-[#64748B]"> :: {yoeOf(role)}y</span> : ''}
                          </span>
                          <SpecializationTag bucket={role} />
                          <GateChip bucket={role} />
                        </div>
                        <div className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                          <RelevantJdCount bucket={role} /> · {formatNumber(jdCount)} total JDs · Last scraped: {formatRelativeTime(role.lastScrapedAt || role.updatedAt)}
                        </div>
                      </div>
                      <Button size="sm" variant="primary" disabled={scrapingBucket === key} onClick={() => handleScrape(key)}>
                        <Play className="h-3.5 w-3.5" />
                        {scrapingBucket === key ? 'Scraping…' : 'Scrape'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </Surface>

          <KeyPoolMatrix pools={rrPools} loading={loading} onRefresh={loadEngine} />

          <Surface className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#15803D]" />
                <h2 className="text-sm font-semibold text-[#0F172A]">Gateway &amp; Scrape Target Config</h2>
              </div>
              <span className="font-mono-num text-[11px] text-slate-400">{s66(config.primaryModel) || 'JSON Editor'}</span>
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
        </div>
      )}

      {/* New Role Bucket Modal */}
      {showNewBucket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={() => setShowNewBucket(false)}>
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">Create New Role Bucket</h3>
              <button type="button" onClick={() => setShowNewBucket(false)} className="cursor-pointer rounded p-1 text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateBucket} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Target Role Name</label>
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
                <label className="mb-1 block text-xs font-medium text-slate-700">Experience Tier</label>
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
                <Button type="button" size="sm" variant="secondary" onClick={() => setShowNewBucket(false)}>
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
    </div>
  );
}
