import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  Users,
  FileCheck2,
  TrendingDown,
  PhoneCall,
  Coins,
  Wallet,
  ArrowRight,
  CalendarClock,
  UserX,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  formatInr,
  formatNumber,
  formatPct,
  formatUsd,
} from '../lib/format';
import {
  SectionHeader,
  Surface,
  Badge,
  Skeleton,
  ErrorBanner,
} from '../components/ui/Primitives';
import InfoTooltip from '../components/ui/InfoTooltip';
import CountUp from '../components/motion/CountUp';
import SpotlightCard from '../components/motion/SpotlightCard';
import TrafficFunnelDiagram from '../components/charts/TrafficFunnelDiagram';
import CostTrendChart from '../components/charts/CostTrendChart';
import ModelBreakdownDonut from '../components/charts/ModelBreakdownDonut';
import AttributionChart from '../components/charts/AttributionChart';
import SkillGapHeatmap from '../components/charts/SkillGapHeatmap';
import GhostLeadsTable from '../components/live/GhostLeadsTable';
import {
  PIPELINE_TASKS,
  CORE_PIPELINE_TASKS,
  computeTaskCostUsd,
  computePipelineUnitCost,
} from '../components/telemetry/ModelSwitcherCard';
import {
  useCostMode,
  CostModeToggle,
  COST_MODES,
  APIFY_COST_PER_LEAD,
} from '../lib/costMode';
import { useFxRate } from '../lib/fxRate';
import { displayText, displayNumber, bottleneckText } from '../lib/v2Display';

function KpiItem({
  label,
  tooltip,
  value,
  subtext,
  icon: Icon,
  toneClass,
  loading,
  numericValue,
  prefix,
  suffix,
  decimals = 0,
  pulse = false,
}) {
  return (
    <SpotlightCard className="p-4">
      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-3 w-28" />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <span>{label}</span>
              {tooltip && <InfoTooltip text={tooltip} label={label} />}
            </span>
            <div className="relative flex items-center justify-center">
              {pulse && (
                <motion.span
                  animate={{ scale: [1, 2.3], opacity: [0.85, 0] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                  className="absolute -inset-1 rounded-full bg-[#10B981]"
                />
              )}
              <Icon className={`relative z-10 h-4 w-4 shrink-0 ${toneClass}`} />
            </div>
          </div>
          <div className="font-mono-num mt-1.5 text-xl font-semibold tracking-tight text-[#0F172A]">
            {numericValue !== undefined && numericValue !== null ? (
              <CountUp
                value={numericValue}
                prefix={prefix}
                suffix={suffix}
                decimals={decimals}
              />
            ) : (
              value
            )}
          </div>
          {subtext && (
            <div className="font-mono-num mt-1 text-[11px] text-slate-500">
              {subtext}
            </div>
          )}
        </>
      )}
    </SpotlightCard>
  );
}

