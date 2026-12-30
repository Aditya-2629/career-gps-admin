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
} from 'lucide-react';
import { api } from '../../lib/api';
import { safeHref } from '../../lib/safeHref'; // Round28 candidate-controlled href scheme guard
import { chartNumber } from '../../lib/chartNumbers'; // Round60 array cost/score fake nahi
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
import AccessSourceBadge, { isLeadHeld } from './AccessSourceBadge';
import { useCostMode, CostModeToggle, COST_MODES } from '../../lib/costMode';
import {
  resolveLedgerCost,
  formatLedgerPair,
  formatLedgerInr,
  formatLedgerUsd,
} from '../../lib/ledgerCost';
import { downloadQuestionnairePdf } from '../../lib/exportQuestionnairePdf';
import { flattenQuestionnaire } from '../../lib/questionnaireFlatten'; // Round81 nested dossier flatten

// Round63: array naam/email/stage/date String()/React-render se asal fake
const s63=(v)=>typeof v==='string'?v:'';
const TABS = [
  { id: 'profile', label: 'Profile & Funnel', icon: User },
  { id: 'report', label: 'Report & Resume', icon: FileText },
  { id: 'cost', label: 'AI Cost & Run', icon: Coins },
  { id: 'crm', label: 'CRM Notes & Follow-Up', icon: MessageSquare },
];

/* Adaptive cost formatting: a real stage cost must never render as $0.0000
   (or ₹0.00) just because it is smaller than the display precision. */
