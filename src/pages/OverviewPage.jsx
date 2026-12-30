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
import { safeHref } from '../lib/safeHref'; // Round28 API-supplied href scheme guard
import { chartNumber } from '../lib/chartNumbers'; // Round59 array visits/cost fake nahi
const s64=(v)=>typeof v==='string'?v:''; // Round64 array date/url asal fake nahi
const s74=(v)=>typeof v==='string'?v:''; // Round74 array ghost name/email/phone asal lead fake nahi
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
} from '../lib/costMode';
import { formatLedgerUsd, finiteLedgerNum } from '../lib/ledgerCost';
import { useFxRate } from '../lib/fxRate';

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
    const id = setInterval(loadData, 15000);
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
    visits: chartNumber(d.totalVisitors ?? 0),
    completed: chartNumber(d.completedReports ?? 0),
    costUsd: chartNumber(spendByDate.get(d.date) ?? 0),
  }));

  const posthogConfigured = posthog?.configured === true; // Round78: array configured fake nahi
  const posthogReplayUrl = s64(posthog?.projectUrl)
    ? `${s64(posthog.projectUrl).replace(/\/+$/, '')}/replay`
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
  const todayCompleted = chartNumber(todayRow.completedReports ?? 0);
  const useLifetimeRatio =
    totalLeads > 0 &&
    (visitsToday === 0 || (todayCompleted === 0 && completedCount > 0));
  const dropOffRate = useLifetimeRatio
    ? Math.max(0, Math.min(100, ((totalLeads - completedCount) / totalLeads) * 100))
    : visitsToday > 0
      ? Math.max(0, Math.min(100, ((visitsToday - todayCompleted) / visitsToday) * 100))
      : 0;
  const dropOffSubtext = useLifetimeRatio
    ? `${formatNumber(completedCount)}/${formatNumber(totalLeads)} completed`
    : 'Left before report';

  const costMode = useCostMode();
  // Subscribe to the live FX rate so ₹ figures re-render when the rate
  // changes in Settings (formatInr reads a snapshot otherwise).
  useFxRate();
  const isOrOnly = costMode === COST_MODES.OPENROUTER;

  const orDailyUsd = finiteLedgerNum(
    orBalance?.dailySpend?.todayUsd ?? orBalance?.usageDaily
  );
  const dbTodayUsd = finiteLedgerNum(stats?.todayLlmSpendUsd);
  const dbTodayOrUsd = finiteLedgerNum(stats?.todayOrSpendUsd);
  const todaySpendUsd = isOrOnly
    ? (orDailyUsd ?? dbTodayOrUsd ?? dbTodayUsd)
    : (dbTodayUsd ?? orDailyUsd);

  const remainingUsd =
    orBalance?.limitRemaining ??
    orBalance?.remainingUsd ??
    (orBalance?.limit != null && orBalance?.usage != null
      ? chartNumber(orBalance.limit) - chartNumber(orBalance.usage)
      : 0);

  const realOrAvgUsd = finiteLedgerNum(
    overview?.avgOpenrouterCostPerLeadUsd ??
      stats?.avgOpenrouterCostPerLeadUsd
  );
  const realTotalAvgUsd = finiteLedgerNum(
    overview?.avgTotalCostPerLeadUsd ??
      stats?.avgTotalCostPerLeadUsd ??
      stats?.avgCostPerLeadUsd
  );

  // Single source of truth: backend ledger averages ONLY (no frontend pricing guesses / no Apify estimate).
  const isRealAvg = isOrOnly ? (realOrAvgUsd !== null && realOrAvgUsd > 0) : (realTotalAvgUsd !== null && realTotalAvgUsd > 0);
  const effectiveUnitCost = isOrOnly
    ? (realOrAvgUsd !== null && realOrAvgUsd > 0 ? realOrAvgUsd : null)
    : (realTotalAvgUsd !== null && realTotalAvgUsd > 0 ? realTotalAvgUsd : null);

  const avgCostPerLeadUsd = effectiveUnitCost;
  const estRunwayCandidates =
    remainingUsd > 0 && effectiveUnitCost !== null && effectiveUnitCost > 0
      ? Math.floor(remainingUsd / effectiveUnitCost)
      : null;
  const estMonthlyUsd =
    effectiveUnitCost !== null ? estMonthlyLeads * effectiveUnitCost : null;

  const stageCounts = {
    new: leadStats?.stages?.new ?? 0,
    callBooked:
      leadStats?.stages?.scheduled ?? leadStats?.stages?.call_booked ?? 0,
    unlocked: leadStats?.stages?.unlocked ?? 0,
    converted: leadStats?.stages?.converted ?? 0,
  };

  // Strict single-source funnel (NEVER mix PostHog step events with DB totals):
  // - If PostHog returns a complete, monotonic funnel, render ALL PostHog stages.
  // - Otherwise render a clean 4-stage DB-only sequential funnel labeled "Database Totals".
  const stepFunnel = overview?.stepFunnel || {};

  const isCompleteMonotonic = (arr) => {
    if (!Array.isArray(arr) || arr.length < 4) return false;
    if (!(chartNumber(arr[0]) > 0)) return false;
    for (let i = 1; i < arr.length; i++) {
      const prev = chartNumber(arr[i - 1]);
      const curr = chartNumber(arr[i]);
      if (curr > prev) return false;
    }
    return true;
  };

  const extractPosthogStages = (pf) => {
    if (!pf || typeof pf !== 'object') return null;
    if (Array.isArray(pf)) {
      const vals = pf.map((item) => chartNumber(item?.count ?? item?.value ?? 0));
      return isCompleteMonotonic(vals) ? pf : null;
    }
    const orderedKeys = ['landing', 'step1', 'step2', 'step3', 'report', 'callBooked', 'unlocked'];
    const hasAllCore =
      (pf.landing !== undefined || pf.visitors !== undefined) &&
      (pf.report !== undefined || pf.reportGenerated !== undefined);
    if (!hasAllCore) return null;
    const vals = orderedKeys.map((k) =>
      chartNumber(
        pf[k] ??
          (k === 'landing' ? pf.visitors : undefined) ??
          (k === 'step1' ? pf.resumeUpload : undefined) ??
          (k === 'step2' ? pf.linkedinRole : undefined) ??
          (k === 'step3' ? pf.context : undefined) ??
          (k === 'report' ? pf.reportGenerated : undefined) ??
          (k === 'unlocked' ? pf.fullUnlocked : undefined) ??
          0
      )
    );
    return isCompleteMonotonic(vals) ? pf : null;
  };

  const verifiedPosthogFunnel = posthogConfigured
    ? extractPosthogStages(posthog?.funnel)
    : null;

  const dbOnlyFunnel =
    totalLeads > 0 || completedCount > 0
      ? {
          started: totalLeads,
          report: completedCount,
          callBooked: callsBooked,
          unlocked: leadStats?.stages?.unlocked ?? 0,
        }
      : null;

  const funnelMode = verifiedPosthogFunnel ? 'posthog' : 'db';
  const mappedFunnel = verifiedPosthogFunnel || dbOnlyFunnel;

  const rawModelSource =
    llmQuotas?.byModel ||
    llmQuotas?.costByModel ||
    llmQuotas?.byProvider ||
    [];
  const modelSpend = Array.isArray(rawModelSource)
    ? rawModelSource.map((m) => ({
        name: m.model || m.provider || m.name || m._id || 'Unknown',
        value: chartNumber(m.usd ?? m.costUsd ?? m.spendUsd ?? m.totalCost ?? 0),
      }))
    : Object.entries(rawModelSource || {}).map(([name, val]) => ({
        name,
        value: chartNumber(
          typeof val === 'object'
            ? val?.usd ?? val?.costUsd ?? val?.spendUsd ?? 0
            : val ?? 0
        ),
      }));

  const bottleneckSplit = leadStats?.stages
    ? Object.entries(leadStats.stages).map(([name, val]) => ({
        name: name.charAt(0).toUpperCase() + name.slice(1),
        value: chartNumber(val ?? 0),
      }))
    : [];

  const ghostLeads = (overview?.abandonedLeads || []).map((s) => ({
    _id: s.sessionId,
    sessionId: s.sessionId,
    name: s74(s.abandonedDraft?.name) || 'Anonymous Visitor',
    email: s74(s.abandonedDraft?.email),
    phone: s74(s.abandonedDraft?.phone),
    targetRole: s74(s.abandonedDraft?.targetRole),
    lastStep: s.currentStep || s.currentPhase || 'Unknown',
    device: s.device || 'desktop',
    lastActiveAt: s.lastHeartbeatAt,
  }));

  // Today's Action Queue computations
  const callsBookedUnlockPending = leadsList.filter((l) => {
    // Round77: array callBooked/unlock Boolean() se booked/unlocked fake tha.
    const booked = l.callBooked === true || l.leadStage === 'scheduled';
    const unlocked = l.reportUnlocked === true || l.isUnlocked === true || l.unlocked === true;
    return booked && !unlocked;
  }).length;

  const todayIso = new Date().toISOString().slice(0, 10);
  const followUpsDueToday = leadsList.filter((l) => {
    const isFollowUpStage = l.leadStage === 'follow_up';
    const dueToday =
      s64(l.followUpDate) && s64(l.followUpDate).slice(0, 10) <= todayIso;
    return isFollowUpStage || dueToday;
  }).length;

  const ghostWithContact = ghostLeads.filter(
    (g) => Boolean((typeof g.email === 'string' && g.email.trim()) || (typeof g.phone === 'string' && g.phone.trim())) // Round78: array contact ghost fake nahi
  ).length;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Overview"
        subtitle="Live traffic, funnel, and spend"
        actions={
          posthogConfigured && posthogReplayUrl ? (
            <a
              href={safeHref(posthogReplayUrl)}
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

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <KpiItem
          loading={loading}
          label="Active Now"
          tooltip="Active in the last 5 min."
          numericValue={activeNow}
          value={formatNumber(activeNow)}
          subtext="Last 5 min"
          icon={Activity}
          toneClass="text-[#10B981]"
          pulse={activeNow > 0}
        />
        <KpiItem
          loading={loading}
          label="Visits Today"
          numericValue={visitsToday}
          value={formatNumber(visitsToday)}
          subtext={posthogConfigured ? 'PostHog' : 'Daily summary'}
          icon={Users}
          toneClass="text-[#15803D]"
        />
        <KpiItem
          loading={loading}
          label="Completed Reports"
          numericValue={completedCount}
          value={formatNumber(completedCount)}
          subtext={`Of ${formatNumber(totalLeads)} total users`}
          icon={FileCheck2}
          toneClass="text-[#0EA5E9]"
        />
        <KpiItem
          loading={loading}
          label="Drop-off Rate"
          tooltip="Share of started users/visitors who have not completed a report."
          numericValue={dropOffRate}
          suffix="%"
          decimals={1}
          value={formatPct(dropOffRate)}
          subtext={dropOffSubtext}
          icon={TrendingDown}
          toneClass="text-[#F43F5E]"
        />
        <KpiItem
          loading={loading}
          label="Calls Scheduled"
          numericValue={callsBooked}
          value={formatNumber(callsBooked)}
          subtext="Scheduled"
          icon={PhoneCall}
          toneClass="text-[#10B981]"
        />
        <KpiItem
          loading={loading}
          label={isOrOnly ? "Today's LLM Spend (OR)" : "Today's Ledger Spend"}
          numericValue={todaySpendUsd ?? 0}
          prefix="$"
          decimals={4}
          value={todaySpendUsd !== null ? formatLedgerUsd(todaySpendUsd) : 'Unavailable'}
          subtext={
            effectiveUnitCost !== null
              ? `Ledger Avg/Lead: ${formatLedgerUsd(effectiveUnitCost)} (${formatInr(effectiveUnitCost, 3)})`
              : 'Ledger Avg/Lead: Unavailable'
          }
          icon={Coins}
          toneClass="text-[#F59E0B]"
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
                  : 'Complete Credit Runway (inc. Apify)'}
              </span>
              <InfoTooltip
                label="Credit Runway"
                text={
                  isOrOnly
                    ? 'Candidates left on current OpenRouter balance, at OpenRouter-only cost / lead.'
                    : 'Candidates left on current balance, at complete cost / lead (OpenRouter + Apify).'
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
                  {estRunwayCandidates !== null
                    ? `~${formatNumber(estRunwayCandidates)} candidates remaining`
                    : 'Runway unavailable'}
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
                Est:{' '}
                {estMonthlyUsd !== null
                  ? `${formatUsd(estMonthlyUsd, 2)} / ${formatInr(estMonthlyUsd, 0)}`
                  : 'Unavailable'}
              </span>
              {effectiveUnitCost !== null && (
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                  (@ {formatInr(effectiveUnitCost, 3)}/lead)
                </span>
              )}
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
            mode={funnelMode}
            funnelData={mappedFunnel}
            liveByStep={funnelMode === 'posthog' ? stepFunnel : {}}
            badge={
              funnelMode === 'posthog' ? (
                <Badge tone="emerald">PostHog Verified</Badge>
              ) : (
                <Badge tone="neutral">Database Totals</Badge>
              )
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
          bottleneckSplit={bottleneckSplit}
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