export default function OverviewPage() {
  const navigate = useNavigate();
  const [range, setRange] = useState('14d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [overview, setOverview] = useState(null);
  const [stats, setStats] = useState(null);
  const [leadStats, setLeadStats] = useState(null);
  const [llmQuotas, setLlmQuotas] = useState(null);
  const [orBalance, setOrBalance] = useState(null);
  const [leadsList, setLeadsList] = useState([]);
  const [attribution, setAttribution] = useState([]);
  const [skillGaps, setSkillGaps] = useState([]);
  const [skillRole, setSkillRole] = useState('');
  const [orModels, setOrModels] = useState([]);
  const [taskModels, setTaskModels] = useState({});
  const [posthog, setPosthog] = useState(null);

  // Monthly budget estimator slider (50 to 2,000 leads/month)
  const [estMonthlyLeads, setEstMonthlyLeads] = useState(250);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [
        ovRes,
        stRes,
        lsRes,
        llmRes,
        orRes,
        leadsRes,
        attrRes,
        gapsRes,
        modRes,
        cfgRes,
        phRes,
      ] = await Promise.allSettled([
        api.getAnalyticsOverview(),
        api.getStats(),
        api.getLeadsStats(),
        api.getLlmCallsAndQuotas(),
        api.getOpenRouterBalance(),
        api.getLeads({ limit: 100 }),
        api.getAnalyticsAttribution(),
        api.getAnalyticsSkillGaps(skillRole ? { role: skillRole } : undefined),
        api.getOpenRouterModels(),
        api.getEngineConfig(),
        api.getPosthogAnalytics(),
      ]);

      if (ovRes.status === 'fulfilled') setOverview(ovRes.value);
      if (stRes.status === 'fulfilled')
        setStats(stRes.value?.stats || stRes.value);
      if (lsRes.status === 'fulfilled') setLeadStats(lsRes.value);
      if (llmRes.status === 'fulfilled') setLlmQuotas(llmRes.value);
      if (orRes.status === 'fulfilled') setOrBalance(orRes.value);
      if (leadsRes.status === 'fulfilled') {
        setLeadsList(leadsRes.value?.leads || leadsRes.value?.data || []);
      }
      if (modRes.status === 'fulfilled') {
        const list = modRes.value?.models || modRes.value?.data || [];
        setOrModels(Array.isArray(list) ? list : []);
      }
      if (cfgRes.status === 'fulfilled') {
        setTaskModels(cfgRes.value?.taskModels || {});
      }
      if (phRes.status === 'fulfilled') {
        setPosthog(phRes.value?.data || phRes.value);
      }
      if (attrRes.status === 'fulfilled') {
        const a =
          attrRes.value?.sources ||
          attrRes.value?.attribution ||
          attrRes.value?.data ||
          (Array.isArray(attrRes.value) ? attrRes.value : []);
        setAttribution(a);
      }
      if (gapsRes.status === 'fulfilled') {
        const g =
          gapsRes.value?.skills ||
          gapsRes.value?.gaps ||
          gapsRes.value?.data ||
          (Array.isArray(gapsRes.value) ? gapsRes.value : []);
        setSkillGaps(g);
      }

      const allRejected = [ovRes, stRes, lsRes, llmRes, orRes].every(
        (r) => r.status === 'rejected'
      );
      if (allRejected) {
        const firstErr = [ovRes, stRes, lsRes].find(
          (r) => r.status === 'rejected'
        )?.reason;
        setError(
          firstErr?.message ||
            'Unable to reach Career GPS backend analytics endpoints.'
        );
      }
    } catch (err) {
      setError(err.message || 'Failed to load overview telemetry.');
    } finally {
      setLoading(false);
    }
  }, [skillRole]);

  useEffect(() => {
    loadData();
    const id = setInterval(() => { if (!document.hidden) loadData(); }, 60000);
    const onRefresh = () => loadData();
    window.addEventListener('cgps:refresh', onRefresh);
    return () => {
      clearInterval(id);
      window.removeEventListener('cgps:refresh', onRefresh);
    };
  }, [loadData]);

  // Exact backend field mappings
  const activeNow = overview?.liveActiveCount ?? 0;

  const dailyHistory = Array.isArray(overview?.dailyHistory)
    ? overview.dailyHistory
    : [];
  const daysLimit = parseInt(range, 10) || 14;
  const slicedHistory = dailyHistory.slice(-daysLimit);

  const spendByDate = new Map();
  (orBalance?.dailySpend?.last7Days || []).forEach((d) => {
    spendByDate.set(d.date, d.spendUsd);
  });

  const chartSeries = slicedHistory.map((d) => ({
    date: d.date,
    visits: Number(d.totalVisitors ?? d.visits ?? 0),
    completed: Number(d.completedReports ?? d.completed ?? 0),
    costUsd: Number(
      d.costUsd ??
        d.llmCostUsd ??
        d.spendUsd ??
        d.dailyCostUsd ??
        d.openrouterCostUsd ??
        spendByDate.get(d.date) ??
        0
    ),
  }));

  const posthogConfigured = Boolean(posthog?.configured);
  const posthogReplayUrl = posthog?.projectUrl
    ? `${String(posthog.projectUrl).replace(/\/+$/, '')}/replay`
    : null;

  const todayRow = dailyHistory[dailyHistory.length - 1] || {};
  const visitsToday =
    (posthogConfigured ? posthog?.visitsToday : null) ??
    todayRow.totalVisitors ??
    stats?.newToday ??
    0;
  const completedCount =
    stats?.withReport ?? stats?.totalReports ?? todayRow.completedReports ?? 0;
  const callsBooked = leadStats?.stages?.scheduled ?? 0;
  const totalLeads = leadStats?.totalLeads ?? stats?.totalUsers ?? 0;
  const dropOffRate =
    visitsToday > 0
      ? Math.max(
          0,
          ((visitsToday - (todayRow.completedReports ?? 0)) / visitsToday) *
            100
        )
      : totalLeads > 0
        ? Math.max(0, ((totalLeads - completedCount) / totalLeads) * 100)
        : 0;

  const costMode = useCostMode();
  // Subscribe to the live FX rate so ₹ figures re-render when the rate
  // changes in Settings (formatInr reads a snapshot otherwise).
  useFxRate();
  const isOrOnly = costMode === COST_MODES.OPENROUTER;

  const orDailyUsd = Number(
    orBalance?.dailySpend?.todayUsd ?? orBalance?.usageDaily ?? 0
  );
  const dbTodayUsd = Number(stats?.todayLlmSpendUsd ?? 0);
  const quotaTotalUsd = Number(llmQuotas?.summary?.totalSpendUsd ?? 0);
  // Backend field is todayOpenrouterSpendUsd (the old todayOrSpendUsd
  // read never matched, so OpenRouter-only "today" silently showed the
  // all-provider total and the toggle changed nothing here).
  const dbTodayOrUsd = Number(stats?.todayOpenrouterSpendUsd ?? 0);
  const todayApifyUnknownCalls = Number(stats?.todayApifyUnknownCostCalls ?? 0);
  const todaySpendEstimated =
    !isOrOnly && (todayApifyUnknownCalls > 0 || dbTodayUsd <= 0);
  const todaySpendUsd = isOrOnly
    ? (orDailyUsd > 0 ? orDailyUsd : dbTodayOrUsd)
    : (dbTodayUsd > 0
        ? dbTodayUsd + todayApifyUnknownCalls * APIFY_COST_PER_LEAD
        : (orDailyUsd + ((todayRow.completedReports ?? completedCount) * APIFY_COST_PER_LEAD)));

  const remainingUsd =
    orBalance?.limitRemaining ??
    orBalance?.remainingUsd ??
    (orBalance?.limit != null && orBalance?.usage != null
      ? Number(orBalance.limit) - Number(orBalance.usage)
      : 0);

  const modelsById = useMemo(
    () => new Map(orModels.map((m) => [m.id, m])),
    [orModels]
  );

  const realOrAvgUsd = Number(
    overview?.avgOpenrouterCostPerLeadUsd ??
      stats?.avgOpenrouterCostPerLeadUsd ??
      0
  );
  const realTotalAvgUsd = Number(
    overview?.avgTotalCostPerLeadUsd ??
      stats?.avgTotalCostPerLeadUsd ??
      stats?.avgCostPerLeadUsd ??
      0
  );
  // All-cost average where scrapes with no returned Apify charge carry
  // the flat estimate. Used (and labelled) only when such rows exist;
  // otherwise the all-cost average is actuals only.
  const apifyUnknownCostCalls = Number(stats?.apifyUnknownCostCalls ?? 0);
  const totalWithApifyEstimateUsd = Number(
    stats?.avgTotalWithApifyEstimateUsd ?? 0
  );
  const allCostAvgUsd =
    apifyUnknownCostCalls > 0 && totalWithApifyEstimateUsd > 0
      ? totalWithApifyEstimateUsd
      : realTotalAvgUsd;
  const allCostAvgEstimated =
    apifyUnknownCostCalls > 0 && totalWithApifyEstimateUsd > 0;

  const modelEstOrUsd = useMemo(() => {
    return computePipelineUnitCost({
      taskModels,
      modelsById,
      coreOnly: true,
      isOrOnly: true,
    });
  }, [taskModels, modelsById]);

  const modelEstCompleteUsd = modelEstOrUsd + APIFY_COST_PER_LEAD;

  const isRealAvg = isOrOnly ? realOrAvgUsd > 0 : allCostAvgUsd > 0;
  const effectiveUnitCost = isOrOnly
    ? (realOrAvgUsd > 0 ? realOrAvgUsd : modelEstOrUsd)
    : (allCostAvgUsd > 0 ? allCostAvgUsd : modelEstCompleteUsd);
  // True when the shown per-candidate figure contains an Apify estimate
  // (unknown actual charges, or the model-based fallback) — label it.
  const unitCostEstimated =
    !isOrOnly && (allCostAvgEstimated || !(allCostAvgUsd > 0));

  const avgCostPerLeadUsd = effectiveUnitCost;
  const estRunwayCandidates =
    remainingUsd > 0 && effectiveUnitCost > 0
      ? Math.floor(remainingUsd / effectiveUnitCost)
      : 0;
  const estMonthlyUsd = estMonthlyLeads * effectiveUnitCost;

  const stageCounts = {
    new: leadStats?.stages?.new ?? 0,
    callBooked:
      leadStats?.stages?.scheduled ?? leadStats?.stages?.call_booked ?? 0,
    unlocked: leadStats?.stages?.unlocked ?? 0,
    converted: leadStats?.stages?.converted ?? 0,
  };

  // Funnel mapping (prefer PostHog verified funnel when configured)
  const stepFunnel = overview?.stepFunnel || {};
  const mappedFunnel =
    posthogConfigured && posthog?.funnel
      ? posthog.funnel
      : Object.keys(stepFunnel).length
        ? {
            landing:
              stepFunnel.landing ??
              stepFunnel['0'] ??
              stepFunnel['1'] ??
              visitsToday,
            step1: stepFunnel.step1 ?? stepFunnel.resume ?? stepFunnel['2'] ?? 0,
            step2: stepFunnel.step2 ?? stepFunnel.linkedin ?? stepFunnel['4'] ?? 0,
            step3: stepFunnel.step3 ?? stepFunnel.context ?? stepFunnel['6'] ?? 0,
            report: stepFunnel.report ?? stepFunnel['14'] ?? completedCount,
            callBooked: callsBooked,
            // Final funnel stage is "Full Unlocked" — it must count unlocked
            // leads (stages.unlocked), not converted ones. The Pipeline strip
            // below already uses stages.unlocked; the funnel must match it.
            unlocked: leadStats?.stages?.unlocked ?? 0,
          }
        : null;

  const rawModelSource =
    llmQuotas?.byModel ||
    llmQuotas?.costByModel ||
    llmQuotas?.byProvider ||
    [];

  const formatModelProviderName = (m, fallbackName) => {
    const model = m?.model || m?.name || fallbackName || m?._id || 'Unknown';
    const provider = m?.provider || m?.vendor || '';
    if (provider && !String(model).toLowerCase().includes(`(${String(provider).toLowerCase()})`)) {
      return `${model} (${provider})`;
    }
    return String(model);
  };

  const modelSpend = Array.isArray(rawModelSource)
    ? rawModelSource.map((m) => ({
        name: formatModelProviderName(m),
        value: Number(m.usd ?? m.costUsd ?? m.spendUsd ?? m.totalCost ?? 0),
        category: m.category || m.purpose || '',
      }))
    : Object.entries(rawModelSource || {}).map(([name, val]) => ({
        name:
          typeof val === 'object' && val !== null
            ? formatModelProviderName(val, name)
            : name,
        value: Number(
          typeof val === 'object'
            ? val?.usd ?? val?.costUsd ?? val?.spendUsd ?? 0
            : val ?? 0
        ),
        category: typeof val === 'object' ? val?.category || val?.purpose || '' : '',
      }));

  const isMarketScrapeEntry = (item) => {
    const txt = `${item?.name || ''} ${item?.category || ''}`.toLowerCase();
    return (
      txt.includes('market_jd') ||
      txt.includes('market scrape') ||
      txt.includes('market_analysis') ||
      txt.includes('jd_dynamic') ||
      txt.includes('apify')
    );
  };

  const rawByPurpose = Array.isArray(llmQuotas?.byPurpose) ? llmQuotas.byPurpose : [];
  const marketScrapeCostUsd = Number(
    llmQuotas?.summary?.marketScrapeCostUsd ??
      overview?.marketScrapeCostUsd ??
      stats?.marketScrapeCostUsd ??
      (rawByPurpose
        .filter((p) =>
          String(p.purpose || p.name || '').toLowerCase().includes('market')
        )
        .reduce((s, p) => s + Number(p.usd ?? p.costUsd ?? 0), 0) ||
        modelSpend
          .filter(isMarketScrapeEntry)
          .reduce((s, m) => s + Number(m.value || 0), 0))
  );

  const candidateCostTotalUsd = Math.max(
    0,
    Number(
      llmQuotas?.summary?.candidateReportCostUsd ??
        overview?.candidateReportCostUsd ??
        (quotaTotalUsd > 0 ? quotaTotalUsd - marketScrapeCostUsd : 0)
    )
  );

  const candidateModelSpend = modelSpend.filter((m) => !isMarketScrapeEntry(m));
  const marketModelSpend = modelSpend.filter((m) => isMarketScrapeEntry(m));

  const rawPhaseCounts =
    overview?.phaseCounts ||
    leadStats?.phases ||
    leadStats?.bottleneckPhases ||
    overview?.bottleneckPhases ||
    null;

  const phaseEntries = (src) => {
    if (Array.isArray(src)) {
      return src.map((e) => ({
        name: bottleneckText(e?.phase, e?.bottleneck, e?.name, e?.label, e) || 'Not recorded',
        value: displayNumber(e?.count ?? e?.value ?? e?.total) ?? 0,
      })).filter((e) => e.value > 0);
    }
    if (src && typeof src === 'object') {
      return Object.entries(src).map(([name, val]) => ({
        name: bottleneckText(name) || displayText(name) || 'Not recorded',
        value: displayNumber(val) ?? 0,
      })).filter((e) => e.value > 0);
    }
    return [];
  };
  const phaseSplit = phaseEntries(rawPhaseCounts);
  const hasPhaseData = phaseSplit.length > 0;
  const bottleneckSplit = hasPhaseData ? phaseSplit : phaseEntries(leadStats?.stages);

  const bottleneckTitle = hasPhaseData
    ? 'Candidate Bottleneck Phase'
    : 'CRM Pipeline Status';
  const bottleneckSubtitle = hasPhaseData
    ? 'Phase 1–4 drop-off & friction distribution'
    : 'Lead distribution across CRM stages';

  const ghostLeads = (overview?.abandonedLeads || []).map((s) => ({
    _id: s.sessionId,
    sessionId: s.sessionId,
    name: displayText(s.abandonedDraft?.name) || 'Anonymous Visitor',
    email: displayText(s.abandonedDraft?.email),
    phone: displayText(s.abandonedDraft?.phone),
    targetRole: displayText(s.abandonedDraft?.targetRole),
    lastStep: displayText(s.dropOffStepLabel || s.currentStep || s.currentPhase) || 'Unknown',
    currentPhase: bottleneckText(s.currentPhase, s.phase),
    maxStepReached: s.maxStepReached,
    device: s.device || 'desktop',
    lastActiveAt: s.lastHeartbeatAt,
  }));

  // Today's Action Queue computations
  const callsBookedUnlockPending = leadsList.filter((l) => {
    const booked = Boolean(l.callBooked || l.leadStage === 'scheduled');
    const unlocked = Boolean(l.reportUnlocked || l.isUnlocked || l.unlocked);
    return booked && !unlocked;
  }).length;

  const todayIso = new Date().toISOString().slice(0, 10);
  const followUpsDueToday = leadsList.filter((l) => {
    const isFollowUpStage = l.leadStage === 'follow_up';
    const dueToday =
      l.followUpDate && String(l.followUpDate).slice(0, 10) <= todayIso;
    return isFollowUpStage || dueToday;
  }).length;

  const ghostWithContact = ghostLeads.filter(
    (g) => Boolean(g.email || g.phone)
  ).length;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Overview"
        subtitle="Live traffic, funnel, and spend"
        actions={
          posthogConfigured && posthogReplayUrl ? (
            <a
              href={posthogReplayUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
              Open PostHog Replays
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : (
            <Badge tone="neutral">Connect PostHog</Badge>
          )
        }
      />

      <ErrorBanner error={error} onRetry={loadData} />

      {/* Today's Action Queue */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5">
        <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Today&apos;s Action Queue
        </span>

        <button
          type="button"
          onClick={() => navigate('/candidates?preset=calls_booked')}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
        >
          <PhoneCall className="h-3.5 w-3.5 text-[#15803D]" />
          <span className="font-mono-num font-semibold">
            {formatNumber(callsBookedUnlockPending)}
          </span>
          <span>Calls — unlock pending</span>
          <ArrowRight className="h-3 w-3 opacity-70" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/candidates?preset=follow_up')}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100"
        >
          <CalendarClock className="h-3.5 w-3.5 text-[#F59E0B]" />
          <span className="font-mono-num font-semibold">
            {formatNumber(followUpsDueToday)}
          </span>
          <span>Follow-ups due</span>
          <ArrowRight className="h-3 w-3 opacity-70" />
        </button>

        <button
          type="button"
          onClick={() =>
            document
              .getElementById('ghost-leads-section')
              ?.scrollIntoView({ behavior: 'smooth' })
          }
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100"
        >
          <UserX className="h-3.5 w-3.5 text-[#F43F5E]" />
          <span className="font-mono-num font-semibold">
            {formatNumber(ghostWithContact)}
          </span>
          <span>Ghost leads with contact</span>
          <ArrowRight className="h-3 w-3 opacity-70" />
        </button>
      </div>

      {/* Top Priority KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <KpiItem
          loading={loading}
          label="Ghost Leads"
          tooltip="Visitors who dropped off before completing their report."
          numericValue={ghostLeads.length}
          value={formatNumber(ghostLeads.length)}
          subtext={`${formatNumber(ghostWithContact)} with contact`}
          icon={UserX}
          toneClass="text-[#F43F5E]"
        />
        <KpiItem
          loading={loading}
          label="Calls Scheduled"
          numericValue={callsBooked}
          value={formatNumber(callsBooked)}
          subtext={`${formatNumber(callsBookedUnlockPending)} pending unlock`}
          icon={PhoneCall}
          toneClass="text-[#10B981]"
        />
        <KpiItem
          loading={loading}
          label="Follow-Ups Due"
          numericValue={followUpsDueToday}
          value={formatNumber(followUpsDueToday)}
          subtext="Due today in CRM"
          icon={CalendarClock}
          toneClass="text-[#F59E0B]"
        />
        <KpiItem
          loading={loading}
          label="Completed Reports"
          numericValue={completedCount}
          value={formatNumber(completedCount)}
          subtext={`Of ${formatNumber(totalLeads)} total leads`}
          icon={FileCheck2}
          toneClass="text-[#0EA5E9]"
        />
        <KpiItem
          loading={loading}
          label={
            isOrOnly
              ? 'Avg Cost / Candidate (OpenRouter only)'
              : 'Avg Cost / Candidate (All cost)'
          }
          tooltip="Per-candidate AI cost excluding one-time Market JD scrape cost. OpenRouter only is the default; All cost adds Apify scraping (actual charge where returned, marked estimate where not)."
          numericValue={effectiveUnitCost}
          prefix={unitCostEstimated ? '~$' : '$'}
          decimals={3}
          value={`${unitCostEstimated ? '~' : ''}${formatUsd(effectiveUnitCost, 3)}`}
          subtext={
            marketScrapeCostUsd > 0
              ? `${formatInr(effectiveUnitCost, 2)}/lead${unitCostEstimated ? ' (incl. Apify estimate)' : ''} · Scrape: ${formatUsd(marketScrapeCostUsd, 3)}`
              : `${formatInr(effectiveUnitCost, 2)}/lead${unitCostEstimated ? ' (incl. Apify estimate)' : ''} · Today: ${todaySpendEstimated ? '~' : ''}${formatUsd(todaySpendUsd, 3)}`
          }
          icon={Coins}
          toneClass="text-[#15803D]"
        />
      </div>

      {/* OpenRouter Credit Runway & Monthly Budget Estimator + Stage Breakdown */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Surface className="p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#15803D]" />
              <span className="text-xs font-semibold text-[#0F172A]">
                {isOrOnly
                  ? 'OpenRouter Credit Runway'
                  : 'All-Cost Credit Runway (incl. Apify)'}
              </span>
              <InfoTooltip
                label="Credit Runway"
                text={
                  isOrOnly
                    ? 'Candidates left on current OpenRouter balance, at OpenRouter-only cost / lead.'
                    : 'Candidates left on current balance, at all-in cost / lead (OpenRouter + Apify; Apify is an estimate where its actual charge was not returned).'
                }
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <CostModeToggle />
              <div className="font-mono-num text-xs text-slate-700">
                <span className="font-semibold text-[#0F172A]">
                  {formatUsd(remainingUsd, 2)} ({formatInr(remainingUsd, 0)})
                </span>{' '}
                ·{' '}
                <span className="font-semibold text-[#10B981]">
                  ~{formatNumber(estRunwayCandidates)} candidates remaining
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span>Monthly estimate:</span>
              <span className="font-mono-num font-semibold text-[#15803D]">
                {formatNumber(estMonthlyLeads)} leads/mo
              </span>
            </div>

            <input
              type="range"
              min={50}
              max={2000}
              step={50}
              value={estMonthlyLeads}
              onChange={(e) => setEstMonthlyLeads(Number(e.target.value))}
              className="w-44 cursor-pointer accent-[#15803D] focus:outline-none"
            />

            <div className="font-mono-num flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
              <span>
                Est: {formatUsd(estMonthlyUsd, 2)} / {formatInr(estMonthlyUsd, 0)}
              </span>
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                (@ {formatInr(effectiveUnitCost, 2)}/lead)
              </span>
            </div>
          </div>
        </Surface>

        {/* Compact Stage Breakdown Pill Strip */}
        <Surface className="flex flex-wrap items-center gap-2 p-4 lg:col-span-5">
          <span className="mr-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Pipeline</span>
            <InfoTooltip
              label="Pipeline Stages"
              text="Leads in each stage, from New to Converted."
            />
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700">
            <span>New</span>
            <span className="font-mono-num font-semibold text-[#0F172A]">
              {formatNumber(stageCounts.new)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800">
            <span>Call Booked</span>
            <span className="font-mono-num font-semibold">
              {formatNumber(stageCounts.callBooked)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs text-sky-700">
            <span>Unlocked</span>
            <span className="font-mono-num font-semibold">
              {formatNumber(stageCounts.unlocked)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700">
            <span>Converted</span>
            <span className="font-mono-num font-semibold">
              {formatNumber(stageCounts.converted)}
            </span>
          </span>
        </Surface>
      </div>

      {/* Funnel + Daily Trend */}
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-5">
          <TrafficFunnelDiagram
            loading={loading}
            funnelData={mappedFunnel}
            liveByStep={stepFunnel}
            badge={
              posthogConfigured ? (
                <Badge tone="emerald">PostHog Verified</Badge>
              ) : null
            }
          />
        </div>
        <div className="min-w-0 xl:col-span-7">
          <CostTrendChart
            loading={loading}
            data={chartSeries}
            range={range}
            onRangeChange={setRange}
          />
        </div>
      </div>

      {/* Model Spend & Pipeline Stage Donuts */}
      <div className="min-w-0">
        <ModelBreakdownDonut
          loading={loading}
          modelSpend={modelSpend}
          candidateModelSpend={candidateModelSpend}
          marketModelSpend={marketModelSpend}
          candidateCostTotalUsd={candidateCostTotalUsd}
          marketCostTotalUsd={marketScrapeCostUsd}
          bottleneckSplit={bottleneckSplit}
          bottleneckTitle={bottleneckTitle}
          bottleneckSubtitle={bottleneckSubtitle}
        />
      </div>

      {/* UTM Attribution & Missing Skills Heatmap */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <AttributionChart loading={loading} data={attribution} />
        </div>
        <div className="min-w-0">
          <SkillGapHeatmap
            loading={loading}
            data={skillGaps}
            selectedRole={skillRole}
            onRoleChange={setSkillRole}
          />
        </div>
      </div>

      {/* Ghost Leads Monitor */}
      <div id="ghost-leads-section">
        <GhostLeadsTable
          loading={loading}
          leads={ghostLeads}
          onRefresh={loadData}
        />
      </div>
    </div>
  );
}