function formatCostUsd(v) {
  const n = chartNumber(v);
  if (!Number.isFinite(n) || n <= 0) return '$0.00';
  if (n < 0.0001) {
    const s = n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
    return `$${s}`;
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

function toScoreNum(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'boolean') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function resolveCanonicalScore(lead, dossier, merged) {
  const candidates = [
    merged?.overallScore,
    merged?.healthScore,
    dossier?.overallScore,
    dossier?.healthScore,
    dossier?.report?.overallScore,
    dossier?.report?.healthScore,
    dossier?.report?.score,
    dossier?.diagnosis?.overallScore,
    dossier?.diagnosis?.healthScore,
    dossier?.diagnosis?.score,
    dossier?.telemetry?.overallScore,
    dossier?.telemetry?.healthScore,
    dossier?.resumeAudit?.overallScore,
    dossier?.resumeAudit?.atsScore,
    merged?.atsScore,
    merged?.resumeScore,
    merged?.score,
    lead?.overallScore,
    lead?.healthScore,
    lead?.atsScore,
    lead?.resumeScore,
    lead?.score,
  ];
  for (const c of candidates) {
    const n = toScoreNum(c);
    if (n !== null && n > 0) {
      return Math.round(n <= 1 ? n * 100 : Math.min(100, n));
    }
  }
  for (const c of candidates) {
    if (toScoreNum(c) === 0) return 0;
  }
  return null;
}

export function isPhoneSkipped(lead, dossier, qa) {
  return Boolean(
    lead?.phoneSkipped === true ||
      lead?.answers?.phoneSkipped === true ||
      lead?.user_answers?.phoneSkipped === true ||
      lead?.canonicalIdentity?.phoneSkipped === true ||
      lead?.aiReport?.user_answers?.phoneSkipped === true ||
      lead?.aiReport?.canonicalIdentity?.phoneSkipped === true ||
      dossier?.phoneSkipped === true ||
      dossier?.lead?.phoneSkipped === true ||
      dossier?.lead?.canonicalIdentity?.phoneSkipped === true ||
      dossier?.questionnaireInputs?.phoneSkipped === true ||
      dossier?.questionnaireAnswers?.phoneSkipped === true ||
      dossier?.questionnaireAnswers?.rawAnswers?.phoneSkipped === true ||
      dossier?.questionnaireAnswers?.setupAndProfile?.phoneSkipped === true ||
      qa?.phoneSkipped === true ||
      qa?.rawAnswers?.phoneSkipped === true ||
      qa?.setupAndProfile?.phoneSkipped === true ||
      String(
        lead?.phoneStatus ||
          dossier?.phoneStatus ||
          dossier?.lead?.phoneStatus ||
          qa?.phoneStatus ||
          ''
      )
        .toLowerCase()
        .trim() === 'skipped'
  );
}

const GENERIC_LOCATIONS = new Set([
  'specific metro',
  'metro',
  'any',
  'any location',
  'remote / any',
  'unknown',
  'n/a',
  'na',
  'not provided',
]);

function resolveCanonicalLocation(...vals) {
  for (const v of vals) {
    if (typeof v !== 'string') continue;
    const t = v.trim();
    if (!t) continue;
    if (!GENERIC_LOCATIONS.has(t.toLowerCase())) return t;
  }
  for (const v of vals) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

function formatExperienceDisplay(val, unit = 'yrs') {
  if (val === null || val === undefined) return '—';
  const raw = String(val).trim();
  if (!raw) return '—';
  const deduped = raw
    .replace(/\b(yrs?|years?|yoe)\s+\1\b/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (/\b(yrs?|years?|yoe)\b/i.test(deduped)) return deduped;
  return `${deduped} ${unit}`;
}

function renderText(val, fallback = '') {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) return fallback; // Round60 array text asal nahi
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
    try {
      return JSON.stringify(val, null, 2);
    } catch {
      return fallback;
    }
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
  if (v === undefined || v === null) return { cost: 0, tokens: null, present: false };
  if (typeof v === 'number' || typeof v === 'string') {
    return { cost: chartNumber(v), tokens: null, present: true };
  }
  if (typeof v === 'object') {
    const prompt = chartNumber(v.promptTokens);
    const completion = chartNumber(v.completionTokens);
    const tokens = v.tokens ?? v.totalTokens ?? (prompt + completion || null);
    return {
      cost: chartNumber(v.costUsd ?? v.cost ?? v.amount),
      tokens: tokens != null && chartNumber(tokens) > 0 ? chartNumber(tokens) : null,
      present: true,
    };
  }
  return { cost: 0, tokens: null, present: false };
}

export default function CandidateDossierDrawer({ lead, onClose, onUpdated }) {
  const leadId = lead?._id || lead?.id;
  const userId = lead?.userId || lead?.user?._id || leadId;

  const [activeTab, setActiveTab] = useState('profile');
  const [dossier, setDossier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const toast = useToast();
  const costMode = useCostMode();
  const isOrOnly = costMode === COST_MODES.OPENROUTER;

  const [unlocking, setUnlocking] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [showDelivery, setShowDelivery] = useState(false);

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
      setStage(s63(l.leadStage) || s63(l.pipelineStage) || 'new');
      setFollowUpDate(
        s63(l.followUpDate) ? s63(l.followUpDate).slice(0, 10) : ''
      );
      setCallNotes(s63(l.leadNotes) || s63(l.callNotes));
      const skipPh = isPhoneSkipped(l, data, data?.questionnaireAnswers);
      setContactForm({
        name: s63(l.candidateName) || s63(l.name),
        email: s63(l.email),
        phone: skipPh ? '' : (s63(l.phone) || s63(l.whatsapp)),
        targetRole: s63(l.targetRole),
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
  // Round77: array unlock Boolean() se unlocked fake tha — ===true hi.
  const isUnlocked =
    merged.reportUnlocked === true ||
    merged.isUnlocked === true ||
    merged.unlocked === true ||
    merged.accessStatus === 'unlocked' ||
    merged.accessLevel === 'full';
  const score = resolveCanonicalScore(lead, dossier, merged);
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
  // Round81: backend nested questionnaireAnswers + flat
  // questionnaireInputs (screens90d…) bhejta hai; ProfileTab flat
  // padhta hai — dono ko ek flat map mein merge karo, warna
  // visa/funnel bhara hua bhi khali dikhta tha.
  const questionnaireAnswers = flattenQuestionnaire(
    dossier?.questionnaireAnswers,
    dossier?.questionnaireInputs,
    dossier?.lead?.answers,
    merged?.questionnaireAnswers,
    merged?.answers,
  );
  const phoneSkipped = isPhoneSkipped(merged, dossier, questionnaireAnswers);
  const userYoeRaw =
    questionnaireAnswers?.yoe ??
    questionnaireAnswers?.yearsOfExperience ??
    questionnaireAnswers?.experience ??
    questionnaireAnswers?.userYoe ??
    merged?.yoe;
  const headerCurrentRole =
    s63(dossier?.resumeProfile?.currentRole) ||
    s63(dossier?.originalResume?.currentRole) ||
    s63(dossier?.originalResumeJson?.currentRole) ||
    s63(dossier?.originalResumeJson?.contact?.title) ||
    s63(merged.currentRole) ||
    s63(merged.jobTitle);
  const headerTargetGoal =
    s63(questionnaireAnswers?.targetRole) ||
    s63(questionnaireAnswers?.targetGoal) ||
    s63(merged.targetRole) ||
    s63(merged.targetGoal);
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
  const ledger = resolveLedgerCost(merged, dossier);
  const totalUsd = ledger.costUsd ?? 0;
  const apifyCost = ledger.apifyCostUsd ?? 0;
  const orCost = ledger.costUsd ?? 0;
  const displayedTotal = ledger.costUsd ?? 0;
  const costStages = Array.isArray(costBreakdown)
    ? (() => {
        const seenIds = new Set();
        const deduped = [];
        costBreakdown.forEach((s, i) => {
          const entryId = s?.requestId || s?.callId || s?._id || s?.id;
          if (entryId) {
            const idStr = String(entryId);
            if (seenIds.has(idStr)) return;
            seenIds.add(idStr);
          }
          const stageName = s63(s?.stage) || s63(s?.name) || `Stage ${i + 1}`;
          deduped.push({
            key: entryId ? `${stageName}:${entryId}` : `${stageName}_${i + 1}`,
            label: stageName,
            ...asStageCost(s),
          });
        });
        return deduped;
      })()
    : COST_STAGES.map((def) => ({
        key: def.key,
        label: def.label,
        ...asStageCost(stageEntry(costBreakdown, def.keys)),
      }));
  const tokenUsage = dossier?.tokenUsage || dossier?.tokens || merged.tokenUsage || null;
  const totalTokens =
    chartNumber(tokenUsage?.totalTokens ?? tokenUsage?.total) ||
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
      const current = (merged?.callBooked ?? merged?.isCallBooked) === true; // Round77 array booked fake nahi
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

  async function handleInputsPdfDownload() {
    try {
      downloadQuestionnairePdf({ ...dossier, lead: merged, questionnaireAnswers });
      toast.success('Candidate Inputs PDF downloaded!', 'PDF Exported');
    } catch (err) {
      setError(err.message || 'Failed to download Inputs PDF.');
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

  const candidateAppBase = (
    import.meta.env.VITE_CANDIDATE_APP_URL || 'http://localhost:5173'
  ).replace(/\/+$/, '');
  const reportLink = `${candidateAppBase}/report?userId=${encodeURIComponent(userId)}`;
  // Signed preview token mint karke kholo — bare userId link candidate
  // domain ke stale token/store se fully-unlocked ko bhi locked dikhata tha.
  const openPreview = async () => {
    const win = window.open('', '_blank');
    try {
      const r = await api.createPreviewLink(userId);
      const url = `${reportLink}&previewToken=${encodeURIComponent(r.previewToken)}`;
      if (win) win.location.href = url; else window.open(url, '_blank', 'noreferrer');
    } catch (e) { if (win) win.close(); setError?.(e.message || 'Preview link failed'); }
  };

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
                  <Badge tone={getScoreTone(score ?? 0)}>
                    <span className="font-mono-num">
                      Score: {score !== null ? `${score}/100` : '—'}
                    </span>
                  </Badge>
                  <Badge tone={isUnlocked ? 'emerald' : 'amber'} className="gap-1 py-0.5">
                    {isUnlocked ? (
                      <Unlock className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Lock className="h-3 w-3 text-amber-600" />
                    )}
                    <span>{isUnlocked ? 'Full Unlocked' : '50% Teaser'}</span>
                  </Badge>
                  {(merged.resumeHeld === true || dossier?.v2?.shipGate?.resumeHeld === true) ? (
                    <Badge tone="rose">Resume/prep held — safety flag (report ships)</Badge>
                  ) : (merged.needsAdminReview === true || dossier?.v2?.needsAdminReview === true) ? (
                    <Badge tone="amber">Needs review — delivery allowed</Badge>
                  ) : null}
                  {(merged.reportStale === true || dossier?.v2?.reportStale === true) && (
                    <Badge tone="sky">New report being made — this is the previous report</Badge>
                  )}
                  <Badge tone="neutral">
                    <span className="font-mono-num">
                      AI Cost (Ledger):{' '}
                      {ledger.hasLedger
                        ? formatLedgerPair(ledger.costInr, ledger.costUsd)
                        : 'Unavailable'}
                    </span>
                  </Badge>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>{merged.email || 'No email'}</span>
                  <span className="font-mono-num">
                    {phoneSkipped
                      ? 'Phone: Skipped by candidate'
                      : merged.phone || merged.whatsapp || 'No phone'}
                  </span>
                  {headerCurrentRole && (
                    <span>
                      Current Role:{' '}
                      <strong className="text-slate-700">{headerCurrentRole}</strong>
                    </span>
                  )}
                  <span>
                    Target Goal:{' '}
                    <strong className="text-slate-700">{headerTargetGoal || '—'}</strong>
                  </span>
                  {userYoeRaw != null && String(userYoeRaw).trim() !== '' && (
                    <span className="font-mono-num">
                      {formatExperienceDisplay(userYoeRaw, 'YOE')}
                    </span>
                  )}
                  <span className="font-mono-num">Created {formatDate(merged.createdAt)}</span>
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
                {activeTab === 'profile' && (
                  <ProfileTab
                    merged={merged}
                    dossier={dossier}
                    score={score}
                    phoneSkipped={phoneSkipped}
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
                    loading={loading}
                    toast={toast}
                  />
                )}

                {activeTab === 'report' && (
                  <ReportTab
                    merged={merged}
                    dossier={dossier}
                    phoneSkipped={phoneSkipped}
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
                    editingBulletIdx={editingBulletIdx}
                    setEditingBulletIdx={setEditingBulletIdx}
                    overrideText={overrideText}
                    setOverrideText={setOverrideText}
                    savingBullet={savingBullet}
                    onSaveBullet={handleSaveBullet}
                    onOpenPreview={openPreview}
                  />
                )}

                {activeTab === 'cost' && (
                  <CostTab
                    ledger={ledger}
                    isOrOnly={isOrOnly}
                    displayedTotal={displayedTotal}
                    totalUsd={totalUsd}
                    orCost={orCost}
                    apifyCost={apifyCost}
                    costStages={costStages}
                    totalTokens={totalTokens}
                    hasBreakdown={Boolean(costBreakdown && typeof costBreakdown === 'object' && !Array.isArray(costBreakdown))} // Round78
                    scoreHistory={dossier?.scoreHistory}
                    userId={userId}
                    dossier={dossier}
                    merged={merged}
                  />
                )}

                {activeTab === 'crm' && (
                  <CrmTab
                    merged={merged}
                    phoneSkipped={phoneSkipped}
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
                    onOpenPreview={openPreview}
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
            candidate={merged}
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
  dossier,
  score,
  phoneSkipped,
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
  loading,
  toast,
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
      return val.filter((v) => typeof v === 'string').map((v) => v.trim()).filter(Boolean);
    }
    if (typeof val === 'string' && val.trim()) {
      return val.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
    }
    return [];
  };

  const renderVal = (val) =>
    (typeof val === 'string' || (typeof val === 'number' && Number.isFinite(val))) && String(val).trim() !== '' ? (
      <span className="text-[#0F172A]">{String(val)}</span>
    ) : (
      <span className="italic text-slate-400">Not provided</span>
    );

  const fullName = pick('fullName', 'name') ?? merged.name ?? merged.fullName;
  const email = pick('email') ?? merged.email;
  const phone = phoneSkipped
    ? null
    : pick('phone', 'whatsapp') ?? merged.phone ?? merged.whatsapp;
  const currentRole =
    s63(dossier?.resumeProfile?.currentRole) ||
    s63(dossier?.originalResume?.currentRole) ||
    s63(dossier?.originalResumeJson?.currentRole) ||
    s63(dossier?.originalResumeJson?.contact?.title) ||
    s63(merged.currentRole) ||
    s63(merged.jobTitle) ||
    pick('currentRole', 'jobTitle');
  const targetGoal =
    pick('targetRole', 'targetGoal', 'desiredRole', 'goalRole') ??
    merged.targetRole ??
    merged.targetGoal;
  const expVal =
    pick('yoe', 'yearsOfExperience', 'experience', 'userYoe') ?? merged.yoe;
  const locationVal = resolveCanonicalLocation(
    pick('location', 'city', 'preferredCity', 'currentCity', 'country'),
    dossier?.lead?.location,
    merged.location,
    dossier?.resumeProfile?.location,
    dossier?.originalResumeJson?.contact?.location
  );
  const visaVal =
    pick('visaStatus', 'visa', 'workAuth', 'workAuthorization') ?? merged.visaStatus;
  const rawLinkedin =
    pick('linkedinUrl', 'linkedin', 'linkedinProfile') ?? merged.linkedinUrl;
  // Round28: raw candidate LinkedIn seedha href tha — javascript: scheme
  // admin origin par click-XSS (token localStorage). safeHref dead-link
  // '#' de to link hi hide (text bhi nahi, PDF Round26 jaisa).
  const linkedinHref = s63(rawLinkedin) && safeHref(s63(rawLinkedin)) !== '#'
    ? safeHref(s63(rawLinkedin))
    : '';

  const jdMatchVal = pick('jdMatchPct', 'targetedMatchPct', 'jdMatch', 'jdMatchPercentage', 'jdAlignment');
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
    { label: 'AI / Video Screens', val: pick('aiInterviews', 'aiVideoScreens', 'videoScreens', 'aiScreens') },
    { label: 'Live Technicals', val: pick('technicalRounds', 'liveTechnicals', 'techRounds') },
    { label: 'Final Rounds', val: pick('finalRounds', 'finals', 'onsiteRounds') },
    { label: 'Offers', val: pick('offers', 'offersCount', 'offersReceived') },
    { label: 'Offer / Joining Status', val: pick('offerStatus', 'joiningStatus') },
  ];

  const biggestChallengeVal = pick('biggestChallenge', 'challenge', 'primaryChallenge');
  const alreadyTriedPills = toPills(
    pick('alreadyTried', 'whatTried', 'pastAttempts', 'triedSolutions')
  );
  const frustrationVal = pick('mainFrustration', 'frustration', 'notes', 'additionalNotes');
  const dropOffVal =
    pick(
      'dropOffStage',
      'selfReportedDropOff',
      'dropoffStage',
      'dropOff',
      'dropoff',
      'bottleneckStage',
      'stuckStage',
      'primaryDropOff',
      'funnelDropOff',
      'biggestDropOff',
      'whereStuck'
    ) ??
    dossier?.triage?.dropOffStage ??
    dossier?.triage?.selfReportedDropOff ??
    dossier?.telemetry?.triage?.dropOffStage ??
    dossier?.diagnosis?.dropOffStage ??
    merged.dropOffStage ??
    merged.selfReportedDropOff ??
    null;

  const triageObj =
    dossier?.triage ||
    dossier?.telemetry?.triage ||
    dossier?.adminTriage ||
    merged?.triage ||
    merged?.adminTriage ||
    null;
  const triageStatus = summarizeAuditStatus(triageObj);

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
            {score !== null ? `${score}/100` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Bottleneck Phase</div>
          <div className="mt-1 text-sm font-semibold text-rose-600">
            {merged.bottleneckPhase || '—'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5" title="Overall ATS Score (distinct from candidate JD Keyword Match)">
          <div className="text-[11px] text-slate-500">Overall ATS Score</div>
          <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">
            {merged.atsMatchPct != null ? `${merged.atsMatchPct}%` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Experience Tier</div>
          <div className="mt-1 text-sm font-semibold text-[#0F172A]">
            {merged.experienceTier
              ? formatExperienceDisplay(merged.experienceTier, 'yrs')
              : merged.yoe != null
                ? formatExperienceDisplay(merged.yoe, 'yrs')
                : '—'}
          </div>
        </div>
      </div>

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
              [
                'Phone',
                phoneSkipped ? (
                  <span className="italic text-slate-400">Skipped by candidate</span>
                ) : (
                  renderVal(phone)
                ),
              ],
              ['Current Role', renderVal(currentRole)],
              ['Target Goal', renderVal(targetGoal)],
              [
                'Experience (YOE)',
                (typeof expVal === 'string' || typeof expVal === 'number') && String(expVal).trim() !== ''
                  ? renderVal(formatExperienceDisplay(expVal, 'YOE'))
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
                    <span className="max-w-[220px] truncate">{s63(rawLinkedin)}</span>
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
                {(typeof jdMatchVal === 'string' || typeof jdMatchVal === 'number') && String(jdMatchVal).trim() !== ''
                  ? renderVal(String(jdMatchVal).includes('%') ? jdMatchVal : `${jdMatchVal}%`)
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
                  {(typeof item.val === 'string' || typeof item.val === 'number') && String(item.val).trim() !== '' ? (
                    <span className="text-[#0F172A]">{String(item.val)}</span>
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

      {/* Triage Agent Output */}
      {triageObj !== null && (
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Triage Agent Output
            </h3>
            <Badge tone={triageStatus ? toneForStatus(triageStatus) : 'neutral'}>
              {triageStatus || 'Present'}
            </Badge>
          </div>
          {typeof triageObj === 'string' ? (
            <p className="mt-2 text-xs leading-relaxed text-slate-700">{triageObj}</p>
          ) : (
            <>
              {(triageObj.summary || triageObj.reason || triageObj.diagnosis || triageObj.message) && (
                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  {renderText(
                    triageObj.summary || triageObj.reason || triageObj.diagnosis || triageObj.message
                  )}
                </p>
              )}
              <details className="mt-2 rounded border border-[#E2E8F0] bg-white">
                <summary className="cursor-pointer px-3 py-1.5 text-[11px] font-medium text-slate-600 select-none hover:bg-slate-50">
                  View Triage JSON
                </summary>
                <pre className="font-mono-num max-h-48 overflow-auto border-t border-[#E2E8F0] p-2.5 text-[10px] leading-relaxed text-slate-700">
                  {JSON.stringify(triageObj, null, 2)}
                </pre>
              </details>
            </>
          )}
        </div>
      )}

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
                    {p.name || p.phase || `Phase ${i + 1}`}
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-[#15803D]">
                    {formatNumber(p.score ?? p.value ?? 0)}
                  </span>
                </div>
                {p.summary && (
                  <p className="mt-1.5 text-xs text-slate-600">{p.summary}</p>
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
  dossier,
  phoneSkipped,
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
  editingBulletIdx,
  setEditingBulletIdx,
  overrideText,
  setOverrideText,
  savingBullet,
  onSaveBullet,
  onOpenPreview,
}) {
  // Skills to verify — derived only from data the dossier already returns.
  // No skill names are invented: items quote the audit's own wording.
  const hurtingBullets = (Array.isArray(bullets) ? bullets : []).filter((b) => {
    const s = s63(b?.status).toLowerCase();
    return s !== 'pass' && s !== 'helping' && s !== 'strong';
  });
  const lowPhases = (Array.isArray(phases) ? phases : []).filter((p) => {
    const v = chartNumber(p?.score ?? p?.value);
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
        {isLeadHeld(merged) ? (
          <Badge tone="rose" className="gap-1.5 py-1 shadow-xs font-semibold">
            Held — Pending Review
          </Badge>
        ) : !isUnlocked ? (
          <Button variant="primary" size="sm" onClick={onUnlock} disabled={unlocking}>
            <Unlock className="h-3.5 w-3.5" />
            {unlocking ? 'Unlocking…' : '1-Click Unlock Full Report'}
          </Button>
        ) : (
          <Badge tone="emerald" className="gap-1.5 py-1 shadow-xs">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Full Unlocked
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
        {(() => {
          const rawPdfUrl =
            dossier?.updatedResumePdfUrl ||
            dossier?.pdfUrl ||
            merged?.updatedResumePdfUrl ||
            merged?.pdfUrl ||
            dossier?.report?.pdfUrl ||
            dossier?.updatedResume?.pdfUrl ||
            '';
          const pdfHref = rawPdfUrl ? safeHref(String(rawPdfUrl).trim()) : '';
          if (!pdfHref || pdfHref === '#') return null;
          return (
            <a
              href={pdfHref}
              target="_blank"
              rel="noreferrer"
              download
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileDown className="h-3.5 w-3.5 text-[#15803D]" />
              Updated ATS PDF
            </a>
          );
        })()}
        <button type="button" onClick={onOpenPreview}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
          <ExternalLink className="h-3.5 w-3.5 text-[#15803D]" />
          Preview Candidate Link
        </button>
      </div>

      {/* Scores */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Overall Score</div>
          <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">{score}/100</div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5" title="Overall ATS Score (distinct from candidate JD Keyword Match)">
          <div className="text-[11px] text-slate-500">Overall ATS Score</div>
          <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">
            {merged.atsMatchPct != null ? `${merged.atsMatchPct}%` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">LinkedIn Score</div>
          <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">
            {(() => {
              if (isLinkedinProfileUnavailable(linkedin)) return '—';
              const s = linkedin.score ?? merged.linkedinScore ?? null;
              return s != null ? `${s}/100` : '—';
            })()}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Bottleneck Phase</div>
          <div className="mt-1 text-sm font-semibold text-rose-600">
            {merged.bottleneckPhase || '—'}
          </div>
        </div>
      </div>

      {/* Skills to verify (from audit data only) */}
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
                  <strong>Bullet #{i + 1}{b.section ? ` · ${b.section}` : ''}:</strong>{' '}
                  {b.issue || b.status || 'Flagged as hurting — claim needs proof.'}
                </span>
              </li>
            ))}
            {lowPhases.map((p, i) => (
              <li key={`phase-${i}`} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                <span>
                  <strong>{p.name || p.phase || `Phase ${i + 1}`}:</strong>{' '}
                  scored {formatNumber(p.score ?? p.value ?? 0)} — below 50.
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
                    : `${d.field || 'Field'}: ${d.issue || d.description || ''}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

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
              const before =
                b.originalText || b.original || b.before || b.bullet || b.raw || '';
              const after =
                b.proposedRewrite ||
                b.correctedText ||
                b.rewrittenText ||
                b.rewritten ||
                b.after ||
                b.improved ||
                '';
              const statusStr = s63(b?.status).toLowerCase();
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
                        {b.roleOrProject ? ` · ${b.roleOrProject}` : ''}
                      </span>
                      <Badge tone={isHelping ? 'emerald' : 'amber'}>
                        {isHelping ? 'Helping' : `Hurting (${b.status || 'warn'})`}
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
                        const anatomyVal = anatomyObj[k] ?? anatomyObj[k.toLowerCase()]; // Round78: array anatomy present fake nahi
                        const present = anatomyVal === true || (typeof anatomyVal === 'string' && anatomyVal.trim().length > 0) || (typeof anatomyVal === 'number' && anatomyVal > 0);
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
                      {b.issue}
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
      {(() => {
        const linkedinUnavailable = isLinkedinProfileUnavailable(linkedin);
        const linkedinScoreVal = linkedinUnavailable
          ? null
          : (linkedin.score ?? merged.linkedinScore ?? null);
        const recencyLabel = formatActivityRecencyLabel(linkedin.activitySignals);

        return (
      <div className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          LinkedIn Studio
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-[#E2E8F0] p-3.5 sm:col-span-2">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-slate-500">Profile Score:</span>
                {linkedinScoreVal != null ? (
                  <Badge tone="emerald">
                    <span className="font-mono-num font-semibold">{linkedinScoreVal}/100</span>
                  </Badge>
                ) : (
                  <Badge tone="neutral">—</Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="amber" className="whitespace-normal text-left leading-snug">
                  {recencyLabel}
                </Badge>
              </div>
            </div>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-3.5">
            <div className="text-[11px] text-slate-500">Profile URL</div>
            <div className="mt-1 truncate text-xs text-[#15803D]">
              {s63(linkedin.url) || s63(merged.linkedinUrl) ? (
                <a
                  href={safeHref(s63(linkedin.url) || s63(merged.linkedinUrl))}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:underline"
                >
                  {renderText(s63(linkedin.url) || s63(merged.linkedinUrl))}
                </a>
              ) : (
                '—'
              )}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Recommended / Role-First Headline
          </div>
          <p className="mt-1.5 text-sm font-medium whitespace-pre-wrap text-[#0F172A]">
            {renderText(
              linkedin.recommendedHeadline || linkedin.currentHeadline || linkedin.headline,
              'No headline audit available.'
            )}
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            About / Summary Audit
          </div>
          <LinkedinAboutAuditContent raw={linkedin.aboutAudit || linkedin.summary} />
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
                    : `${d.field || 'Field'}: ${d.issue || d.description || JSON.stringify(d)}`}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
        );
      })()}

      <UpdatedResumeSection
        merged={merged}
        phoneSkipped={phoneSkipped}
        updatedJson={updatedJson}
        originalJson={originalJson}
        downloading={downloading}
        onDocxDownload={onDocxDownload}
      />
    </div>
  );
}

/* LinkedIn Studio helpers (Phase 6B) */
function isLinkedinProfileUnavailable(linkedin) {
  const status = String(
    linkedin?.status || linkedin?.accessStatus || linkedin?.scrapeStatus || ''
  )
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-');
  return [
    'could-not-access',
    'missing',
    'unverified',
    'unavailable',
    'not-found',
    'private',
  ].includes(status);
}

function formatActivityRecencyLabel(activitySignals) {
  const raw = String(activitySignals?.recencyTier ?? '').trim();
  const norm = raw.toLowerCase().replace(/[\s_-]+/g, '');
  if (!raw || norm === 'notassessed' || norm === 'unknown' || norm === 'none') {
    if (activitySignals?.isGhostProfile) {
      return 'Activity Recency: Ghost / Dormant (not counted in score)';
    }
    return 'Activity Recency: Not Assessed (not counted in score)';
  }
  return `Activity Recency: ${raw}`;
}

function parseLinkedinAboutAudit(raw) {
  if (raw === null || raw === undefined || raw === '') {
    return { kind: 'empty' };
  }
  if (typeof raw === 'object') {
    if (Array.isArray(raw)) {
      return raw.length > 0 ? { kind: 'array', items: raw } : { kind: 'empty' };
    }
    return { kind: 'object', data: raw };
  }
  if (typeof raw !== 'string') {
    return { kind: 'text', text: String(raw) };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty' };
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.length > 0 ? { kind: 'array', items: parsed } : { kind: 'empty' };
      }
      if (parsed && typeof parsed === 'object') {
        return { kind: 'object', data: parsed };
      }
      return { kind: 'error' };
    } catch {
      return { kind: 'error' };
    }
  }
  return { kind: 'text', text: trimmed };
}

function renderAuditValue(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') {
    const t = val.trim();
    return t ? (
      <p className="text-xs leading-relaxed whitespace-pre-wrap text-slate-700">{t}</p>
    ) : null;
  }
  if (typeof val === 'number' || typeof val === 'boolean') {
    return <p className="text-xs text-slate-700">{String(val)}</p>;
  }
  if (Array.isArray(val)) {
    const items = val
      .map((item) => {
        if (item === null || item === undefined) return '';
        if (typeof item === 'string') return item.trim();
        if (typeof item === 'number' || typeof item === 'boolean') return String(item);
        if (typeof item === 'object') {
          return String(
            item.text || item.title || item.description || item.recommendation || item.issue || ''
          ).trim();
        }
        return '';
      })
      .filter(Boolean);
    if (items.length === 0) return null;
    return (
      <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-700">
        {items.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    );
  }
  return null;
}

const ABOUT_AUDIT_SECTIONS = [
  { keys: ['currentCritique', 'critique'], label: 'Current Critique' },
  { keys: ['strengths'], label: 'Strengths' },
  { keys: ['gaps', 'issues', 'weaknesses'], label: 'Gaps' },
  { keys: ['recommendations', 'suggestions', 'improvements'], label: 'Recommendations' },
  { keys: ['suggestedRewrite', 'rewrite', 'rewrittenAbout', 'recommended'], label: 'Suggested Rewrite' },
];

function LinkedinAboutAuditContent({ raw }) {
  const parsed = parseLinkedinAboutAudit(raw);

  if (parsed.kind === 'empty') {
    return (
      <p className="mt-1.5 text-xs text-slate-500">
        No LinkedIn summary audit returned.
      </p>
    );
  }

  if (parsed.kind === 'error') {
    return (
      <p className="mt-1.5 text-xs font-medium text-amber-700">
        Audit summary unavailable — please regenerate.
      </p>
    );
  }

  if (parsed.kind === 'text') {
    return (
      <p className="mt-1.5 text-xs leading-relaxed whitespace-pre-wrap text-slate-700">
        {parsed.text}
      </p>
    );
  }

  if (parsed.kind === 'array') {
    const rendered = renderAuditValue(parsed.items);
    return rendered ? (
      <div className="mt-1.5">{rendered}</div>
    ) : (
      <p className="mt-1.5 text-xs font-medium text-amber-700">
        Audit summary unavailable — please regenerate.
      </p>
    );
  }

  const data = parsed.data;
  const usedKeys = new Set();
  const sections = [];

  ABOUT_AUDIT_SECTIONS.forEach(({ keys, label }) => {
    for (const k of keys) {
      if (data[k] !== undefined && data[k] !== null && data[k] !== '') {
        const node = renderAuditValue(data[k]);
        if (node) {
          usedKeys.add(k);
          sections.push({ key: k, label, node });
          break;
        }
      }
    }
  });

  Object.entries(data).forEach(([k, v]) => {
    if (usedKeys.has(k) || v === null || v === undefined || v === '') return;
    const node = renderAuditValue(v);
    if (node) {
      const label = k
        .replace(/([A-Z])/g, ' $1')
        .replace(/[_-]+/g, ' ')
        .replace(/^\w/, (c) => c.toUpperCase())
        .trim();
      sections.push({ key: k, label, node });
    }
  });

  if (sections.length === 0) {
    return (
      <p className="mt-1.5 text-xs font-medium text-amber-700">
        Audit summary unavailable — please regenerate.
      </p>
    );
  }

  return (
    <div className="mt-2 space-y-3">
      {sections.map(({ key, label, node }) => (
        <div
          key={key}
          className={
            key.toLowerCase().includes('rewrite') || key === 'recommended'
              ? 'rounded-lg border border-emerald-200 bg-emerald-50/50 p-3'
              : ''
          }
        >
          <div className="mb-1 text-[11px] font-semibold text-slate-600">
            {label}
          </div>
          {node}
        </div>
      ))}
    </div>
  );
}

/* Updated resume preview (same data as before, now inside Report & Resume) */
function UpdatedResumeSection({ merged, phoneSkipped, updatedJson, originalJson, downloading, onDocxDownload }) {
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
    const metrics = isObj && Array.isArray(b.addedMetrics) ? b.addedMetrics.filter((x) => typeof x === 'string') : [];
    const keywords = isObj && Array.isArray(b.addedKeywords) ? b.addedKeywords.filter((x) => typeof x === 'string') : [];

    return (
      <li key={bIdx} className="space-y-1 text-xs leading-relaxed text-slate-700">
        <div className="flex items-start gap-2">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#15803D]" />
          <span>{text}</span>
        </div>
        {(metrics.length > 0 || keywords.length > 0) && (
          <div className="ml-3.5 flex flex-wrap gap-1.5">
            {metrics.map((m, mIdx) => (
              <Badge key={`m-${mIdx}`} tone="amber">+{m}</Badge>
            ))}
            {keywords.map((kw, kIdx) => (
              <Badge key={`k-${kIdx}`} tone="emerald">+{kw}</Badge>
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

      {!hasContent ? (
        <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-white p-8 text-center text-xs text-slate-500">
          Updated resume preview is not available yet for this candidate.
        </div>
      ) : (
        <div className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-2xs">
          {(cand.name || merged.name || cand.targetRole || merged.targetRole) && (
            <div className="border-b border-slate-100 pb-3">
              <div className="text-base font-bold text-[#0F172A]">
                {cand.name || merged.name || merged.fullName}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                {(cand.title || cand.targetRole || merged.targetRole) && (
                  <span className="font-medium text-[#15803D]">
                    {cand.title || cand.targetRole || merged.targetRole}
                  </span>
                )}
                {(cand.email || merged.email) && <span>{cand.email || merged.email}</span>}
                {phoneSkipped ? (
                  <span className="italic text-slate-400">Skipped by candidate</span>
                ) : (
                  (cand.phone || merged.phone) && <span>{cand.phone || merged.phone}</span>
                )}
                {(cand.location || merged.location) && <span>{cand.location || merged.location}</span>}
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
                    exp.dates ||
                    exp.duration ||
                    [exp.startDate, exp.endDate || (exp.current ? 'Present' : '')]
                      .filter(Boolean)
                      .join(' – ');
                  return (
                    <div key={idx} className="rounded-lg border border-slate-100 bg-[#F8FAF9] p-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="text-xs font-semibold text-[#0F172A]">
                          {exp.title || exp.role || 'Role'}
                          {(exp.company || exp.employer) && (
                            <span className="font-normal text-slate-600">
                              {' '}· {exp.company || exp.employer}
                            </span>
                          )}
                        </div>
                        {dates && (
                          <span className="font-mono-num text-[11px] text-slate-500">{dates}</span>
                        )}
                      </div>
                      {exp.location && (
                        <div className="mt-0.5 text-[11px] text-slate-400">{exp.location}</div>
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
                          {proj.name || proj.title || `Project ${idx + 1}`}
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
                              {grp.category || grp.group}:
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
                      {(Array.isArray(list) ? list.filter((x) => typeof x === 'string') : s63(list).split(',')).map((sk, idx) => (
                        <Badge key={idx} tone="neutral">{sk.trim()}</Badge>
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
                          {edu.degree || edu.program || edu.title || 'Degree'}
                        </div>
                        <div className="text-slate-600">
                          {[edu.institution || edu.school || edu.university, edu.graduationYear || edu.year || edu.dates]
                            .filter(Boolean)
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
                            : [cert.name || cert.title, cert.issuer, cert.year].filter(Boolean).join(' · ')}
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
function formatLatencyDisplay(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (n >= 1000) return `${(n / 1000).toFixed(2)}s (${formatNumber(Math.round(n))} ms)`;
  return `${formatNumber(Math.round(n))} ms`;
}

function summarizeAuditStatus(val) {
  if (!val) return null;
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    return val.status || val.verdict || val.state || val.decision || val.priority || null;
  }
  return String(val);
}

function toneForStatus(status) {
  const s = String(status || '').toLowerCase();
  if (s.includes('hold') || s.includes('held') || s.includes('fail') || s.includes('error') || s.includes('block')) {
    return 'rose';
  }
  if (s.includes('warn') || s.includes('fallback') || s.includes('review') || s.includes('partial')) {
    return 'amber';
  }
  if (s.includes('pass') || s.includes('ok') || s.includes('ship') || s.includes('wired') || s.includes('healthy')) {
    return 'emerald';
  }
  return 'neutral';
}

function CostTab({
  ledger,
  isOrOnly,
  displayedTotal,
  totalUsd,
  orCost,
  apifyCost,
  costStages,
  totalTokens,
  hasBreakdown,
  scoreHistory,
  userId,
  dossier,
  merged,
}) {
  const stagesSum = costStages.reduce((s, st) => s + chartNumber(st.cost), 0);
  const orStagesSum = costStages
    .filter((st) => st.key !== 'apify')
    .reduce((s, st) => s + chartNumber(st.cost), 0);
  const shownSum = isOrOnly ? orStagesSum : stagesSum;
  const hasAnyCost = displayedTotal > 0 || stagesSum > 0;

  // Backend run telemetry (read defensively from dossier or merged lead)
  const pickField = (key) => {
    if (dossier?.[key] !== undefined && dossier?.[key] !== null) return dossier[key];
    if (dossier?.lead?.[key] !== undefined && dossier?.lead?.[key] !== null) return dossier.lead[key];
    if (dossier?.telemetry?.[key] !== undefined && dossier?.telemetry?.[key] !== null) return dossier.telemetry[key];
    if (merged?.[key] !== undefined && merged?.[key] !== null) return merged[key];
    return null;
  };

  const shipGateAudit = pickField('shipGateAudit');
  const adminTriage = pickField('adminTriage');
  const weaveWiring = pickField('weaveWiring');
  const synthesisFallbackReason = pickField('synthesisFallbackReason');
  const synthesisPrimaryFailReason = pickField('synthesisPrimaryFailReason');
  const budgetLedger = pickField('budgetLedger');
  const latencyMs = pickField('latencyMs');
  const geminiCalls = pickField('geminiCalls');

  const reconcileDiff = displayedTotal - shownSum;
  const hasReconcileDiff =
    hasBreakdown && displayedTotal > 0 && Math.abs(reconcileDiff) > 0.000001;
  const reconcileLabel =
    reconcileDiff > 0 ? 'Unattributed / Overhead' : 'Cached / Deduplicated';

  const hasAnyTelemetry =
    shipGateAudit !== null ||
    adminTriage !== null ||
    weaveWiring !== null ||
    synthesisFallbackReason !== null ||
    synthesisPrimaryFailReason !== null ||
    budgetLedger !== null ||
    latencyMs !== null ||
    geminiCalls !== null;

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
            LLM Cost (Ledger)
          </div>
          <div className="font-mono-num mt-1 text-lg font-semibold text-[#0F172A]">
            {ledger?.costInr !== null ? formatLedgerInr(ledger.costInr) : 'Unavailable'}
          </div>
          <div className="font-mono-num text-[11px] text-slate-500">
            {ledger?.costUsd !== null ? formatLedgerUsd(ledger.costUsd) : 'Unavailable'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Model &amp; Calls</div>
          <div className="font-mono-num mt-1 text-sm font-semibold text-[#0F172A] truncate" title={ledger?.model || undefined}>
            {ledger?.model || '—'}
          </div>
          <div className="font-mono-num text-[11px] text-slate-500">
            Invocations: {ledger?.invocations != null ? formatNumber(ledger.invocations) : '—'}
            {ledger?.geminiCalls != null ? ` · Gemini: ${formatNumber(ledger.geminiCalls)}` : ''}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] p-3.5">
          <div className="text-[11px] text-slate-500">Apify Cost (Separate)</div>
          <div className="font-mono-num mt-1 text-lg font-semibold text-[#0F172A]">
            {ledger?.apifyCostUsd !== null ? formatLedgerUsd(ledger.apifyCostUsd) : '—'}
          </div>
          <div className="font-mono-num text-[11px] text-slate-500">
            {ledger?.apifyCostInr !== null ? formatLedgerInr(ledger.apifyCostInr) : '—'}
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
        <div className="max-w-full overflow-x-auto rounded-lg border border-[#E2E8F0]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Stage</th>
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
                      {excluded && (
                        <span className="ml-2 text-[11px] font-normal text-slate-400">
                          excluded in OR mode
                        </span>
                      )}
                      {!st.present && (
                        <span className="ml-2 text-[11px] font-normal text-slate-400">
                          not returned
                        </span>
                      )}
                    </td>
                    <td className="font-mono-num px-3.5 py-2.5 text-right">
                      {st.tokens != null ? formatNumber(st.tokens) : '—'}
                    </td>
                    <td className="font-mono-num px-3.5 py-2.5 text-right">
                      {formatCostUsd(st.cost)}
                    </td>
                    <td className="font-mono-num px-3.5 py-2.5 text-right">
                      {formatCostInr(st.cost)}
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-[#F8FAFC] font-semibold text-[#0F172A]">
                <td className="px-3.5 py-2.5">Stage sum ({isOrOnly ? 'OR' : 'All'})</td>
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
              {hasReconcileDiff && (
                <tr className="bg-amber-50/50 text-amber-900">
                  <td className="px-3.5 py-2 font-medium">{reconcileLabel}</td>
                  <td className="px-3.5 py-2 text-right">—</td>
                  <td className="font-mono-num px-3.5 py-2 text-right font-medium">
                    {reconcileDiff > 0 ? '+' : '−'}
                    {formatCostUsd(Math.abs(reconcileDiff))}
                  </td>
                  <td className="font-mono-num px-3.5 py-2 text-right font-medium">
                    {reconcileDiff > 0 ? '+' : '−'}
                    {formatCostInr(Math.abs(reconcileDiff))}
                  </td>
                </tr>
              )}
              <tr className="font-semibold text-[#0F172A]">
                <td className="px-3.5 py-2.5">Billed run total (as returned)</td>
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
      {hasReconcileDiff && (
        <p className="text-[11px] text-slate-500">
          Reconciled as <strong>{reconcileLabel}</strong> (billed total minus stage sum).
        </p>
      )}

      {/* Backend Pipeline Telemetry & Audits */}
      <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Pipeline Telemetry &amp; Audits
          </h3>
          <span className="font-mono-num text-[11px] text-slate-500">
            Latency: <strong className="text-[#0F172A]">{formatLatencyDisplay(latencyMs)}</strong>
          </span>
        </div>

        {(synthesisFallbackReason || synthesisPrimaryFailReason) && (
          <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            {synthesisFallbackReason && (
              <div>
                <span className="font-semibold">Synthesis Fallback Reason: </span>
                <span className="font-mono-num break-words">
                  {renderText(synthesisFallbackReason)}
                </span>
              </div>
            )}
            {synthesisPrimaryFailReason && (
              <div>
                <span className="font-semibold text-rose-800">
                  Synthesis Primary Fail Reason:{' '}
                </span>
                <span className="font-mono-num break-words text-rose-900">
                  {renderText(synthesisPrimaryFailReason)}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { key: 'shipGateAudit', label: 'Ship Gate Audit', value: shipGateAudit },
            { key: 'adminTriage', label: 'Admin Triage', value: adminTriage },
            { key: 'weaveWiring', label: 'Weave Wiring', value: weaveWiring },
            { key: 'budgetLedger', label: 'Budget Ledger', value: budgetLedger },
            { key: 'geminiCalls', label: 'Gemini Calls', value: geminiCalls },
          ].map(({ key, label, value }) => {
            const status =
              key === 'geminiCalls' && Array.isArray(value)
                ? `${value.length} calls`
                : key === 'geminiCalls' && typeof value === 'number'
                  ? `${value} calls`
                  : summarizeAuditStatus(value);
            return (
              <div
                key={key}
                className="min-w-0 rounded-lg border border-[#E2E8F0] bg-white p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700">
                    {label}
                  </span>
                  {value !== null ? (
                    <Badge tone={status ? toneForStatus(status) : 'neutral'}>
                      {status || 'Present'}
                    </Badge>
                  ) : (
                    <span className="text-[11px] text-slate-400">Not returned</span>
                  )}
                </div>
                {value !== null && (
                  <pre className="font-mono-num mt-2 max-h-36 overflow-auto rounded bg-[#F8FAFC] p-2 text-[10px] leading-relaxed text-slate-700">
                    {typeof value === 'string'
                      ? value
                      : JSON.stringify(value, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>

        {!hasAnyTelemetry && (
          <p className="text-[11px] text-slate-500">
            No extra run telemetry fields returned by the API for this lead yet.
          </p>
        )}
      </div>

      {/* Repeat Assessment Runs */}
      {Array.isArray(scoreHistory) && scoreHistory.length > 1 && (
        <div>
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Repeat Assessment Runs
          </h3>
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 text-[11px]">
            {scoreHistory.map((run, i) => {
              const prev =
                i > 0 ? chartNumber(scoreHistory[i - 1].score) : null;
              const curr = chartNumber(run.score);
              const delta = prev !== null ? curr - prev : null;
              return (
                <React.Fragment key={run.runId || run._id || i}>
                  {i > 0 && <span className="text-slate-400">→</span>}
                  <button type="button" onClick={onOpenPreview}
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
                  </button>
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
  phoneSkipped,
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
  onOpenPreview,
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
  const openerText = `Hi ${candName}, I reviewed your Crafture Career GPS report for ${roleName} (Score: ${score}/100).${phaseNote} Are you free for a quick 10-min walkthrough to unlock your tailored ATS resume?`;
  const waUrl = phoneSkipped
    ? null
    : normalizeWhatsAppUrl(merged.phone || merged.whatsapp, openerText);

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
        <button type="button" onClick={onOpenPreview}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
          <ExternalLink className="h-3.5 w-3.5 text-[#15803D]" />
          Preview Candidate Link
        </button>
        {s63(posthogUrl) && (
          <a
            href={safeHref(`${s63(posthogUrl).replace(/\/+$/, '')}/persons?search=${encodeURIComponent(
              s63(merged.email) || s63(merged.name)
            )}`)}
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
              href={safeHref(waUrl)}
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
            Send the unlocked report link + ATS .docx by email / WhatsApp.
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
