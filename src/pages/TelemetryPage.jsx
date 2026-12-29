import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Wallet,
  Zap,
  ShieldAlert,
  RefreshCw,
  Trash2,
  Radio,
  Cpu,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  formatInr,
  formatNumber,
  formatRelativeTime,
  formatUsd,
} from '../lib/format';
import { useFxRate } from '../lib/fxRate';
import { chartNumber } from '../lib/chartNumbers'; // Round58 array/true balance/cost/latency fake nahi
const s66 = (v) => (typeof v === 'string' ? v : ''); // Round66: array stage/model/status/label asal telemetry fake nahi
const n74 = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null); // Round74: array latencyMs React-render se asal latency fake nahi
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  EmptyState,
  ErrorBanner,
} from '../components/ui/Primitives';
import InfoTooltip from '../components/ui/InfoTooltip';
import ErrorBoundary from '../components/ui/ErrorBoundary';
import CountUp from '../components/motion/CountUp';
import SpotlightCard from '../components/motion/SpotlightCard';
import KeyPoolMatrix from '../components/telemetry/KeyPoolMatrix';
import ModelSwitcherCard, {
  PIPELINE_TASKS,
  CORE_PIPELINE_TASKS,
  computePipelineUnitCost,
  normalizeModelId,
  toModelIdString,
} from '../components/telemetry/ModelSwitcherCard';
import {
  useCostMode,
  CostModeToggle,
  COST_MODES,
  APIFY_COST_PER_LEAD,
} from '../lib/costMode';

const TABS = [
  { id: 'logs', label: 'Live AI Logs' },
  { id: 'keys', label: 'API Key Pool' },
  { id: 'routing', label: 'Model Routing' },
];

