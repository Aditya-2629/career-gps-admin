import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Unlock,
  Lock,
  Send,
  FileDown,
  CheckCircle2,
  Edit3,
  Save,
  FileText,
  PhoneCall,
  ExternalLink,
  Copy,
  Check,
  MessageSquare,
  Trash2,
  User,
  Coins,
  ListChecks,
  ShieldCheck,
  Eye,
  RefreshCw,
} from 'lucide-react';
import { api, triggerBlobDownload, getCandidateAppBaseUrl } from '../../lib/api';
import { buildReportUrl, normalizeReportUrl } from '../../lib/reportUrl';
import {
  formatDate,
  formatInr,
  formatNumber,
  formatUsd,
  getScoreTone,
  normalizeWhatsAppUrl,
} from '../../lib/format';
import { Badge, Button, Skeleton, ErrorBanner } from '../ui/Primitives';
import { useToast } from '../ui/ToastProvider';
import DeliveryModal from './DeliveryModal';
import V2DossierSection from './V2DossierSection';
import { normalizeShipGate, linkedinDisplay, prepDocSourceLabel, latestAttemptDisplay, displayText, displayNumber, bottleneckText, atsMatchPct } from '../../lib/v2Display';
import AccessSourceBadge from './AccessSourceBadge';
import {
  useCostMode,
  CostModeToggle,
  COST_MODES,
  apifyShareOf,
  APIFY_ESTIMATED_COST_PER_SCRAPE_USD,
} from '../../lib/costMode';
import { downloadQuestionnairePdf } from '../../lib/exportQuestionnairePdf';

const TABS = [
  { id: 'v2', label: 'V2 Review', icon: ShieldCheck },
  { id: 'profile', label: 'Profile & Funnel', icon: User },
  { id: 'report', label: 'Report & Resume', icon: FileText },
  { id: 'cost', label: 'AI Cost & Run', icon: Coins },
  { id: 'crm', label: 'CRM Notes & Follow-Up', icon: MessageSquare },
];

/* Adaptive cost formatting: a real stage cost must never render as $0.0000
   (or ₹0.00) just because it is smaller than the display precision. */
function formatCostUsd(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return '$0.00';
  if (n < 0.0001) {
    const s = n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
    return `$${s}`;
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

function renderText(val, fallback = '') {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    const joined = val.map((v) => renderText(v, '')).filter(Boolean).join('\n');
    return joined || fallback;
  }
  if (typeof val === 'object') {
    const candidate =
      val.recommended ??
      val.rewritten ??
      val.text ??
      val.headline ??
      val.summary ??
      val.description ??
      val.message ??
      val.value;
    if (candidate !== undefined && candidate !== null) {
      return renderText(candidate, fallback);
    }
    return displayText(val) || fallback;
  }
  return fallback;
}

class TabErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(err) {
    return { hasError: true, message: err?.message || 'Failed to render tab.' };
  }
  componentDidUpdate(prevProps) {
    if (prevProps.tabKey !== this.props.tabKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          <div className="font-semibold">Unable to render this section cleanly</div>
          <div className="mt-1 text-rose-700">{this.state.message}</div>
        </div>
      );
    }
    return this.props.children;
  }
}

const COST_STAGES = [
  { key: 'resume', label: 'Resume audit', keys: ['resume', 'resumeAudit'] },
  { key: 'linkedin', label: 'LinkedIn audit', keys: ['linkedin'] },
  { key: 'synthesis', label: 'Synthesis', keys: ['synthesis', 'unifiedSynthesis'] },
  { key: 'actionPlan', label: 'Action plan', keys: ['actionPlan'] },
  {
    key: 'marketScrape',
    label: 'Market Scrape (One-time)',
    keys: ['marketScrape', 'marketAnalysis', 'MARKET_JD_DYNAMIC_ANALYSIS', 'jdDynamicAnalysis'],
    optional: true,
  },
  {
    key: 'interviewPrepDoc',
    label: 'Interview Prep Doc',
    keys: ['interviewPrepDoc', 'prepDoc', 'INTERVIEW_PREP_DOC'],
    optional: true,
  },
  { key: 'apify', label: 'Apify scrape', keys: ['apify', 'scraper'] },
];

function stageEntry(cb, keys) {
  if (!cb || typeof cb !== 'object') return undefined;
  for (const k of keys) {
    if (cb[k] !== undefined && cb[k] !== null) return cb[k];
  }
  return undefined;
}

function asStageCost(v) {
  if (v === undefined || v === null) return { cost: 0, tokens: null, calls: null, present: false };
  if (typeof v === 'number' || typeof v === 'string') {
    return { cost: Number(v) || 0, tokens: null, calls: null, present: true };
  }
  if (typeof v === 'object') {
    const prompt = Number(v.promptTokens ?? 0) || 0;
    const completion = Number(v.completionTokens ?? 0) || 0;
    const tokens = v.tokens ?? v.totalTokens ?? (prompt + completion || null);
    return {
      cost: Number(v.costUsd ?? v.cost ?? v.amount ?? 0) || 0,
      tokens: tokens != null && Number(tokens) > 0 ? Number(tokens) : null,
      calls: Number(v.callCount ?? v.calls ?? 0) > 0 ? Number(v.callCount ?? v.calls) : null,
      present: true,
    };
  }
  return { cost: 0, tokens: null, calls: null, present: false };
}