export default function TelemetryPage() {
  const fxRate = useFxRate();
  const [activeTab, setActiveTab] = useState('logs');
  const [estMonthlyLeads, setEstMonthlyLeads] = useState(250);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [purging, setPurging] = useState(false);
  const [pinging, setPinging] = useState(false);

  const [balance, setBalance] = useState(null);
  const [quotas, setQuotas] = useState(null);
  const [fallbacks, setFallbacks] = useState(null);
  const [orModels, setOrModels] = useState([]);
  const [engineConfig, setEngineConfig] = useState(null);
  const [stats, setStats] = useState(null);
  const [rrPools, setRrPools] = useState(null);

  // Live Task -> Model switcher state
  const [savedTaskModels, setSavedTaskModels] = useState({});
  const [draftTaskModels, setDraftTaskModels] = useState({});
  const [savingModels, setSavingModels] = useState(false);
  const [modelsSavedNotice, setModelsSavedNotice] = useState('');

  const loadTelemetry = useCallback(async () => {
    setError('');
    try {
      const [balRes, qRes, fbRes, modRes, cfgRes, stRes, keysRes] =
        await Promise.allSettled([
          api.getOpenRouterBalance(),
          api.getLlmCallsAndQuotas(),
          api.getFallbacksAndErrors(),
          api.getOpenRouterModels(),
          api.getEngineConfig(),
          api.getStats(),
          api.getEngineKeys(),
        ]);

      if (balRes.status === 'fulfilled') setBalance(balRes.value);
      if (qRes.status === 'fulfilled') setQuotas(qRes.value);
      if (fbRes.status === 'fulfilled') setFallbacks(fbRes.value);
      if (modRes.status === 'fulfilled') {
        const val = modRes.value;
        const list = Array.isArray(val)
          ? val
          : Array.isArray(val?.models)
            ? val.models
            : Array.isArray(val?.data)
              ? val.data
              : [];
        setOrModels(list);
      }
      if (cfgRes.status === 'fulfilled') {
        const cfg = cfgRes.value && typeof cfgRes.value === 'object' ? cfgRes.value : {};
        setEngineConfig(cfg);
        const tm =
          cfg.taskModels && typeof cfg.taskModels === 'object' && !Array.isArray(cfg.taskModels)
            ? cfg.taskModels
            : {};
        setSavedTaskModels(tm);
        setDraftTaskModels((prev) =>
          prev && typeof prev === 'object' && Object.keys(prev).length > 0
            ? prev
            : tm
        );
      }
      if (stRes.status === 'fulfilled') {
        setStats(stRes.value?.stats || stRes.value);
      }
      if (keysRes.status === 'fulfilled') {
        setRrPools(keysRes.value?.pools || keysRes.value);
      }

      if (
        balRes.status === 'rejected' &&
        qRes.status === 'rejected' &&
        fbRes.status === 'rejected'
      ) {
        setError(
          balRes.reason?.message || 'Failed to reach telemetry endpoints.'
        );
      }
    } catch (err) {
      setError(err.message || 'Failed to load telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTelemetry();
    const onRefresh = () => loadTelemetry();
    window.addEventListener('cgps:refresh', onRefresh);
    return () => window.removeEventListener('cgps:refresh', onRefresh);
  }, [loadTelemetry]);

  async function handleSaveModels() {
    setSavingModels(true);
    setError('');
    setModelsSavedNotice('');
    try {
      await api.updateEngineConfig({ taskModels: draftTaskModels });
      setSavedTaskModels({ ...draftTaskModels });
      setModelsSavedNotice('Pipeline models updated');
      setTimeout(() => setModelsSavedNotice(''), 2500);
    } catch (err) {
      setError(err.message || 'Failed to save task models.');
    } finally {
      setSavingModels(false);
    }
  }

  async function handlePurgeCooldowns() {
    setPurging(true);
    setActionMsg('');
    setError('');
    try {
      const res = await api.purgeCooldowns();
      setActionMsg(res?.message || 'Provider cooldowns purged.');
      await loadTelemetry();
    } catch (err) {
      setError(err.message || 'Failed to purge cooldowns.');
    } finally {
      setPurging(false);
    }
  }

  async function handlePingJev() {
    setPinging(true);
    setActionMsg('');
    setError('');
    try {
      const res = await api.pingJev();
      setActionMsg(
        res?.message || `Jev gateway responded (${res?.latencyMs ?? 'OK'} ms).`
      );
      await loadTelemetry();
    } catch (err) {
      setError(err.message || 'Jev ping failed.');
    } finally {
      setPinging(false);
    }
  }

  // OpenRouter live balance
  const remainingUsd =
    balance?.limitRemaining != null || balance?.remainingUsd != null
      ? chartNumber(balance?.limitRemaining ?? balance?.remainingUsd)
      : balance?.limit != null && balance?.usage != null
        ? chartNumber(balance.limit) - chartNumber(balance.usage)
        : 0;

  const summary = quotas?.summary && typeof quotas.summary === 'object' ? quotas.summary : {};
  const recentCalls = Array.isArray(quotas?.detailedCalls) ? quotas.detailedCalls : [];
  const totalCalls = summary.totalCallsLogged ?? recentCalls.length ?? 0;

  const costMode = useCostMode();
  const isOrOnly = costMode === COST_MODES.OPENROUTER;

  // Dynamic OpenRouter cost per candidate across active core pipeline tasks
  const modelsById = useMemo(() => {
    const map = new Map();
    (Array.isArray(orModels) ? orModels : []).forEach((m) => {
      if (m && typeof m === 'object') {
        const id = toModelIdString(m.id ?? m.model);
        if (id) map.set(id, m);
      }
    });
    return map;
  }, [orModels]);

  const realOrAvgUsd = chartNumber(stats?.avgOpenrouterCostPerLeadUsd ?? 0);
  const realTotalAvgUsd = chartNumber(
    stats?.avgTotalCostPerLeadUsd ?? stats?.avgCostPerLeadUsd ?? 0
  );

  // Live model estimation based on core pipeline tasks
  const modelEstOrUsd = useMemo(() => {
    return computePipelineUnitCost({
      taskModels: draftTaskModels,
      modelsById,
      coreOnly: true,
      isOrOnly: true,
    });
  }, [draftTaskModels, modelsById]);

  // When draft task models match saved task models (no unapplied edits),
  // prefer real DB average if available. If user edited models in the switcher,
  // use the live model estimation to reflect the projected cost of those models.
  const hasDraftModelChanges = useMemo(() => {
    return CORE_PIPELINE_TASKS.some(
      (t) =>
        draftTaskModels[t.key] &&
        savedTaskModels[t.key] &&
        normalizeModelId(draftTaskModels[t.key]) !==
          normalizeModelId(savedTaskModels[t.key])
    );
  }, [draftTaskModels, savedTaskModels]);

  const effectiveUnitCost = useMemo(() => {
    if (isOrOnly) {
      if (!hasDraftModelChanges && realOrAvgUsd > 0) return realOrAvgUsd;
      return modelEstOrUsd;
    }
    if (!hasDraftModelChanges && realTotalAvgUsd > 0) return realTotalAvgUsd;
    return modelEstOrUsd + APIFY_COST_PER_LEAD;
  }, [isOrOnly, hasDraftModelChanges, realOrAvgUsd, realTotalAvgUsd, modelEstOrUsd]);

  const estCostPerCandidateUsd = effectiveUnitCost;

  const runwayCandidates =
    remainingUsd > 0 && estCostPerCandidateUsd > 0
      ? Math.floor(remainingUsd / estCostPerCandidateUsd)
      : null;

  const estMonthlyUsd = estMonthlyLeads * estCostPerCandidateUsd;

  // Real configured routing from /api/admin/engine/config
  const safeSavedTaskModels =
    savedTaskModels && typeof savedTaskModels === 'object' && !Array.isArray(savedTaskModels)
      ? savedTaskModels
      : {};
  const safeDraftTaskModels =
    draftTaskModels && typeof draftTaskModels === 'object' && !Array.isArray(draftTaskModels)
      ? draftTaskModels
      : {};
  const routing =
    engineConfig?.routing && typeof engineConfig.routing === 'object'
      ? engineConfig.routing
      : {};
  const globalPrimary = toModelIdString(routing.primaryModel, 'Not configured');
  const globalFallback = toModelIdString(routing.fallbackModel, 'openai/gpt-oss-120b');
  const configuredRoutes = [
    {
      id: 'primary_fallback',
      from: globalPrimary,
      to: globalFallback,
      label: 'Global Primary → Fallback',
      status: routing.primaryModel ? 'ACTIVE' : 'UNSET',
    },
    ...PIPELINE_TASKS.map((t) => ({
      id: t.key,
      from:
        toModelIdString(safeDraftTaskModels[t.key]) ||
        toModelIdString(safeSavedTaskModels[t.key]) ||
        'Default',
      to: globalFallback,
      label: t.label,
      status: 'ACTIVE',
    })),
  ];

  // Aggregate avg latency by model from detailedCalls
  const latencyMap = new Map();
  recentCalls.forEach((c) => {
    if (!c || typeof c !== 'object') return;
    const modelKey = toModelIdString(c.model, 'Unknown');
    const entry = latencyMap.get(modelKey) || { total: 0, count: 0 };
    entry.total += chartNumber(c.latencyMs || 0);
    entry.count += 1;
    latencyMap.set(modelKey, entry);
  });
  const latencyChart = Array.from(latencyMap.entries()).map(([model, v]) => ({
    model,
    latencyMs: Math.round(v.total / (v.count || 1)),
  }));

  return (
    <div className="min-w-0 space-y-5">
      <SectionHeader
        title="Cost & LLM Telemetry"
        subtitle={`OpenRouter balance (₹${fxRate}/USD), model routing, latency & call logs`}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={handlePurgeCooldowns}
              disabled={purging}
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
              {purging ? 'Purging…' : 'Purge Cooldowns'}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handlePingJev}
              disabled={pinging}
            >
              <Radio className="h-3.5 w-3.5" />
              {pinging ? 'Pinging…' : 'Ping Jev'}
            </Button>
          </>
        }
      />

      <ErrorBanner error={error} onRetry={loadTelemetry} />

      {actionMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          {actionMsg}
        </div>
      )}

      {/* Top Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SpotlightCard className="min-w-0 p-5">
          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                  <span>
                    {isOrOnly
                      ? 'OpenRouter Balance & Runway'
                      : 'Complete Balance & Runway (inc. Apify)'}
                  </span>
                  <InfoTooltip
                    label="Runway"
                    text="Live credits divided by live estimated cost per candidate."
                  />
                </span>
                <Wallet className="h-4 w-4 text-[#15803D]" />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono-num text-2xl font-semibold text-[#0F172A]">
                  <CountUp value={remainingUsd} prefix="$" decimals={2} />
                </div>
                <CostModeToggle />
              </div>
              <div className="font-mono-num mt-1 text-xs text-slate-500">
                {formatInr(remainingUsd, 0)} remaining ·{' '}
                {runwayCandidates !== null
                  ? `~${formatNumber(runwayCandidates)} candidates runway`
                  : '— runway'}
              </div>
              <div className="font-mono-num mt-1 text-[11px] text-emerald-700">
                {(!hasDraftModelChanges &&
                ((isOrOnly && realOrAvgUsd > 0) ||
                  (!isOrOnly && realTotalAvgUsd > 0)))
                  ? 'Logged DB Avg / Candidate'
                  : 'Est. Cost / Candidate'}{' '}
                ({isOrOnly ? 'OR Only' : 'Complete'}):{' '}
                {formatUsd(estCostPerCandidateUsd, 4)} (
                {formatInr(estCostPerCandidateUsd, 2)})
              </div>
              <div className="mt-3 border-t border-slate-100 pt-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span>Estimator ({formatNumber(estMonthlyLeads)}/mo)</span>
                  <span className="font-mono-num font-semibold text-[#0F172A]">
                    {formatUsd(estMonthlyUsd, 2)} /{' '}
                    {formatInr(estMonthlyUsd, 0)}
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={2000}
                  step={50}
                  value={estMonthlyLeads}
                  onChange={(e) => setEstMonthlyLeads(Number(e.target.value))}
                  className="mt-1.5 w-full cursor-pointer accent-[#15803D] focus:outline-none"
                />
              </div>
            </>
          )}
        </SpotlightCard>

        <SpotlightCard className="p-5">
          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                  <span>Total LLM Calls Logged</span>
                  <InfoTooltip
                    label="P50 / P95 Latency"
                    text="P50 is median response time; P95 is the slowest 5% tail."
                  />
                </span>
                <Zap className="h-4 w-4 text-[#10B981]" />
              </div>
              <div className="font-mono-num mt-2 text-2xl font-semibold text-[#0F172A]">
                <CountUp value={totalCalls} />
              </div>
              <div className="font-mono-num mt-1 text-xs text-slate-500">
                P50: {totalCalls > 0 ? summary.p50LatencySec || '—' : '—'} ·
                P95: {totalCalls > 0 ? summary.p95LatencySec || '—' : '—'}
              </div>
            </>
          )}
        </SpotlightCard>

        <SpotlightCard className="p-5">
          {loading ? (
            <Skeleton className="h-20 w-full" />
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
                  <span>Failed / Retried Runs (30d)</span>
                  <InfoTooltip
                    label="Fallback Routing"
                    text="Automatic failover to backup models on rate limits."
                  />
                </span>
                <ShieldAlert className="h-4 w-4 text-[#F43F5E]" />
              </div>
              <div className="font-mono-num mt-2 text-2xl font-semibold text-[#0F172A]">
                <CountUp value={fallbacks?.totalFailedRuns ?? 0} />
              </div>
              <div className="font-mono-num mt-1 text-xs text-slate-500">
                Out of {formatNumber(fallbacks?.totalRunsCount ?? 0)} total runs
              </div>
            </>
          )}
        </SpotlightCard>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-[#E2E8F0]">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`shrink-0 cursor-pointer whitespace-nowrap px-3.5 py-2 text-xs font-medium ${
              activeTab === tab.id
                ? 'border-b-2 border-[#15803D] text-[#15803D]'
                : 'text-slate-500 hover:text-[#0F172A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'logs' && (
        <ErrorBoundary resetKey="logs" title="Live AI Logs failed to render">
        <div className="min-w-0 space-y-5">
          {/* Avg latency by model */}
          <Surface className="min-w-0 p-5">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Average Model Latency
            </h2>
            <p className="mb-3 text-xs text-slate-500">
              Response latency (ms) by model across recent calls
            </p>
            {loading ? (
              <Skeleton className="h-52 w-full" />
            ) : latencyChart.length > 0 ? (
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={latencyChart}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#E2E8F0"
                    />
                    <XAxis
                      dataKey="model"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1A13',
                        borderColor: '#152E22',
                        borderRadius: '8px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="latencyMs"
                      name="Avg Latency (ms)"
                      fill="#15803D"
                      radius={[4, 4, 0, 0]}
                      barSize={28}
                      isAnimationActive={true}
                      animationDuration={650}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={RefreshCw}
                title="No latency metrics yet"
                description="Model latency bars will render once calls are recorded."
              />
            )}
          </Surface>

          {/* Recent LLM Calls Table */}
          <Surface className="overflow-hidden">
            <div className="border-b border-[#E2E8F0] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Recent LLM Call Log
              </h2>
            </div>
            {loading ? (
              <div className="space-y-2 p-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            ) : recentCalls.length === 0 ? (
              <EmptyState
                icon={Cpu}
                title="No recent LLM calls"
                description="Recent OpenRouter and gateway invocations will stream here."
              />
            ) : (
              <div className="max-w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Time</th>
                      <th className="px-4 py-2.5">Stage</th>
                      <th className="px-4 py-2.5">Model</th>
                      <th className="px-4 py-2.5">Latency</th>
                      <th className="px-4 py-2.5">Cost (USD / ₹)</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {recentCalls.slice(0, 50).map((c, idx) => {
                      const hasCostError =
                        c.costSource === 'openrouter_cost_error' ||
                        c.costUsd === null ||
                        c.costUsd === undefined;
                      const cost = chartNumber(c.costUsd ?? 0);
                      const ok =
                        c.status !== 'AGENT_FAILED' && c.status !== 'error';
                      return (
                        <tr key={c.id || idx} className="hover:bg-slate-50/70">
                          <td className="font-mono-num px-4 py-2.5 text-[11px] text-slate-500">
                            {formatRelativeTime(c.timestamp)}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-[#0F172A]">
                            {s66(c.stage) || s66(c.agent) || 'LLM Call'}
                          </td>
                          <td className="font-mono-num px-4 py-2.5 text-slate-700">
                            {s66(c.model) || '—'}
                          </td>
                          <td className="font-mono-num px-4 py-2.5 text-slate-600">
                            {n74(c.latencyMs) != null ? `${n74(c.latencyMs)}ms` : '—'}
                          </td>
                          <td className="font-mono-num px-4 py-2.5 text-slate-700">
                            {hasCostError ? (
                              <Badge tone="rose">
                                Cost Error: {s66(c.costError) || 'Unavailable'}
                              </Badge>
                            ) : (
                              `${formatUsd(cost, 4)} (${formatInr(cost, 2)})`
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge tone={ok ? 'emerald' : 'rose'}>
                              {s66(c.status) || 'SUCCESS'}
                            </Badge>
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
        </ErrorBoundary>
      )}

      {activeTab === 'keys' && (
        <ErrorBoundary resetKey="keys" title="API Key Pool failed to render">
          <KeyPoolMatrix
            pools={rrPools}
            loading={loading}
            onRefresh={loadTelemetry}
          />
        </ErrorBoundary>
      )}

      {activeTab === 'routing' && (
        <ErrorBoundary resetKey="routing" title="Model Routing failed to render">
        <div className="min-w-0 space-y-5">
          {/* Global primary → fallback cascade */}
          <Surface className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5">
            <span className="text-xs font-semibold text-[#0F172A]">
              Global cascade
            </span>
            <span className="font-mono-num rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 break-all">
              {globalPrimary}
            </span>
            <span className="text-xs text-slate-400">→</span>
            <span className="font-mono-num rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800 break-all">
              {globalFallback}
            </span>
            <Badge tone={routing.primaryModel ? 'emerald' : 'amber'}>
              {routing.primaryModel ? 'ACTIVE' : 'UNSET'}
            </Badge>
            <span className="text-[11px] text-slate-500">
              :free / Groq models bill $0 on OpenRouter.
            </span>
          </Surface>

          {/* Active AI Pipeline & Model Switcher */}
          <ModelSwitcherCard
            models={orModels}
            savedTaskModels={safeSavedTaskModels}
            draftTaskModels={safeDraftTaskModels}
            onChangeModel={(taskKey, modelId) =>
              setDraftTaskModels((prev) => ({
                ...(prev && typeof prev === 'object' ? prev : {}),
                [taskKey]: modelId,
              }))
            }
            onSave={handleSaveModels}
            saving={savingModels}
            savedNotice={modelsSavedNotice}
            loading={loading}
          />

          {/* Configured Routing */}
          <Surface className="min-w-0 p-5">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Configured Primary → Fallback Routing
            </h2>
            <p className="mb-3 text-xs text-slate-500">
              Live task-to-model assignments from /api/admin/engine/config
            </p>

            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <div className="space-y-2">
                {configuredRoutes.map((r) => (
                  <div
                    key={r.id}
                    className="min-w-0 rounded-lg border border-[#E2E8F0] px-3.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A]">
                        {s66(r.label)}
                      </span>
                      <Badge tone="emerald">{s66(r.status)}</Badge>
                    </div>
                    <div className="font-mono-num mt-1 truncate text-[11px] text-slate-500">
                      {s66(r.from)} → {s66(r.to)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Surface>
        </div>
        </ErrorBoundary>
      )}
    </div>
  );
}