export default function CandidateDossierDrawer({ lead, onClose, onUpdated }) {
  const leadId = lead?._id || lead?.id;
  const userId = lead?.userId || lead?.user?._id || leadId;

  const [activeTab, setActiveTab] = useState('v2');
  const [dossier, setDossier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const toast = useToast();
  const costMode = useCostMode();
  const isOrOnly = costMode === COST_MODES.OPENROUTER;

  const [unlocking, setUnlocking] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [showDelivery, setShowDelivery] = useState(false);
  const [generatingPrepDoc, setGeneratingPrepDoc] = useState(false);
  const [prepPdfBusy, setPrepPdfBusy] = useState('');

  // Bullet override state
  const [editingBulletIdx, setEditingBulletIdx] = useState(null);
  const [overrideText, setOverrideText] = useState('');
  const [savingBullet, setSavingBullet] = useState(false);

  // Pipeline CRM state
  const [stage, setStage] = useState('new');
  const [followUpDate, setFollowUpDate] = useState('');
  const [callNotes, setCallNotes] = useState('');
  const [savingCrm, setSavingCrm] = useState(false);
  const [crmSavedMsg, setCrmSavedMsg] = useState('');
  const [copiedOpener, setCopiedOpener] = useState(false);

  // Edit Contact & Delete Lead state
  const [editingContact, setEditingContact] = useState(false);
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    targetRole: '',
  });
  const [savingContact, setSavingContact] = useState(false);
  const [deletingLead, setDeletingLead] = useState(false);

  const loadDossier = useCallback(async () => {
    if (!leadId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.getLeadDossier(leadId);
      const data = res?.data || res;
      setDossier(data);
      const l = data?.lead || lead || {};
      setStage(l.leadStage || l.pipelineStage || 'new');
      setFollowUpDate(
        l.followUpDate ? String(l.followUpDate).slice(0, 10) : ''
      );
      setCallNotes(l.leadNotes || l.callNotes || '');
      setContactForm({
        name: displayText(l.candidateName || l.name),
        email: displayText(l.email),
        phone: displayText(l.phone || l.whatsapp),
        targetRole: displayText(l.targetRole || l.role),
      });
    } catch (err) {
      setError(err.message || 'Failed to load candidate dossier.');
    } finally {
      setLoading(false);
    }
  }, [leadId, lead]);

  useEffect(() => {
    loadDossier();
  }, [loadDossier]);

  // Esc closes the delivery modal first, then the drawer; lock body scroll.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (showDelivery) setShowDelivery(false);
      else onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [showDelivery, onClose]);

  const merged = { ...lead, ...(dossier?.lead || dossier || {}) };
  const isUnlocked = Boolean(
    merged.reportUnlocked ||
      merged.isUnlocked ||
      merged.unlocked ||
      merged.accessStatus === 'unlocked' ||
      merged.accessLevel === 'full'
  );
  const score = displayNumber(merged.overallScore ?? merged.score ?? merged.atsScore ?? null);
  const v2 = dossier?.v2 || merged?.v2 || lead?.v2 || null;
  /* Object-shape guard (React #31): bottleneck/phase/ats/scores/name/role
   * may arrive as objects {id,shortName,name,stage,source} / {phase:{...}}.
   * Normalize ONCE here so every tab renders strings/numbers only. */
  merged.name = displayText(merged.candidateName || merged.name || merged.fullName);
  merged.fullName = displayText(merged.fullName || merged.name);
  merged.email = displayText(merged.email);
  merged.phone = displayText(merged.phone || merged.whatsapp);
  merged.whatsapp = displayText(merged.whatsapp || merged.phone);
  merged.targetRole = displayText(merged.targetRole || merged.role);
  merged.role = displayText(merged.role || merged.targetRole);
  merged.yoe = displayText(merged.yoe);
  merged.experienceTier = displayText(merged.experienceTier);
  merged.bottleneckPhase = bottleneckText(
    merged.bottleneckPhase, merged.bottleneck, merged.primaryBottleneck,
    merged.detectedPhase, v2?.diagnosis?.bottleneck, v2?.diagnosis?.bottleneckPhase,
    v2?.diagnosis?.phase, v2?.diagnosis
  );
  merged.atsMatchPct = atsMatchPct(merged.atsMatchPct, v2?.keyword_alignment, v2?.keywordAlignment, merged.keywordAlignment, merged.keyword_alignment);
  const shipGate = normalizeShipGate(v2 || merged);
  const attempts = dossier?.attempts || merged?.attempts || lead?.attempts || null;
  const latestAttempt = latestAttemptDisplay({ attempts, ...merged });
  const bullets =
    dossier?.bullets ||
    dossier?.bulletTriage ||
    dossier?.bulletAudit ||
    dossier?.resumeAudit?.bullets ||
    [];
  const phases =
    dossier?.phases ||
    dossier?.funnelMetrics ||
    dossier?.phaseScores ||
    [];
  const linkedin = dossier?.linkedinAudit || dossier?.linkedinProfile || dossier?.linkedin || {};
  const questionnaireAnswers =
    dossier?.questionnaireAnswers ||
    dossier?.lead?.answers ||
    merged?.questionnaireAnswers ||
    merged?.answers ||
    {};
  const originalJson =
    dossier?.originalResumeJson || dossier?.originalResume || dossier?.resumeProfile || {};
  const updatedJson =
    dossier?.updatedResumeJson || dossier?.updatedResume || {};

  // --- Cost data (existing API fields only; nothing invented) ---
  const costBreakdownRaw =
    dossier?.costBreakdown ||
    merged.costBreakdown ||
    dossier?.costs?.breakdown ||
    (dossier?.costs && typeof dossier.costs === 'object' ? dossier.costs : null);
  const costBreakdown = costBreakdownRaw && typeof costBreakdownRaw === 'object'
    ? costBreakdownRaw
    : null;
  // costBreakdownDetail (27 Dec): stage-wise {costUsd,tokens,callCount}.
  // Na ho to purana numeric breakdown hi chalega (rollback-safe).
  const costBreakdownDetail =
    dossier?.costBreakdownDetail || merged.costBreakdownDetail || null;
  const totalUsd = Number(
    merged.aiCostUsd ??
      merged.runCostUsd ??
      merged.costUsd ??
      dossier?.totalCostUsd ??
      dossier?.costs?.total ??
      0
  ) || 0;
  // Apify share: actual returned charge vs unknown (never returned).
  // All-cost adds the flat estimate for unknown scrapes, marked "~";
  // OpenRouter-only (default) never includes Apify at all.
  const apifyShare = apifyShareOf(costBreakdown);
  const apifyCost = apifyShare.actualUsd;
  const apifyEstimateUsd =
    apifyShare.unknownCalls * APIFY_ESTIMATED_COST_PER_SCRAPE_USD;
  const apifyEstimated = apifyEstimateUsd > 0;
  const orCost = Number(
    merged.openrouterCostUsd ??
      merged.orCostUsd ??
      Math.max(0, totalUsd - apifyCost)
  ) || 0;
  const displayedTotal = isOrOnly ? orCost : totalUsd + apifyEstimateUsd;
  const displayedEstimated = !isOrOnly && apifyEstimated;
  const costStages = Array.isArray(costBreakdown)
    ? costBreakdown.map((s, i) => {
        const rawName = displayText(s?.stage || s?.purpose || s?.name) || `stage_${i + 1}`;
        const upper = rawName.toUpperCase();
        const label =
          upper === 'MARKET_JD_DYNAMIC_ANALYSIS'
            ? 'Market Scrape (One-time)'
            : upper === 'INTERVIEW_PREP_DOC'
              ? 'Interview Prep Doc'
              : rawName;
        const key =
          upper === 'MARKET_JD_DYNAMIC_ANALYSIS'
            ? 'marketScrape'
            : upper === 'INTERVIEW_PREP_DOC'
              ? 'interviewPrepDoc'
              : rawName;
        return {
          key,
          label,
          ...asStageCost(s),
        };
      })
    : COST_STAGES.map((def) => ({
        key: def.key,
        label: def.label,
        optional: Boolean(def.optional),
        ...asStageCost(stageEntry(costBreakdownDetail, def.keys) ?? stageEntry(costBreakdown, def.keys)),
      })).filter((st) => !st.optional || st.present);
  const tokenUsage = dossier?.tokenUsage || dossier?.tokens || merged.tokenUsage || null;
  const totalTokens =
    Number(tokenUsage?.totalTokens ?? tokenUsage?.total ?? 0) ||
    costStages.reduce((sum, s) => sum + (s.tokens || 0), 0) ||
    null;

  async function handleUnlock() {
    setUnlocking(true);
    setError('');
    try {
      await api.unlockLead(leadId);
      toast.success('Candidate full report successfully unlocked!', 'Access Granted');
      await loadDossier();
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Failed to unlock report.');
      toast.error(err.message || 'Failed to unlock report.', 'Unlock Error');
    } finally {
      setUnlocking(false);
    }
  }

  async function handleToggleCallBooked() {
    try {
      const current = Boolean(merged?.callBooked ?? merged?.isCallBooked);
      await api.updateLead(leadId, { callBooked: !current });
      await loadDossier();
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Failed to update call status.');
    }
  }

  async function handleSaveCrm() {
    setSavingCrm(true);
    setError('');
    setCrmSavedMsg('');
    try {
      await api.updateLead(leadId, {
        stage,
        notes: callNotes,
        followUpDate: followUpDate || null,
      });
      setCrmSavedMsg('Saved');
      setTimeout(() => setCrmSavedMsg(''), 2000);
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Failed to save pipeline details.');
    } finally {
      setSavingCrm(false);
    }
  }

  async function handleDocxDownload(version) {
    setDownloading(version);
    setError('');
    try {
      await api.downloadResumeDocx(
        userId,
        version,
        merged?.name || merged?.fullName
      );
    } catch (err) {
      setError(err.message || `Failed to download ${version} DOCX.`);
    } finally {
      setDownloading('');
    }
  }

  async function handleDownloadPrepDocDirect() {
    const prepDoc = dossier?.interviewPrepDoc || merged?.interviewPrepDoc || null;
    const isGenerated = Boolean(prepDoc && prepDoc.status !== 'not_generated');
    if (!isGenerated) {
      setGeneratingPrepDoc(true);
      setError('');
      try {
        await api.generateLeadPrepDoc(leadId, false);
        await loadDossier();
        onUpdated?.();
      } catch (err) {
        const msg = err.message || 'Failed to generate Interview Prep Doc.';
        setError(msg);
        toast.error(msg, 'Prep Doc Error');
        setGeneratingPrepDoc(false);
        return;
      } finally {
        setGeneratingPrepDoc(false);
      }
    }
    await handlePrepDocPdf('download');
  }

  async function handleInputsPdfDownload() {
    try {
      downloadQuestionnairePdf({ ...dossier, lead: merged, questionnaireAnswers });
      toast.success('Candidate Inputs PDF downloaded!', 'PDF Exported');
    } catch (err) {
      setError(err.message || 'Failed to download Inputs PDF.');
    }
  }

  async function handleGeneratePrepDoc(force = false) {
    setGeneratingPrepDoc(true);
    setError('');
    try {
      await api.generateLeadPrepDoc(leadId, force);
      toast.success(
        force ? 'Interview Prep Doc regenerated!' : 'Interview Prep Doc generated!',
        'Prep Doc Ready'
      );
      await loadDossier();
      onUpdated?.();
    } catch (err) {
      const msg = err.message || 'Failed to generate Interview Prep Doc.';
      setError(msg);
      toast.error(msg, 'Prep Doc Error');
    } finally {
      setGeneratingPrepDoc(false);
    }
  }

  async function handlePrepDocPdf(mode = 'preview') {
    setPrepPdfBusy(mode);
    setError('');
    try {
      const blob = await api.fetchLeadPrepDocPdfBlob(leadId);
      if (mode === 'preview') {
        const blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      } else {
        const safeName =
          String(merged?.name || merged?.fullName || 'Candidate')
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'Candidate';
        triggerBlobDownload(blob, `Interview_Prep_Doc_${safeName}.pdf`);
        toast.success('Interview Prep Doc PDF downloaded!', 'PDF Downloaded');
      }
    } catch (err) {
      const msg = err.message || 'Failed to load Interview Prep Doc PDF.';
      setError(msg);
      toast.error(msg, 'PDF Error');
    } finally {
      setPrepPdfBusy('');
    }
  }

  async function handleSaveBullet(bullet, idx) {
    setSavingBullet(true);
    setError('');
    try {
      await api.overrideBullet(leadId, {
        bulletIndex: idx,
        bulletId: bullet?.bulletId || bullet?._id || bullet?.id || `bullet_${idx + 1}`,
        section: bullet?.section,
        originalText: bullet?.originalText || bullet?.original || bullet?.before,
        newText: overrideText,
        overrideText,
      });
      setEditingBulletIdx(null);
      await loadDossier();
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Failed to override bullet.');
    } finally {
      setSavingBullet(false);
    }
  }

  const candidateAppBase = getCandidateAppBaseUrl();
  const reportLink = buildReportUrl(candidateAppBase, userId);

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-xs"
        onClick={() => onClose?.()}
      >
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 30, stiffness: 350 }}
          className="flex h-full w-full max-w-4xl flex-col border-l border-[#E2E8F0] bg-white shadow-2xl"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label="Candidate dossier"
        >
          {/* Drawer Header — name, score, access, cost. Actions live in tabs. */}
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-[#0F172A]">
                    {merged.name || merged.fullName || 'Candidate Dossier'}
                  </h2>
                  <Badge tone={score === null ? 'neutral' : getScoreTone(score)}>
                    <span className="font-mono-num">
                      {score === null ? 'Score: not assessed' : `Score: ${score}/100`}
                    </span>
                  </Badge>
                  {shipGate.present && shipGate.blocked && (
                    <Badge tone="amber" className="gap-1">
                      Needs review — delivery allowed
                    </Badge>
                  )}
                  {v2?.needsAdminReview === true && (
                    <Badge tone="amber">Needs review</Badge>
                  )}
                  <AccessSourceBadge lead={merged} showBatchSubtext />
                  <Badge tone="neutral">
                    <span className="font-mono-num">
                      AI Cost ({isOrOnly ? 'OpenRouter only' : 'All cost'}):{' '}
                      {displayedEstimated ? '~' : ''}
                      {formatCostUsd(displayedTotal)} /{' '}
                      {formatCostInr(displayedTotal)}
                    </span>
                  </Badge>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>{merged.email || 'No email'}</span>
                  <span className="font-mono-num">
                    {merged.phone || merged.whatsapp || 'No phone'}
                  </span>
                  <span>
                    Target: <strong className="text-slate-700">{merged.targetRole || '—'}</strong>
                  </span>
                  {merged.yoe && (
                    <span className="font-mono-num">{merged.yoe} YOE</span>
                  )}
                  {latestAttempt && (
                    <span className="font-mono-num">
                      {latestAttempt.isFallback
                        ? `Created ${latestAttempt.attemptedAt}`
                        : `Last attempt ${latestAttempt.attemptedAt}${
                            latestAttempt.count > 1 ? ` (${latestAttempt.count} attempts)` : ''
                          }`}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {!isUnlocked && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleUnlock}
                    disabled={unlocking}
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    {unlocking ? 'Unlocking…' : 'Unlock Full Report'}
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => onClose?.()}
                  className="cursor-pointer rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-[#0F172A]"
                  aria-label="Close dossier"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="mt-4 flex gap-1 overflow-x-auto">
              {TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    activeTab === id
                      ? 'text-white'
                      : 'text-slate-600 hover:bg-slate-200/60 hover:text-[#0F172A]'
                  }`}
                >
                  {activeTab === id && (
                    <motion.div
                      layoutId="dossierTabActive"
                      className="absolute inset-0 rounded-lg bg-[#15803D] shadow-xs"
                      transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-6">
            <ErrorBanner error={error} onRetry={loadDossier} />

            {loading ? (
              <div className="space-y-4">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-40 w-full" />
              </div>
            ) : (
              <TabErrorBoundary tabKey={`${leadId}-${activeTab}`}>
                {activeTab === 'v2' && (
                  <V2DossierSection v2={v2} attempts={attempts} fallbackSource={merged} />
                )}

                {activeTab === 'profile' && (
                  <ProfileTab
                    merged={merged}
                    score={score}
                    phases={phases}
                    questionnaireAnswers={questionnaireAnswers}
                    editingContact={editingContact}
                    setEditingContact={setEditingContact}
                    contactForm={contactForm}
                    setContactForm={setContactForm}
                    savingContact={savingContact}
                    setSavingContact={setSavingContact}
                    setError={setError}
                    leadId={leadId}
                    loadDossier={loadDossier}
                    onUpdated={onUpdated}
                    onDownloadInputsPdf={handleInputsPdfDownload}
                    onDownloadPrepDoc={handleDownloadPrepDocDirect}
                    prepDocBusy={generatingPrepDoc || prepPdfBusy === 'download'}
                    interviewPrepDoc={dossier?.interviewPrepDoc || merged?.interviewPrepDoc || null}
                    generatingPrepDoc={generatingPrepDoc}
                    prepPdfBusy={prepPdfBusy}
                    onGeneratePrepDoc={handleGeneratePrepDoc}
                    onPrepDocPdf={handlePrepDocPdf}
                    loading={loading}
                    toast={toast}
                    v2={v2}
                  />
                )}

                {activeTab === 'report' && (
                  <ReportTab
                    merged={merged}
                    score={score}
                    isUnlocked={isUnlocked}
                    unlocking={unlocking}
                    onUnlock={handleUnlock}
                    bullets={bullets}
                    phases={phases}
                    linkedin={linkedin}
                    originalJson={originalJson}
                    updatedJson={updatedJson}
                    downloading={downloading}
                    onDocxDownload={handleDocxDownload}
                    onDownloadInputsPdf={handleInputsPdfDownload}
                    onDownloadPrepDoc={handleDownloadPrepDocDirect}
                    prepDocBusy={generatingPrepDoc || prepPdfBusy === 'download'}
                    editingBulletIdx={editingBulletIdx}
                    setEditingBulletIdx={setEditingBulletIdx}
                    overrideText={overrideText}
                    setOverrideText={setOverrideText}
                    savingBullet={savingBullet}
                    onSaveBullet={handleSaveBullet}
                    reportLink={reportLink}
                    v2={v2}
                  />
                )}

                {activeTab === 'cost' && (
                  <CostTab
                    isOrOnly={isOrOnly}
                    displayedTotal={displayedTotal}
                    totalUsd={totalUsd}
                    orCost={orCost}
                    apifyCost={apifyCost}
                    apifyEstimateUsd={apifyEstimateUsd}
                    displayedEstimated={displayedEstimated}
                    costStages={costStages}
                    totalTokens={totalTokens}
                    hasBreakdown={Boolean(costBreakdown)}
                    scoreHistory={dossier?.scoreHistory}
                    userId={userId}
                  />
                )}

                {activeTab === 'crm' && (
                  <CrmTab
                    merged={merged}
                    score={score}
                    stage={stage}
                    setStage={setStage}
                    followUpDate={followUpDate}
                    setFollowUpDate={setFollowUpDate}
                    callNotes={callNotes}
                    setCallNotes={setCallNotes}
                    savingCrm={savingCrm}
                    crmSavedMsg={crmSavedMsg}
                    onSaveCrm={handleSaveCrm}
                    onToggleCallBooked={handleToggleCallBooked}
                    copiedOpener={copiedOpener}
                    setCopiedOpener={setCopiedOpener}
                    toast={toast}
                    onShowDelivery={() => setShowDelivery(true)}
                    reportLink={reportLink}
                    posthogUrl={dossier?.posthogProjectUrl || merged.posthogProjectUrl}
                    deletingLead={deletingLead}
                    setDeletingLead={setDeletingLead}
                    setError={setError}
                    userId={userId}
                    onUpdated={onUpdated}
                    onClose={onClose}
                  />
                )}
              </TabErrorBoundary>
            )}
          </div>
        </motion.div>
      </motion.div>

      <AnimatePresence>
        {showDelivery && (
          <DeliveryModal
            candidate={{
              ...merged,
              v2,
              interviewPrepDoc:
                dossier?.interviewPrepDoc || merged?.interviewPrepDoc || null,
            }}
            onClose={() => setShowDelivery(false)}
            onDelivered={() => {
              loadDossier();
              onUpdated?.();
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/* ---------------- Tab 1: Profile & Funnel ---------------- */
function ProfileTab({
  merged,
  score,
  phases,
  questionnaireAnswers,
  editingContact,
  setEditingContact,
  contactForm,
  setContactForm,
  savingContact,
  setSavingContact,
  setError,
  leadId,
  loadDossier,
  onUpdated,
  onDownloadInputsPdf,
  interviewPrepDoc,
  generatingPrepDoc,
  prepPdfBusy,
  onGeneratePrepDoc,
  onPrepDocPdf,
  loading,
  toast,
  v2,
}) {
  const qa =
    questionnaireAnswers && typeof questionnaireAnswers === 'object'
      ? questionnaireAnswers
      : {};

  const pick = (...keys) => {
    for (const k of keys) {
      const v = qa[k];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return null;
  };

  const toPills = (val) => {
    if (Array.isArray(val)) {
      return val.map((v) => displayText(v).trim()).filter(Boolean);
    }
    if (typeof val === 'string' && val.trim()) {
      return val.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
    }
    return [];
  };

  const renderVal = (val) => {
    const text = displayText(val);
    return text ? (
      <span className="text-[#0F172A]">{text}</span>
    ) : (
      <span className="italic text-slate-400">Not provided</span>
    );
  };

  const fullName = pick('fullName', 'name') ?? merged.name ?? merged.fullName;
  const email = pick('email') ?? merged.email;
  const phone = pick('phone', 'whatsapp') ?? merged.phone ?? merged.whatsapp;
  const targetRole = pick('targetRole', 'role', 'jobTitle') ?? merged.targetRole;
  const expVal = pick('experience', 'yoe', 'yearsOfExperience') ?? merged.yoe;
  const locationVal = pick('location', 'city', 'country') ?? merged.location;
  const visaVal =
    pick('visaStatus', 'visa', 'workAuth', 'workAuthorization') ?? merged.visaStatus;
  const rawLinkedin = displayText(
    pick('linkedinUrl', 'linkedin', 'linkedinProfile') ?? merged.linkedinUrl
  );
  const linkedinHref = rawLinkedin
    ? /^https?:\/\//i.test(String(rawLinkedin))
      ? String(rawLinkedin)
      : `https://${rawLinkedin}`
    : '';

  const jdMatchVal = pick('jdMatch', 'jdMatchPct', 'jdMatchPercentage', 'jdAlignment');
  const searchMethods = toPills(
    pick('jobSearchMethods', 'searchMethods', 'jobChannels', 'channels')
  );
  const externalHelpVal = pick('externalHelp', 'consultancy', 'usingConsultancy', 'agencyHelp');
  const weeklyOutreachVal = pick('weeklyOutreach', 'outreachPerWeek', 'weeklyColdOutreach');
  const monthlyReferralsVal = pick('monthlyReferrals', 'referralsPerMonth');

  const funnelStats = [
    { label: 'Applications (90d)', val: pick('applications90d', 'applications', 'apps90d', 'totalApplications') },
    { label: 'Recruiter Screens', val: pick('recruiterScreens', 'hrScreens', 'screeningCalls') },
    { label: 'Assessments / OAs', val: pick('assessments', 'oas', 'onlineAssessments') },
    { label: 'AI / Video Screens', val: pick('aiVideoScreens', 'videoScreens', 'aiScreens') },
    { label: 'Live Technicals', val: pick('liveTechnicals', 'technicalRounds', 'techRounds') },
    { label: 'Final Rounds', val: pick('finalRounds', 'finals', 'onsiteRounds') },
    { label: 'Offers', val: pick('offers', 'offersCount', 'offersReceived') },
    { label: 'Offer / Joining Status', val: pick('offerStatus', 'joiningStatus') },
  ];

  const biggestChallengeVal = pick('biggestChallenge', 'challenge', 'primaryChallenge');
  const alreadyTriedPills = toPills(
    pick('alreadyTried', 'whatTried', 'pastAttempts', 'triedSolutions')
  );
  const frustrationVal = pick('mainFrustration', 'frustration', 'notes', 'additionalNotes');
  const dropOffVal = pick('dropOffStage', 'selfReportedDropOff', 'bottleneckStage', 'stuckStage');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
        <div>
          <h3 className="text-xs font-semibold text-[#0F172A]">Candidate Questionnaire Inputs</h3>
          <p className="text-[11px] text-slate-500">
            Profile, search, funnel, and challenge answers from the assessment
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={loading}
          onClick={onDownloadInputsPdf}
        >
          <FileDown className="h-3.5 w-3.5 text-[#15803D]" />
          Download Inputs PDF
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Overall Score</div>
          <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">
            {score === null ? 'Not assessed' : `${score}/100`}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Bottleneck Phase</div>
          <div className="mt-1 text-sm font-semibold text-rose-600">
            {merged.bottleneckPhase || 'Not recorded'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">ATS Keyword Match</div>
          <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">
            {merged.atsMatchPct != null ? `${merged.atsMatchPct}%` : 'Not recorded'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Experience Tier</div>
          <div className="mt-1 text-sm font-semibold text-[#0F172A]">
            {merged.experienceTier || (merged.yoe ? `${merged.yoe} yrs` : 'Not recorded')}
          </div>
        </div>
      </div>

      {/* Interview Prep Doc (PDF) */}
      {(() => {
        const isGenerated = Boolean(
          interviewPrepDoc && interviewPrepDoc.status !== 'not_generated'
        );
        const highRisk = Number(
          interviewPrepDoc?.highRiskCount ??
            interviewPrepDoc?.highRisk ??
            interviewPrepDoc?.summary?.highRisk ??
            0
        );
        const mediumRisk = Number(
          interviewPrepDoc?.mediumRiskCount ??
            interviewPrepDoc?.mediumRisk ??
            interviewPrepDoc?.summary?.mediumRisk ??
            0
        );
        const prepHours = Number(
          interviewPrepDoc?.totalPrepHours ??
            interviewPrepDoc?.prepHours ??
            interviewPrepDoc?.estimatedHours ??
            interviewPrepDoc?.summary?.prepHours ??
            0
        );

        return (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAF9] p-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#15803D]" />
                <span className="text-xs font-semibold text-[#0F172A]">
                  Interview Prep Doc (PDF)
                </span>
                {isGenerated && (
                  <Badge tone="emerald">
                    <span className="font-mono-num">
                      {highRisk} High Risk · {mediumRisk} Medium · {prepHours} hrs prep
                    </span>
                  </Badge>
                )}
                {prepDocSourceLabel(interviewPrepDoc, v2) && (
                  <Badge tone="sky">{prepDocSourceLabel(interviewPrepDoc, v2)}</Badge>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {isGenerated
                  ? 'Admin-only tailored interview defense & technical prep brief ready to preview or attach.'
                  : 'Generate a tailored Interview Defense & Prep Doc PDF from this candidate’s resume and gaps.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isGenerated ? (
                <Button
                  variant="emerald"
                  size="sm"
                  disabled={generatingPrepDoc}
                  onClick={() => onGeneratePrepDoc?.(false)}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {generatingPrepDoc ? 'Generating…' : 'Generate Prep Doc'}
                </Button>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={prepPdfBusy === 'preview' || generatingPrepDoc}
                    onClick={() => onPrepDocPdf?.('preview')}
                  >
                    <Eye className="h-3.5 w-3.5 text-[#15803D]" />
                    {prepPdfBusy === 'preview' ? 'Opening…' : 'Preview PDF'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={prepPdfBusy === 'download' || generatingPrepDoc}
                    onClick={() => onPrepDocPdf?.('download')}
                  >
                    <FileDown className="h-3.5 w-3.5 text-[#15803D]" />
                    {prepPdfBusy === 'download' ? 'Downloading…' : 'Download PDF'}
                  </Button>
                  <button
                    type="button"
                    disabled={generatingPrepDoc}
                    onClick={() => onGeneratePrepDoc?.(true)}
                    title="Regenerate Prep Doc (force)"
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-slate-500 hover:border-[#15803D] hover:text-[#15803D] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        generatingPrepDoc ? 'animate-spin' : ''
                      }`}
                    />
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })()}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Profile & Work Auth */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Profile &amp; Work Auth
            </h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditingContact((v) => !v)}
            >
              <Edit3 className="h-3 w-3" />
              {editingContact ? 'Cancel Edit' : 'Edit Contact'}
            </Button>
          </div>
          <dl className="space-y-2 text-xs">
            {[
              ['Full Name', renderVal(fullName)],
              ['Email', renderVal(email)],
              ['Phone', renderVal(phone)],
              ['Target Role', renderVal(targetRole)],
              [
                'Experience',
                displayText(expVal)
                  ? renderVal(typeof expVal === 'number' ? `${expVal} YOE` : displayText(expVal))
                  : renderVal(null),
              ],
              ['Location', renderVal(locationVal)],
              ['Visa / Work Auth', renderVal(visaVal)],
              [
                'LinkedIn URL',
                linkedinHref ? (
                  <a
                    href={linkedinHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium break-all text-[#15803D] hover:underline"
                  >
                    <span className="max-w-[220px] truncate">{String(rawLinkedin)}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : (
                  renderVal(null)
                ),
              ],
            ].map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-1.5 last:border-0 last:pb-0">
                <dt className="shrink-0 font-medium text-slate-500">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {editingContact && (
            <div className="mt-3 grid gap-2 rounded-lg border border-emerald-200 bg-white p-3">
              <input
                type="text"
                value={contactForm.name}
                onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Full Name"
                className="h-8 rounded-md border border-[#E2E8F0] px-2 text-xs focus:border-[#15803D] focus:outline-none"
              />
              <input
                type="email"
                value={contactForm.email}
                onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="Email"
                className="h-8 rounded-md border border-[#E2E8F0] px-2 text-xs focus:border-[#15803D] focus:outline-none"
              />
              <input
                type="text"
                value={contactForm.phone}
                onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="Phone / WhatsApp"
                className="font-mono-num h-8 rounded-md border border-[#E2E8F0] px-2 text-xs focus:border-[#15803D] focus:outline-none"
              />
              <input
                type="text"
                value={contactForm.targetRole}
                onChange={(e) => setContactForm((p) => ({ ...p, targetRole: e.target.value }))}
                placeholder="Target Role"
                className="h-8 rounded-md border border-[#E2E8F0] px-2 text-xs focus:border-[#15803D] focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                className="h-8"
                disabled={savingContact}
                onClick={async () => {
                  setSavingContact(true);
                  setError('');
                  try {
                    await api.updateLead(leadId, contactForm);
                    setEditingContact(false);
                    await loadDossier();
                    onUpdated?.();
                  } catch (err) {
                    setError(err.message || 'Failed to update contact.');
                  } finally {
                    setSavingContact(false);
                  }
                }}
              >
                <Save className="h-3 w-3" />
                {savingContact ? 'Saving…' : 'Save Contact'}
              </Button>
            </div>
          )}
        </div>

        {/* Job Search & Outreach */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Job Search &amp; Outreach
          </h3>
          <dl className="space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-1.5">
              <dt className="shrink-0 font-medium text-slate-500">JD Match %</dt>
              <dd className="font-mono-num text-right font-semibold">
                {displayNumber(jdMatchVal) !== null
                  ? renderVal(`${displayNumber(jdMatchVal)}%`)
                  : renderVal(null)}
              </dd>
            </div>
            <div className="border-b border-slate-100 pb-2">
              <dt className="mb-1.5 font-medium text-slate-500">Job Search Methods</dt>
              <dd className="flex flex-wrap gap-1.5">
                {searchMethods.length > 0 ? (
                  searchMethods.map((m) => (
                    <Badge key={m} tone="emerald">{m}</Badge>
                  ))
                ) : (
                  <span className="italic text-slate-400">Not provided</span>
                )}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-1.5">
              <dt className="shrink-0 font-medium text-slate-500">External Help / Consultancy</dt>
              <dd className="text-right font-medium">
                {typeof externalHelpVal === 'boolean'
                  ? renderVal(externalHelpVal ? 'Yes' : 'No')
                  : renderVal(externalHelpVal)}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-1.5">
              <dt className="shrink-0 font-medium text-slate-500">Weekly Outreach</dt>
              <dd className="font-mono-num text-right font-medium">{renderVal(weeklyOutreachVal)}</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 font-medium text-slate-500">Monthly Referrals</dt>
              <dd className="font-mono-num text-right font-medium">{renderVal(monthlyReferralsVal)}</dd>
            </div>
          </dl>
        </div>

        {/* 90-Day Hiring Funnel Inputs */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            90-Day Hiring Funnel Inputs
          </h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4">
            {funnelStats.map((item) => (
              <div key={item.label} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                <div className="text-[10px] leading-tight font-medium text-slate-500">
                  {item.label}
                </div>
                <div className="font-mono-num mt-1 text-sm font-semibold">
                  {displayText(item.val) ? (
                    <span className="text-[#0F172A]">{displayText(item.val)}</span>
                  ) : (
                    <span className="text-[11px] font-normal italic text-slate-400">Not provided</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Challenges & Past Attempts */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Challenges &amp; Past Attempts
          </h3>
          <dl className="space-y-2.5 text-xs">
            <div className="border-b border-slate-100 pb-2">
              <dt className="mb-1 font-medium text-slate-500">Biggest Challenge</dt>
              <dd className="leading-relaxed">{renderVal(biggestChallengeVal)}</dd>
            </div>
            <div className="border-b border-slate-100 pb-2">
              <dt className="mb-1.5 font-medium text-slate-500">What They Already Tried</dt>
              <dd className="flex flex-wrap gap-1.5">
                {alreadyTriedPills.length > 0 ? (
                  alreadyTriedPills.map((t) => (
                    <Badge key={t} tone="neutral">{t}</Badge>
                  ))
                ) : (
                  <span className="italic text-slate-400">Not provided</span>
                )}
              </dd>
            </div>
            <div className="border-b border-slate-100 pb-2">
              <dt className="mb-1 font-medium text-slate-500">Main Frustration / Notes</dt>
              <dd className="leading-relaxed">{renderVal(frustrationVal)}</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 font-medium text-slate-500">Self-Reported Drop-Off Stage</dt>
              <dd className="text-right font-medium">{renderVal(dropOffVal)}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* 4-Phase Diagnostic Funnel */}
      <div>
        <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          4-Phase Diagnostic Funnel
        </h3>
        {Array.isArray(phases) && phases.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {phases.map((p, i) => (
              <div key={i} className="rounded-lg border border-[#E2E8F0] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    {displayText(p, ['name','phase','label','title','shortName']) || `Phase ${i + 1}`}
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-[#15803D]">
                    {formatNumber(displayNumber(p.score ?? p.value) ?? 0)}
                  </span>
                </div>
                {displayText(p.summary) && (
                  <p className="mt-1.5 text-xs text-slate-600">{displayText(p.summary)}</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-slate-500">
            No detailed 4-phase breakdown returned for this lead.
          </div>
        )}
      </div>

      <details className="rounded-lg border border-[#E2E8F0] bg-white">
        <summary className="cursor-pointer px-4 py-2.5 text-xs font-semibold text-slate-700 select-none hover:bg-slate-50">
          View Raw Answers JSON
        </summary>
        <pre className="font-mono-num max-h-[320px] overflow-auto border-t border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] leading-relaxed text-slate-700">
          {JSON.stringify(qa, null, 2)}
        </pre>
      </details>
    </div>
  );
}

/* ---------------- Tab 2: Report & Resume ---------------- */
function ReportTab({
  merged,
  score,
  isUnlocked,
  unlocking,
  onUnlock,
  bullets,
  phases,
  linkedin,
  originalJson,
  updatedJson,
  downloading,
  onDocxDownload,
  onDownloadInputsPdf,
  onDownloadPrepDoc,
  prepDocBusy,
  editingBulletIdx,
  setEditingBulletIdx,
  overrideText,
  setOverrideText,
  savingBullet,
  onSaveBullet,
  reportLink,
  v2,
}) {
  /* V2 LinkedIn is ONE score; null means could not access / not assessed.
     When v2.linkedin is present it wins over any legacy score fields. */
  const v2Linkedin = v2?.linkedin ? linkedinDisplay(v2.linkedin) : null;
  const legacyLinkedinScore = displayNumber(linkedin.score ?? merged.linkedinScore ?? null);
  const linkedinScoreDisplay = v2Linkedin
    ? v2Linkedin.scoreDisplay
    : legacyLinkedinScore !== null
      ? `${legacyLinkedinScore}/100`
      : 'Could not access / not assessed';
  // Skills to verify — derived only from data the dossier already returns.
  // No skill names are invented: items quote the audit's own wording.
  const hurtingBullets = (Array.isArray(bullets) ? bullets : []).filter((b) => {
    const s = displayText(b?.status).toLowerCase();
    return s !== 'pass' && s !== 'helping' && s !== 'strong';
  });
  const lowPhases = (Array.isArray(phases) ? phases : []).filter((p) => {
    const v = displayNumber(p?.score ?? p?.value);
    return Number.isFinite(v) && v < 50;
  });
  const discrepancies = Array.isArray(linkedin?.discrepancies)
    ? linkedin.discrepancies
    : [];
  const hasSkillSignals =
    hurtingBullets.length > 0 || lowPhases.length > 0 || discrepancies.length > 0;

  return (
    <div className="space-y-4">
      {/* Downloads & access */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
        {!isUnlocked ? (
          <Button variant="primary" size="sm" onClick={onUnlock} disabled={unlocking}>
            <Unlock className="h-3.5 w-3.5" />
            {unlocking ? 'Unlocking…' : '1-Click Unlock Full Report'}
          </Button>
        ) : (
          <Badge tone="emerald" className="gap-1.5 py-1 shadow-xs">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Full Report Unlocked
          </Badge>
        )}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onDocxDownload('original')}
          disabled={downloading === 'original'}
        >
          <FileDown className="h-3.5 w-3.5 text-slate-500" />
          {downloading === 'original' ? 'Exporting…' : 'Original DOCX'}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onDocxDownload('updated')}
          disabled={downloading === 'updated'}
        >
          <FileDown className="h-3.5 w-3.5 text-[#15803D]" />
          {downloading === 'updated' ? 'Exporting…' : 'Updated ATS DOCX'}
        </Button>
        <Button variant="secondary" size="sm" onClick={onDownloadInputsPdf}>
          <FileDown className="h-3.5 w-3.5 text-[#15803D]" />
          Inputs PDF
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={prepDocBusy}
          onClick={onDownloadPrepDoc}
        >
          <FileDown className="h-3.5 w-3.5 text-[#15803D]" />
          {prepDocBusy ? 'Preparing…' : 'Download Prep Doc'}
        </Button>
        <a
          href={reportLink}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ExternalLink className="h-3.5 w-3.5 text-[#15803D]" />
          Preview Candidate Link
        </a>
      </div>

      {/* Scores */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Overall Score</div>
          <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">
            {score === null ? 'Not assessed' : `${score}/100`}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">ATS Keyword Match</div>
          <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">
            {merged.atsMatchPct != null ? `${merged.atsMatchPct}%` : 'Not recorded'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">LinkedIn Score</div>
          <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">
            {linkedinScoreDisplay}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Bottleneck Phase</div>
          <div className="mt-1 text-sm font-semibold text-rose-600">
            {merged.bottleneckPhase || 'Not recorded'}
          </div>
        </div>
      </div>

      {/* Skills to verify — legacy audit view; hidden when V2 data is
          present because the V2 Review tab covers keyword alignment and
          truth issues without duplication. */}
      {!v2 && (
      <div className="rounded-lg border border-[#E2E8F0] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Skills to Verify
        </h3>
        {!hasSkillSignals ? (
          <p className="mt-2 text-xs text-slate-500">
            No missing or unproven skills flagged by the audit for this candidate.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
            {hurtingBullets.slice(0, 8).map((b, i) => (
              <li key={b.bulletId || b._id || i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                <span>
                  <strong>Bullet #{i + 1}{displayText(b.section) ? ` · ${displayText(b.section)}` : ''}:</strong>{' '}
                  {displayText(b.issue || b.status) || 'Flagged as hurting — claim needs proof.'}
                </span>
              </li>
            ))}
            {lowPhases.map((p, i) => (
              <li key={`phase-${i}`} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                <span>
                  <strong>{displayText(p, ['name','phase','label','title','shortName']) || `Phase ${i + 1}`}:</strong>{' '}
                  scored {formatNumber(displayNumber(p.score ?? p.value) ?? 0)} — below 50.
                </span>
              </li>
            ))}
            {discrepancies.slice(0, 5).map((d, i) => (
              <li key={`disc-${i}`} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                <span>
                  <strong>LinkedIn vs resume:</strong>{' '}
                  {typeof d === 'string'
                    ? d
                    : `${displayText(d.field) || 'Field'}: ${displayText(d.issue || d.description)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      )}

      {/* Bullet Audit & Override */}
      <div>
        <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <ListChecks className="h-3.5 w-3.5" />
          Bullet Audit &amp; Override
        </h3>
        {Array.isArray(bullets) && bullets.length > 0 ? (
          <div className="space-y-3">
            {bullets.map((b, idx) => {
              const isEditing = editingBulletIdx === idx;
              const before = displayText(
                b.originalText || b.original || b.before || b.bullet || b.raw || ''
              );
              const after = displayText(
                b.proposedRewrite ||
                b.correctedText ||
                b.rewrittenText ||
                b.rewritten ||
                b.after ||
                b.improved ||
                ''
              );
              const statusStr = displayText(b.status).toLowerCase();
              const isHelping =
                statusStr === 'pass' || statusStr === 'helping' || statusStr === 'strong';
              const anatomyObj =
                b.anatomy && typeof b.anatomy === 'object' ? b.anatomy : null;

              return (
                <div
                  key={b.bulletId || b._id || idx}
                  className="rounded-lg border border-[#E2E8F0] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-[11px] font-semibold text-slate-500">
                        #{idx + 1} {b.section ? `· ${b.section}` : ''}
                        {displayText(b.roleOrProject) ? ` · ${displayText(b.roleOrProject)}` : ''}
                      </span>
                      <Badge tone={isHelping ? 'emerald' : 'amber'}>
                        {isHelping ? 'Helping' : `Hurting (${displayText(b.status) || 'warn'})`}
                      </Badge>
                      {b.isOverriddenByAdmin && (
                        <Badge tone="emerald">Admin Override</Badge>
                      )}
                    </div>
                    {!isEditing && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingBulletIdx(idx);
                          setOverrideText(after || before);
                        }}
                      >
                        <Edit3 className="h-3 w-3" />
                        Override Bullet
                      </Button>
                    )}
                  </div>

                  {anatomyObj && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {['action', 'hardSkill', 'collaboration', 'metric', 'outcome'].map((k) => {
                        const present = Boolean(
                          anatomyObj[k] ?? anatomyObj[k.toLowerCase()]
                        );
                        return (
                          <Badge key={k} tone={present ? 'emerald' : 'neutral'}>
                            {k}: {present ? '✓' : '—'}
                          </Badge>
                        );
                      })}
                    </div>
                  )}

                  {before && (
                    <div className="mt-2 rounded bg-rose-50/70 px-3 py-2 text-xs text-rose-900">
                      <span className="font-semibold">Original: </span>
                      {before}
                    </div>
                  )}

                  {b.issue && (
                    <div className="mt-1.5 text-[11px] text-amber-700">
                      <span className="font-semibold">Diagnosis: </span>
                      {displayText(b.issue)}
                    </div>
                  )}

                  {isEditing ? (
                    <div className="mt-2 space-y-2">
                      <textarea
                        rows={3}
                        value={overrideText}
                        onChange={(e) => setOverrideText(e.target.value)}
                        className="w-full rounded-lg border border-[#15803D] p-2.5 text-xs text-[#0F172A] focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setEditingBulletIdx(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          disabled={savingBullet}
                          onClick={() => onSaveBullet(b, idx)}
                        >
                          <Save className="h-3 w-3" />
                          {savingBullet ? 'Saving…' : 'Save Override'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 rounded bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                      <span className="font-semibold">Rewritten: </span>
                      {after || '—'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
            No bullet-level audit items available for this candidate.
          </div>
        )}
      </div>

      {/* LinkedIn Studio */}
      <div className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          LinkedIn Studio
        </h3>
        {!v2Linkedin && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-[#E2E8F0] p-3.5">
            <div className="text-[11px] text-slate-500">LinkedIn Score (one score)</div>
            <div className="font-mono-num mt-1 text-lg font-semibold text-[#0F172A]">
              {linkedinScoreDisplay}
            </div>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-3.5">
            <div className="text-[11px] text-slate-500">Activity Tier</div>
            <div className="mt-1 text-xs font-semibold text-[#0F172A]">
              {renderText(
                linkedin.activitySignals?.recencyTier,
                linkedin.activitySignals?.isGhostProfile ? 'Ghost / Dormant' : 'Active'
              )}
            </div>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-3.5">
            <div className="text-[11px] text-slate-500">Profile URL</div>
            <div className="mt-1 truncate text-xs text-[#15803D]">
              {linkedin.url || merged.linkedinUrl ? (
                <a
                  href={linkedin.url || merged.linkedinUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:underline"
                >
                  {renderText(linkedin.url || merged.linkedinUrl)}
                </a>
              ) : (
                '—'
              )}
            </div>
          </div>
        </div>
        )}

        <div className="rounded-lg border border-[#E2E8F0] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Recommended / Role-First Headline
            </span>
            {v2Linkedin?.headlineHasOpenToWork === true && (
              <Badge tone="emerald">Open to Work ✓</Badge>
            )}
            {v2Linkedin?.headlineHasOpenToWork === false && (
              <Badge tone="rose">Missing “Open to Work”</Badge>
            )}
          </div>
          <p className="mt-1.5 text-sm font-medium whitespace-pre-wrap text-[#0F172A]">
            {renderText(
              v2Linkedin?.recommendedHeadline ||
                linkedin.recommendedHeadline ||
                linkedin.currentHeadline ||
                linkedin.headline,
              'No headline audit available.'
            )}
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            About / Summary Audit
          </div>
          <p className="mt-1.5 text-xs leading-relaxed whitespace-pre-wrap text-slate-700">
            {renderText(
              linkedin.aboutAudit || linkedin.summary,
              'No LinkedIn summary audit returned.'
            )}
          </p>
        </div>

        {discrepancies.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Resume vs LinkedIn Discrepancies
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-900">
              {discrepancies.map((d, i) => (
                <li key={i}>
                  {typeof d === 'string'
                    ? d
                    : `${displayText(d.field) || 'Field'}: ${displayText(d.issue || d.description) || 'Mismatch flagged'}`}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <UpdatedResumeSection
        merged={merged}
        updatedJson={updatedJson}
        originalJson={originalJson}
        downloading={downloading}
        onDocxDownload={onDocxDownload}
      />
    </div>
  );
}

/* Updated resume preview (same data as before, now inside Report & Resume) */
function UpdatedResumeSection({ merged, updatedJson, originalJson, downloading, onDocxDownload }) {
  const upd = updatedJson && typeof updatedJson === 'object' ? updatedJson : {};
  const cand = upd.candidate || upd.header || upd.contact || {};
  const summary = renderText(upd.summary || upd.professionalSummary || upd.executiveSummary, '');
  const experience = Array.isArray(upd.experience)
    ? upd.experience
    : Array.isArray(upd.workExperience)
      ? upd.workExperience
      : Array.isArray(upd.experiences)
        ? upd.experiences
        : [];
  const projects = Array.isArray(upd.projects) ? upd.projects : [];
  const rawSkills = upd.skills || upd.categorizedSkills || upd.technicalSkills;
  const education = Array.isArray(upd.education)
    ? upd.education
    : upd.education
      ? [upd.education]
      : [];
  const certifications = Array.isArray(upd.certifications) ? upd.certifications : [];

  const hasContent = Boolean(
    summary ||
      experience.length ||
      projects.length ||
      (Array.isArray(rawSkills) ? rawSkills.length : rawSkills && Object.keys(rawSkills).length) ||
      education.length ||
      certifications.length
  );

  const renderBulletItem = (b, bIdx) => {
    const isObj = b && typeof b === 'object';
    const text = isObj
      ? renderText(b.rewritten || b.text || b.bullet || b.description, '')
      : renderText(b, '');
    if (!text) return null;
    const metrics = isObj && Array.isArray(b.addedMetrics) ? b.addedMetrics.filter(Boolean) : [];
    const keywords = isObj && Array.isArray(b.addedKeywords) ? b.addedKeywords.filter(Boolean) : [];

    return (
      <li key={bIdx} className="space-y-1 text-xs leading-relaxed text-slate-700">
        <div className="flex items-start gap-2">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#15803D]" />
          <span>{(() => { let parts=[text]; metrics.forEach((m)=>{ const mm=displayText(m); if(!mm) return; parts=parts.flatMap((part)=>{ if(typeof part!=='string') return [part]; const i=part.toLowerCase().indexOf(mm.toLowerCase()); return i<0?[part]:[part.slice(0,i),<mark key={mm} className="rounded bg-amber-100 px-0.5 text-amber-900">{part.slice(i,i+mm.length)}</mark>,part.slice(i+mm.length)]; }); }); return parts; })()}</span>
        </div>
        {(metrics.length > 0 || keywords.length > 0) && (
          <div className="ml-3.5 flex flex-wrap gap-1.5">
            {keywords.map((kw, kIdx) => (
              <Badge key={`k-${kIdx}`} tone="emerald">+{displayText(kw)}</Badge>
            ))}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
        <div>
          <h3 className="text-xs font-semibold text-[#0F172A]">Updated Resume Preview</h3>
          <p className="text-[11px] text-slate-500">
            Verify <span className="font-medium text-amber-700">amber addedMetrics</span> and{' '}
            <span className="font-medium text-emerald-700">emerald addedKeywords</span> with the
            candidate on the 1:1 call.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => onDocxDownload('updated')}
          disabled={downloading === 'updated'}
        >
          <FileDown className="h-3.5 w-3.5" />
          {downloading === 'updated' ? 'Exporting…' : 'Download Updated .docx'}
        </Button>
      </div>

      {upd.sendReadyVerdict && (
        <div className={`rounded-lg border px-4 py-3 text-xs font-semibold ${upd.sendReadyVerdict.sendReady ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
          {displayText(upd.sendReadyVerdict.label) || 'Send-ready check'} · Rewrites {displayNumber(upd.sendReadyVerdict.rewritesApplied) ?? 0}/{displayNumber(upd.sendReadyVerdict.rewritesTotal) ?? 0} ({displayNumber(upd.sendReadyVerdict.rewritesPct) ?? 0}%) · Suggested metrics {displayNumber(upd.sendReadyVerdict.suggestedMetrics) ?? 0}
        </div>
      )}
      {!hasContent ? (
        <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-white p-8 text-center text-xs text-slate-500">
          Updated resume preview is not available yet for this candidate.
        </div>
      ) : (
        <div className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-2xs">
          {(cand.name || merged.name || cand.targetRole || merged.targetRole) && (
            <div className="border-b border-slate-100 pb-3">
              <div className="text-base font-bold text-[#0F172A]">
                {displayText(cand.name) || merged.name || merged.fullName}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                {(cand.title || cand.targetRole || merged.targetRole) && (
                  <span className="font-medium text-[#15803D]">
                    {displayText(cand.title || cand.targetRole) || merged.targetRole}
                  </span>
                )}
                {(displayText(cand.email) || merged.email) && <span>{displayText(cand.email) || merged.email}</span>}
                {(displayText(cand.phone) || merged.phone) && <span>{displayText(cand.phone) || merged.phone}</span>}
                {(displayText(cand.location) || displayText(merged.location)) && <span>{displayText(cand.location) || displayText(merged.location)}</span>}
                {(cand.linkedin || merged.linkedinUrl) && (
                  <a href={displayText(cand.linkedin || merged.linkedinUrl)} target="_blank" rel="noreferrer" className="text-[#15803D] hover:underline">LinkedIn</a>
                )}
                {cand.github && (
                  <a href={displayText(cand.github)} target="_blank" rel="noreferrer" className="text-[#15803D] hover:underline">GitHub</a>
                )}
              </div>
            </div>
          )}

          {summary && (
            <section>
              <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Professional Summary
              </h4>
              <p className="text-xs leading-relaxed text-slate-700">{summary}</p>
            </section>
          )}

          {experience.length > 0 && (
            <section className="space-y-3">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Work Experience
              </h4>
              <div className="space-y-4">
                {experience.map((exp, idx) => {
                  const expBullets = Array.isArray(exp.bullets)
                    ? exp.bullets
                    : Array.isArray(exp.responsibilities)
                      ? exp.responsibilities
                      : Array.isArray(exp.achievements)
                        ? exp.achievements
                        : [];
                  const dates =
                    displayText(exp.dates || exp.duration) ||
                    [displayText(exp.startDate), displayText(exp.endDate) || (exp.current ? 'Present' : '')]
                      .filter(Boolean)
                      .join(' – ');
                  return (
                    <div key={idx} className="rounded-lg border border-slate-100 bg-[#F8FAF9] p-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="text-xs font-semibold text-[#0F172A]">
                          {displayText(exp.title || exp.role) || 'Role'}
                          {(exp.company || exp.employer) && (
                            <span className="font-normal text-slate-600">
                              {' '}· {displayText(exp.company || exp.employer)}
                            </span>
                          )}
                        </div>
                        {dates && (
                          <span className="font-mono-num text-[11px] text-slate-500">{dates}</span>
                        )}
                      </div>
                      {displayText(exp.location) && (
                        <div className="mt-0.5 text-[11px] text-slate-400">{displayText(exp.location)}</div>
                      )}
                      {expBullets.length > 0 && (
                        <ul className="mt-2.5 space-y-2">
                          {expBullets.map((b, bIdx) => renderBulletItem(b, bIdx))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {projects.length > 0 && (
            <section className="space-y-2.5">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Projects
              </h4>
              <div className="space-y-3">
                {projects.map((proj, idx) => {
                  const pBullets = Array.isArray(proj.bullets) ? proj.bullets : [];
                  const tech = Array.isArray(proj.technologies || proj.techStack)
                    ? (proj.technologies || proj.techStack).join(', ')
                    : renderText(proj.technologies || proj.techStack, '');
                  return (
                    <div key={idx} className="rounded-lg border border-slate-100 bg-[#F8FAF9] p-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="text-xs font-semibold text-[#0F172A]">
                          {displayText(proj.name || proj.title) || `Project ${idx + 1}`}
                        </div>
                        {tech && <span className="text-[11px] text-slate-500">{tech}</span>}
                      </div>
                      {proj.description && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {renderText(proj.description)}
                        </p>
                      )}
                      {pBullets.length > 0 && (
                        <ul className="mt-2 space-y-1.5">
                          {pBullets.map((b, bIdx) => renderBulletItem(b, bIdx))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {rawSkills && (Array.isArray(rawSkills) ? rawSkills.length > 0 : Object.keys(rawSkills).length > 0) && (
            <section className="space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Categorized Skills
              </h4>
              {Array.isArray(rawSkills) ? (
                rawSkills.every((s) => s && typeof s === 'object' && (s.category || s.group || s.name)) ? (
                  <div className="space-y-2">
                    {rawSkills.map((grp, idx) => {
                      const items = Array.isArray(grp.items || grp.skills)
                        ? grp.items || grp.skills
                        : [grp.name || grp.skill].filter(Boolean);
                      return (
                        <div key={idx} className="flex flex-wrap items-center gap-1.5 text-xs">
                          {(grp.category || grp.group) && (
                            <span className="mr-1 font-semibold text-slate-700">
                              {displayText(grp.category || grp.group)}:
                            </span>
                          )}
                          {items.map((sk, sIdx) => (
                            <Badge key={sIdx} tone="neutral">{renderText(sk)}</Badge>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {rawSkills.map((sk, idx) => (
                      <Badge key={idx} tone="neutral">{renderText(sk)}</Badge>
                    ))}
                  </div>
                )
              ) : (
                <div className="space-y-2">
                  {Object.entries(rawSkills).map(([cat, list]) => (
                    <div key={cat} className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="mr-1 font-semibold text-slate-700">{cat}:</span>
                      {(Array.isArray(list) ? list : displayText(list).split(',')).map((sk, idx) => (
                        <Badge key={idx} tone="neutral">{displayText(sk).trim()}</Badge>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {(education.length > 0 || certifications.length > 0) && (
            <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              {education.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Education
                  </h4>
                  <div className="space-y-2">
                    {education.map((edu, idx) => (
                      <div key={idx} className="text-xs">
                        <div className="font-semibold text-[#0F172A]">
                          {displayText(edu.degree || edu.program || edu.title || edu.name || edu.institution)}
                        </div>
                        <div className="text-slate-600">
                          {[edu.institution || edu.school || edu.university || edu.college, edu.field || edu.major, edu.graduationYear || edu.year || edu.dates || edu.date, edu.location]
                            .map((v) => displayText(v)).filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {certifications.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Certifications
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {certifications.map((cert, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                        <span>
                          {typeof cert === 'string'
                            ? cert
                            : [cert.name || cert.title, cert.issuer, cert.year].map((v) => displayText(v)).filter(Boolean).join(' · ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      <details className="rounded-lg border border-[#E2E8F0] bg-white">
        <summary className="cursor-pointer px-4 py-2 text-xs font-semibold text-slate-600 select-none hover:bg-slate-50">
          View Raw JSON
        </summary>
        <pre className="font-mono-num max-h-[360px] overflow-auto border-t border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] leading-relaxed text-slate-700">
          {JSON.stringify(
            { updatedResumeJson: updatedJson, originalResumeJson: originalJson },
            null,
            2
          )}
        </pre>
      </details>
    </div>
  );
}

/* ---------------- Tab 3: AI Cost & Run ---------------- */
function CostTab({
  isOrOnly,
  displayedTotal,
  displayedEstimated,
  totalUsd,
  orCost,
  apifyCost,
  apifyEstimateUsd,
  costStages,
  totalTokens,
  hasBreakdown,
  scoreHistory,
  userId,
}) {
  const stagesSum = costStages.reduce((s, st) => s + (Number(st.cost) || 0), 0);
  const orStagesSum = costStages
    .filter((st) => st.key !== 'apify')
    .reduce((s, st) => s + (Number(st.cost) || 0), 0);
  const shownSum = isOrOnly
    ? orStagesSum
    : stagesSum + (apifyEstimateUsd || 0);
  const hasAnyCost = displayedTotal > 0 || stagesSum > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Per-Stage AI Cost
        </h3>
        <CostModeToggle />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">
            Run Total ({isOrOnly ? 'OpenRouter only' : 'All cost'})
            {displayedEstimated ? ' — incl. Apify estimate' : ''}
          </div>
          <div className="font-mono-num mt-1 text-lg font-semibold text-[#0F172A]">
            {displayedEstimated ? '~' : ''}
            {formatCostUsd(displayedTotal)}
          </div>
          <div className="font-mono-num text-[11px] text-slate-500">
            {formatCostInr(displayedTotal)}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">OpenRouter Cost</div>
          <div className="font-mono-num mt-1 text-lg font-semibold text-[#0F172A]">
            {formatCostUsd(orCost)}
          </div>
          <div className="font-mono-num text-[11px] text-slate-500">{formatCostInr(orCost)}</div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">
            {apifyEstimateUsd > 0
              ? 'Apify Cost (estimate — actual not returned)'
              : 'Apify Cost (actual)'}
          </div>
          <div className="font-mono-num mt-1 text-lg font-semibold text-[#0F172A]">
            {apifyEstimateUsd > 0 ? '~' : ''}
            {formatCostUsd(apifyCost + (apifyEstimateUsd || 0))}
          </div>
          <div className="font-mono-num text-[11px] text-slate-500">
            {formatCostInr(apifyCost + (apifyEstimateUsd || 0))}
            {apifyEstimateUsd > 0 && apifyCost > 0
              ? ` · actual ${formatCostUsd(apifyCost)} + estimate`
              : ''}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Total Tokens</div>
          <div className="font-mono-num mt-1 text-lg font-semibold text-[#0F172A]">
            {totalTokens != null ? formatNumber(totalTokens) : '—'}
          </div>
          <div className="text-[11px] text-slate-500">
            {totalTokens == null ? 'Not returned by API' : 'As returned by API'}
          </div>
        </div>
      </div>

      {!hasBreakdown && !hasAnyCost ? (
        <div className="rounded-lg border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
          No cost breakdown returned for this run.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Stage</th>
                <th className="font-mono-num px-3.5 py-2.5 text-right">Calls</th>
                <th className="font-mono-num px-3.5 py-2.5 text-right">Tokens</th>
                <th className="font-mono-num px-3.5 py-2.5 text-right">Cost (USD)</th>
                <th className="font-mono-num px-3.5 py-2.5 text-right">Cost (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {costStages.map((st) => {
                const excluded = isOrOnly && st.key === 'apify';
                return (
                  <tr key={st.key} className={excluded ? 'text-slate-400' : ''}>
                    <td className="px-3.5 py-2.5 font-medium text-[#0F172A]">
                      {st.label}
                      {st.key === 'apify' && apifyEstimateUsd > 0 && (
                        <span className="ml-2 text-[11px] font-normal text-amber-600">
                          estimate — actual charge not returned
                        </span>
                      )}
                      {excluded && (
                        <span className="ml-2 text-[11px] font-normal text-slate-400">
                          excluded in OpenRouter-only mode
                        </span>
                      )}
                      {!st.present && (
                        <span className="ml-2 text-[11px] font-normal text-slate-400">
                          not returned
                        </span>
                      )}
                    </td>
                    <td className="font-mono-num px-3.5 py-2.5 text-right">
                      {st.calls != null ? formatNumber(st.calls) : '—'}
                    </td>
                    <td className="font-mono-num px-3.5 py-2.5 text-right">
                      {st.tokens != null ? formatNumber(st.tokens) : '—'}
                    </td>
                    <td className="font-mono-num px-3.5 py-2.5 text-right">
                      {st.key === 'apify' && apifyEstimateUsd > 0 ? '~' : ''}
                      {formatCostUsd(
                        st.cost + (st.key === 'apify' ? apifyEstimateUsd || 0 : 0)
                      )}
                    </td>
                    <td className="font-mono-num px-3.5 py-2.5 text-right">
                      {formatCostInr(
                        st.cost + (st.key === 'apify' ? apifyEstimateUsd || 0 : 0)
                      )}
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-[#F8FAFC] font-semibold text-[#0F172A]">
                <td className="px-3.5 py-2.5">Stages sum ({isOrOnly ? 'OpenRouter only' : 'All cost'})</td>
                <td className="font-mono-num px-3.5 py-2.5 text-right">
                  {costStages.some((st) => st.calls != null)
                    ? formatNumber(costStages.reduce((sum, st) => sum + (st.calls || 0), 0))
                    : '—'}
                </td>
                <td className="font-mono-num px-3.5 py-2.5 text-right">
                  {totalTokens != null ? formatNumber(totalTokens) : '—'}
                </td>
                <td className="font-mono-num px-3.5 py-2.5 text-right">
                  {formatCostUsd(shownSum)}
                </td>
                <td className="font-mono-num px-3.5 py-2.5 text-right">
                  {formatCostInr(shownSum)}
                </td>
              </tr>
              <tr className="font-semibold text-[#0F172A]">
                <td className="px-3.5 py-2.5">
                  Run total ({isOrOnly ? 'OpenRouter only' : 'All cost'}
                  {displayedEstimated ? ', incl. Apify estimate' : ''})
                </td>
                <td className="px-3.5 py-2.5 text-right">—</td>
                <td className="px-3.5 py-2.5 text-right">—</td>
                <td className="font-mono-num px-3.5 py-2.5 text-right">
                  {formatCostUsd(displayedTotal)}
                </td>
                <td className="font-mono-num px-3.5 py-2.5 text-right">
                  {formatCostInr(displayedTotal)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {hasBreakdown && totalUsd > 0 && Math.abs(shownSum - displayedTotal) > 0.000001 && (
        <p className="text-[11px] text-slate-500">
          Stages sum and run total differ — both shown as returned by the API.
        </p>
      )}

      {/* Repeat Assessment Runs */}
      {Array.isArray(scoreHistory) && scoreHistory.length > 1 && (
        <div>
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Repeat Assessment Runs
          </h3>
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 text-[11px]">
            {scoreHistory.map((run, i) => {
              const prev =
                i > 0 ? Number(scoreHistory[i - 1].score ?? 0) : null;
              const curr = Number(run.score ?? 0);
              const delta = prev !== null ? curr - prev : null;
              return (
                <React.Fragment key={run.runId || run._id || i}>
                  {i > 0 && <span className="text-slate-400">→</span>}
                  <a
                    href={normalizeReportUrl(
                      run.reportUrl,
                      getCandidateAppBaseUrl(),
                      run.userId || userId,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono-num inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 font-semibold text-[#0F172A] shadow-2xs hover:text-[#15803D]"
                    title={formatDate(run.createdAt || run.date)}
                  >
                    <span>{curr}</span>
                    {delta !== null && (
                      <span className={delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                        ({delta >= 0 ? `+${delta}` : delta} pts)
                      </span>
                    )}
                    <span className="font-normal text-slate-400">
                      {formatDate(run.createdAt || run.date)}
                    </span>
                  </a>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Tab 4: CRM Notes & Follow-Up ---------------- */
function CrmTab({
  merged,
  score,
  stage,
  setStage,
  followUpDate,
  setFollowUpDate,
  callNotes,
  setCallNotes,
  savingCrm,
  crmSavedMsg,
  onSaveCrm,
  onToggleCallBooked,
  copiedOpener,
  setCopiedOpener,
  toast,
  onShowDelivery,
  reportLink,
  posthogUrl,
  deletingLead,
  setDeletingLead,
  setError,
  userId,
  onUpdated,
  onClose,
}) {
  const candName = merged.name || merged.fullName || 'there';
  const roleName = merged.targetRole || 'your target role';
  const phaseNote = merged.bottleneckPhase
    ? ` Your main friction is ${merged.bottleneckPhase}.`
    : '';
  const openerText = `Hi ${candName}, I reviewed your Crafture Career GPS report for ${roleName}${score === null ? '' : ` (Score: ${score}/100)`}.${phaseNote} Are you free for a quick 10-min walkthrough? Your full report unlocks free after booking, and we then send your free ATS resume + prep doc.`;
  const waUrl = normalizeWhatsAppUrl(merged.phone || merged.whatsapp, openerText);

  return (
    <div className="space-y-4">
      {/* Status & notes */}
      <div className="grid gap-2.5 rounded-lg border border-[#E2E8F0] bg-white p-3 sm:grid-cols-12">
        <div className="sm:col-span-3">
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Pipeline Stage
          </label>
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            className="h-8 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAF9] px-2 text-xs text-[#0F172A] focus:border-[#15803D] focus:bg-white focus:outline-none"
          >
            <option value="new">New</option>
            <option value="scheduled">Call Booked</option>
            <option value="follow_up">Follow-Up</option>
            <option value="unlocked">Unlocked</option>
            <option value="converted">Converted</option>
            <option value="lost">Lost</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Follow-Up Date
          </label>
          <input
            type="date"
            value={followUpDate}
            onChange={(e) => setFollowUpDate(e.target.value)}
            className="font-mono-num h-8 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAF9] px-2 text-xs text-[#0F172A] focus:border-[#15803D] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Call Notes
          </label>
          <input
            type="text"
            value={callNotes}
            onChange={(e) => setCallNotes(e.target.value)}
            placeholder="Key takeaways, objections, next steps…"
            className="h-8 w-full rounded-md border border-[#E2E8F0] bg-[#F8FAF9] px-2.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#15803D] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex items-end sm:col-span-2">
          <Button type="button" size="sm" className="h-8 w-full" onClick={onSaveCrm} disabled={savingCrm}>
            <Save className="h-3 w-3" />
            {savingCrm ? 'Saving…' : crmSavedMsg || 'Save'}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onToggleCallBooked}>
          <PhoneCall className="h-3.5 w-3.5" />
          {merged.callBooked ? 'Call Booked ✓' : 'Mark Call Booked'}
        </Button>
        <a
          href={reportLink}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ExternalLink className="h-3.5 w-3.5 text-[#15803D]" />
          Preview Candidate Link
        </a>
        {posthogUrl && (
          <a
            href={`${String(posthogUrl).replace(/\/+$/, '')}/persons?search=${encodeURIComponent(
              merged.email || merged.name || ''
            )}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#10B981]" />
            Watch Session Replay
          </a>
        )}
      </div>

      {/* WhatsApp opener */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-100 bg-emerald-50/40 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
            <MessageSquare className="h-3 w-3" />
            Quick Call / WhatsApp Opener
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-700" title={openerText}>
            {openerText}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={async () => {
              await navigator.clipboard.writeText(openerText);
              setCopiedOpener(true);
              toast.success('WhatsApp outreach opener copied to clipboard!', 'Copied');
              setTimeout(() => setCopiedOpener(false), 1800);
            }}
          >
            {copiedOpener ? (
              <>
                <Check className="h-3 w-3 text-[#10B981]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy
              </>
            )}
          </Button>
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#10B981] px-2.5 text-xs font-medium text-white hover:bg-[#059669]"
            >
              <ExternalLink className="h-3 w-3" />
              WhatsApp
            </a>
          )}
        </div>
      </div>

      {/* Delivery */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
        <div>
          <h3 className="text-xs font-semibold text-[#0F172A]">Deliver Report &amp; Resume</h3>
          <p className="text-[11px] text-slate-500">
            Flow: 50% teaser → full report unlocks free after WhatsApp/call
            booking. The candidate never downloads the rewritten resume —
            admin sends the free ATS resume + prep doc after booking, by
            email / WhatsApp.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onShowDelivery}>
          <Send className="h-3.5 w-3.5" />
          Send Full Report + Resume
        </Button>
      </div>

      {/* Danger zone */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50/50 px-4 py-3">
        <div>
          <h3 className="text-xs font-semibold text-rose-800">Delete Lead</h3>
          <p className="text-[11px] text-rose-700/80">Permanently removes this candidate.</p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={deletingLead}
          onClick={async () => {
            if (!window.confirm(`Permanently delete ${merged.name || merged.email}?`)) return;
            setDeletingLead(true);
            try {
              await api.deleteLead(userId);
              onUpdated?.();
              onClose?.();
            } catch (err) {
              setError(err.message || 'Failed to delete lead.');
              setDeletingLead(false);
            }
          }}
        >
          <Trash2 className="h-3.5 w-3.5 text-rose-500" />
          {deletingLead ? 'Deleting…' : 'Delete Lead'}
        </Button>
      </div>
    </div>
  );
}
