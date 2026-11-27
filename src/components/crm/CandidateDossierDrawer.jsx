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
  Linkedin,
  Code2,
  BarChart3,
  ListChecks,
  PhoneCall,
  ExternalLink,
  Copy,
  Check,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import { api } from '../../lib/api';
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
import { useCostMode, CostModeToggle, COST_MODES } from '../../lib/costMode';

const TABS = [
  { id: 'overview', label: 'Scorecards & Funnel', icon: BarChart3 },
  { id: 'bullets', label: 'Bullet Audit & Override', icon: ListChecks },
  { id: 'linkedin', label: 'LinkedIn Studio', icon: Linkedin },
  { id: 'diff', label: 'JSON & Resume Diff', icon: Code2 },
];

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

function computeSimpleDiff(origObj, updObj) {
  const origLines = JSON.stringify(origObj || {}, null, 2).split('\n');
  const updLines = JSON.stringify(updObj || {}, null, 2).split('\n');
  const origSet = new Set(origLines);
  const updSet = new Set(updLines);
  return {
    origLines: origLines.map((line) => ({
      text: line,
      changed: !updSet.has(line),
    })),
    updLines: updLines.map((line) => ({
      text: line,
      changed: !origSet.has(line),
    })),
  };
}

export default function CandidateDossierDrawer({
  lead,
  onClose,
  onUpdated,
}) {
  const leadId = lead?._id || lead?.id;
  const userId = lead?.userId || lead?.user?._id || leadId;

  const [activeTab, setActiveTab] = useState('overview');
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
      setStage(l.leadStage || l.pipelineStage || 'new');
      setFollowUpDate(
        l.followUpDate ? String(l.followUpDate).slice(0, 10) : ''
      );
      setCallNotes(l.leadNotes || l.callNotes || '');
      setContactForm({
        name: l.candidateName || l.name || '',
        email: l.email || '',
        phone: l.phone || l.whatsapp || '',
        targetRole: l.targetRole || '',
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
      const current = Boolean(
        merged?.callBooked ?? merged?.isCallBooked
      );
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

  const merged = { ...lead, ...(dossier?.lead || dossier || {}) };
  const isUnlocked = Boolean(
    merged.reportUnlocked ||
      merged.isUnlocked ||
      merged.unlocked ||
      merged.accessStatus === 'unlocked' ||
      merged.accessLevel === 'full'
  );
  const score = merged.overallScore ?? merged.score ?? merged.atsScore ?? 0;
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
  const originalJson =
    dossier?.originalResumeJson || dossier?.originalResume || dossier?.resumeProfile || {};
  const updatedJson =
    dossier?.updatedResumeJson || dossier?.updatedResume || {};

  const diff = computeSimpleDiff(originalJson, updatedJson);

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-xs"
        onClick={onClose}
      >
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 30, stiffness: 350 }}
          className="flex h-full w-full max-w-4xl flex-col border-l border-[#E2E8F0] bg-white shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Drawer Header */}
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-semibold text-[#0F172A]">
                    {merged.name || merged.fullName || 'Candidate Dossier'}
                  </h2>
                  <Badge tone={getScoreTone(score)}>
                    <span className="font-mono-num">Score: {score}/100</span>
                  </Badge>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={isUnlocked ? 'unlocked' : 'teaser'}
                      initial={{ scale: 0.85, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.85, opacity: 0 }}
                      transition={{ type: 'spring', damping: 20, stiffness: 350 }}
                    >
                      <Badge tone={isUnlocked ? 'emerald' : 'amber'} className="gap-1 py-0.5">
                        {isUnlocked ? (
                          <Unlock className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Lock className="h-3 w-3 text-amber-600" />
                        )}
                        <span>{isUnlocked ? 'Full Unlocked' : '50% Teaser'}</span>
                      </Badge>
                    </motion.div>
                  </AnimatePresence>
                  {(() => {
                    const totalUsd = Number(
                      merged.aiCostUsd ?? merged.runCostUsd ?? merged.costUsd ?? 0
                    );
                    const cb =
                      dossier?.costBreakdown ||
                      merged.costBreakdown ||
                      dossier?.costs ||
                      null;
                    const apifyC = Number(cb?.apify ?? cb?.scraper ?? 0);
                    const orCost = Number(
                      merged.openrouterCostUsd ??
                        merged.orCostUsd ??
                        Math.max(0, totalUsd - apifyC)
                    );
                    const displayedCost = isOrOnly ? orCost : totalUsd;
                    return (
                      <Badge tone="neutral">
                        <span className="font-mono-num">
                          AI Cost ({isOrOnly ? 'OR' : 'All'}):{' '}
                          {formatUsd(displayedCost, 3)}{' '}
                          / {formatInr(displayedCost, 2)}
                        </span>
                      </Badge>
                    );
                  })()}
                  <CostModeToggle />
                </div>
                {(() => {
                  const cb =
                    dossier?.costBreakdown ||
                    merged.costBreakdown ||
                    dossier?.costs ||
                    null;
                  const totalUsd = Number(
                    merged.aiCostUsd ?? merged.runCostUsd ?? merged.costUsd ?? 0
                  );
                  if (!cb && totalUsd <= 0) return null;
                  const resumeC = Number(cb?.resume ?? cb?.resumeAudit ?? 0);
                  const linkedinC = Number(cb?.linkedin ?? 0);
                  const synthC = Number(cb?.synthesis ?? cb?.unifiedSynthesis ?? 0);
                  const planC = Number(cb?.actionPlan ?? 0);
                  const apifyC = Number(cb?.apify ?? cb?.scraper ?? 0);
                  const orCost = Number(
                    merged.openrouterCostUsd ??
                      merged.orCostUsd ??
                      Math.max(0, totalUsd - apifyC)
                  );
                  const displayedTotal = isOrOnly ? orCost : totalUsd;
                  return (
                    <div className="font-mono-num mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-600">
                        Cost Breakdown ({isOrOnly ? 'OR Only' : 'All Cost'}):
                      </span>
                      <span>Resume {formatUsd(resumeC, 4)}</span>
                      <span>+</span>
                      <span>LinkedIn {formatUsd(linkedinC, 4)}</span>
                      <span>+</span>
                      <span>Synthesis {formatUsd(synthC, 4)}</span>
                      <span>+</span>
                      <span>Action Plan {formatUsd(planC, 4)}</span>
                      {!isOrOnly && (
                        <>
                          <span>+</span>
                          <span className="font-medium text-amber-700">
                            Apify {formatUsd(apifyC, 4)}
                          </span>
                        </>
                      )}
                      <span>=</span>
                      <strong className="text-[#0F172A]">
                        {formatUsd(displayedTotal, 4)} / {formatInr(displayedTotal, 2)}
                      </strong>
                    </div>
                  );
                })()}
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>{merged.email || 'No email'}</span>
                  <span className="font-mono-num">
                    {merged.phone || merged.whatsapp || 'No phone'}
                  </span>
                  <span>
                    Target: <strong className="text-slate-700">{merged.targetRole || '—'}</strong>
                  </span>
                  <span className="font-mono-num">
                    {merged.yoe != null ? `${merged.yoe} YOE` : ''}
                  </span>
                  <span className="font-mono-num">
                    Created {formatDate(merged.createdAt)}
                  </span>
                </div>

                {/* Repeat Assessment Progress Timeline */}
                {Array.isArray(dossier?.scoreHistory) &&
                  dossier.scoreHistory.length > 1 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 text-[11px]">
                      <span className="font-semibold text-emerald-800">
                        Repeat Assessment Progress:
                      </span>
                      {dossier.scoreHistory.map((run, i) => {
                        const prev =
                          i > 0
                            ? Number(dossier.scoreHistory[i - 1].score ?? 0)
                            : null;
                        const curr = Number(run.score ?? 0);
                        const delta = prev !== null ? curr - prev : null;
                        return (
                          <React.Fragment key={run.runId || run._id || i}>
                            {i > 0 && (
                              <span className="text-slate-400">→</span>
                            )}
                            <a
                              href={
                                run.reportUrl ||
                                `${
                                  import.meta.env.VITE_CANDIDATE_APP_URL ||
                                  'http://localhost:5173'
                                }/report?userId=${encodeURIComponent(
                                  run.userId || userId
                                )}`
                              }
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono-num inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 font-semibold text-[#0F172A] shadow-2xs hover:text-[#15803D]"
                              title={formatDate(run.createdAt || run.date)}
                            >
                              <span>{curr}</span>
                              {delta !== null && (
                                <span
                                  className={
                                    delta >= 0
                                      ? 'text-emerald-600'
                                      : 'text-rose-600'
                                  }
                                >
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
                  )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-[#0F172A]"
                aria-label="Close dossier"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Action Toolbar */}
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <AnimatePresence mode="wait" initial={false}>
                {!isUnlocked ? (
                  <motion.div
                    key="unlock-btn"
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                  >
                    <Button
                      variant="emerald"
                      size="sm"
                      onClick={handleUnlock}
                      disabled={unlocking}
                    >
                      <motion.span
                        animate={unlocking ? { rotate: [0, -15, 15, -15, 0] } : {}}
                        transition={{ repeat: Infinity, duration: 0.6 }}
                        className="inline-flex"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                      </motion.span>
                      {unlocking ? 'Unlocking…' : '1-Click Unlock Full Report'}
                    </Button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="unlocked-badge"
                    initial={{ scale: 0.88, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', damping: 18, stiffness: 350 }}
                  >
                    <Badge tone="emerald" className="py-1 gap-1.5 shadow-xs">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Full Report Unlocked
                    </Badge>
                  </motion.div>
                )}
              </AnimatePresence>

              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowDelivery(true)}
              >
                <Send className="h-3.5 w-3.5" />
                Send Full Report + Resume
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleDocxDownload('original')}
                disabled={downloading === 'original'}
              >
                <FileDown className="h-3.5 w-3.5 text-slate-500" />
                {downloading === 'original'
                  ? 'Exporting…'
                  : 'Download Original DOCX'}
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleDocxDownload('updated')}
                disabled={downloading === 'updated'}
              >
                <FileDown className="h-3.5 w-3.5 text-[#15803D]" />
                {downloading === 'updated'
                  ? 'Exporting…'
                  : 'Download Updated ATS DOCX'}
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleToggleCallBooked}
              >
                <PhoneCall className="h-3.5 w-3.5" />
                {merged.callBooked ? 'Call Booked ✓' : 'Mark Call Booked'}
              </Button>

              <a
                href={`${
                  import.meta.env.VITE_CANDIDATE_APP_URL ||
                  'http://localhost:5173'
                }/report?userId=${encodeURIComponent(userId)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#15803D]" />
                Preview Candidate Link
              </a>

              {(dossier?.posthogProjectUrl || merged.posthogProjectUrl) && (
                <a
                  href={`${String(
                    dossier?.posthogProjectUrl || merged.posthogProjectUrl
                  ).replace(/\/+$/, '')}/persons?search=${encodeURIComponent(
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

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditingContact((v) => !v)}
              >
                <Edit3 className="h-3.5 w-3.5" />
                {editingContact ? 'Cancel Edit' : 'Edit Contact'}
              </Button>

              <Button
                variant="secondary"
                size="sm"
                disabled={deletingLead}
                onClick={async () => {
                  if (
                    !window.confirm(
                      `Permanently delete ${merged.name || merged.email}?`
                    )
                  )
                    return;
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

            {editingContact && (
              <div className="mt-2.5 grid gap-2 rounded-lg border border-emerald-200 bg-white p-3 sm:grid-cols-5">
                <input
                  type="text"
                  value={contactForm.name}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Full Name"
                  className="h-8 rounded-md border border-[#E2E8F0] px-2 text-xs focus:border-[#15803D] focus:outline-none"
                />
                <input
                  type="email"
                  value={contactForm.email}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, email: e.target.value }))
                  }
                  placeholder="Email"
                  className="h-8 rounded-md border border-[#E2E8F0] px-2 text-xs focus:border-[#15803D] focus:outline-none"
                />
                <input
                  type="text"
                  value={contactForm.phone}
                  onChange={(e) =>
                    setContactForm((p) => ({ ...p, phone: e.target.value }))
                  }
                  placeholder="Phone / WhatsApp"
                  className="font-mono-num h-8 rounded-md border border-[#E2E8F0] px-2 text-xs focus:border-[#15803D] focus:outline-none"
                />
                <input
                  type="text"
                  value={contactForm.targetRole}
                  onChange={(e) =>
                    setContactForm((p) => ({
                      ...p,
                      targetRole: e.target.value,
                    }))
                  }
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

            {/* Inline Pipeline Stage, Follow-up & Call Notes */}
            <div className="mt-3 grid gap-2.5 rounded-lg border border-[#E2E8F0] bg-white p-3 sm:grid-cols-12">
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
                <Button
                  type="button"
                  size="sm"
                  className="h-8 w-full"
                  onClick={handleSaveCrm}
                  disabled={savingCrm}
                >
                  <Save className="h-3 w-3" />
                  {savingCrm ? 'Saving…' : crmSavedMsg || 'Save'}
                </Button>
              </div>
            </div>

            {/* Quick Call / WhatsApp Opener */}
            {(() => {
              const candName =
                merged.name || merged.fullName || 'there';
              const roleName =
                merged.targetRole || 'your target role';
              const phaseNote = merged.bottleneckPhase
                ? ` Your main friction is ${merged.bottleneckPhase}.`
                : '';
              const openerText = `Hi ${candName}, I reviewed your Crafture Career GPS report for ${roleName} (Score: ${score}/100).${phaseNote} Are you free for a quick 10-min walkthrough to unlock your tailored ATS resume?`;
              const waUrl = normalizeWhatsAppUrl(
                merged.phone || merged.whatsapp,
                openerText
              );

              return (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-100 bg-emerald-50/40 px-3 py-2">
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
              );
            })()}

            {/* Tabs with layoutId sliding pill */}
            <div className="mt-4 flex gap-1 overflow-x-auto border-b border-transparent">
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
                      className="absolute inset-0 rounded-lg bg-[#0F172A] shadow-xs"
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
                {/* Tab 1: Scorecards & 4-Phase Funnel */}
                {activeTab === 'overview' && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg border border-[#E2E8F0] p-3.5">
                        <div className="text-[11px] text-slate-500">
                          Overall Score
                        </div>
                        <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">
                          {score}/100
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] p-3.5">
                        <div className="text-[11px] text-slate-500">
                          Bottleneck Phase
                        </div>
                        <div className="mt-1 text-sm font-semibold text-rose-600">
                          {merged.bottleneckPhase || '—'}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] p-3.5">
                        <div className="text-[11px] text-slate-500">
                          ATS Keyword Match
                        </div>
                        <div className="font-mono-num mt-1 text-xl font-semibold text-[#0F172A]">
                          {merged.atsMatchPct != null
                            ? `${merged.atsMatchPct}%`
                            : '—'}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] p-3.5">
                        <div className="text-[11px] text-slate-500">
                          Experience Tier
                        </div>
                        <div className="mt-1 text-sm font-semibold text-[#0F172A]">
                          {merged.experienceTier ||
                            (merged.yoe != null ? `${merged.yoe} yrs` : '—')}
                        </div>
                      </div>
                    </div>

                    {/* 4-Phase Funnel Breakdown */}
                    <div>
                      <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        4-Phase Diagnostic Funnel
                      </h3>
                      {Array.isArray(phases) && phases.length > 0 ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                          {phases.map((p, i) => (
                            <div
                              key={i}
                              className="rounded-lg border border-[#E2E8F0] p-3.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-[#0F172A]">
                                  {p.name || p.phase || `Phase ${i + 1}`}
                                </span>
                                <span className="font-mono-num text-xs font-semibold text-[#15803D]">
                                  {formatNumber(p.score ?? p.value ?? 0)}
                                </span>
                              </div>
                              {p.summary && (
                                <p className="mt-1.5 text-xs text-slate-600">
                                  {p.summary}
                                </p>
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
                  </div>
                )}

                {/* Tab 2: Bullet Audit & Inline Override */}
                {activeTab === 'bullets' && (
                  <div className="space-y-3">
                    {Array.isArray(bullets) && bullets.length > 0 ? (
                      bullets.map((b, idx) => {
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
                        const statusStr = String(b.status || '').toLowerCase();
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
                                  #{idx + 1}{' '}
                                  {b.section ? `· ${b.section}` : ''}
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
                                {['action', 'hardSkill', 'collaboration', 'metric', 'outcome'].map(
                                  (k) => {
                                    const present = Boolean(
                                      anatomyObj[k] ??
                                        anatomyObj[k.toLowerCase()]
                                    );
                                    return (
                                      <Badge
                                        key={k}
                                        tone={present ? 'emerald' : 'neutral'}
                                      >
                                        {k}: {present ? '✓' : '—'}
                                      </Badge>
                                    );
                                  }
                                )}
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
                                  onChange={(e) =>
                                    setOverrideText(e.target.value)
                                  }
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
                                    onClick={() => handleSaveBullet(b, idx)}
                                  >
                                    <Save className="h-3 w-3" />
                                    {savingBullet
                                      ? 'Saving…'
                                      : 'Save Override'}
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-2 rounded bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                                <span className="font-semibold">
                                  Rewritten:{' '}
                                </span>
                                {after || '—'}
                              </div>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="rounded-lg border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
                        No bullet-level audit items available for this candidate.
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 3: LinkedIn Studio Audit */}
                {activeTab === 'linkedin' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <div className="rounded-lg border border-[#E2E8F0] p-3.5">
                        <div className="text-[11px] text-slate-500">
                          LinkedIn Score
                        </div>
                        <div className="font-mono-num mt-1 text-lg font-semibold text-[#0F172A]">
                          {linkedin.score ?? merged.linkedinScore ?? '—'}
                          {linkedin.score != null || merged.linkedinScore != null
                            ? '/100'
                            : ''}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] p-3.5">
                        <div className="text-[11px] text-slate-500">
                          Activity Tier
                        </div>
                        <div className="mt-1 text-xs font-semibold text-[#0F172A]">
                          {renderText(
                            linkedin.activitySignals?.recencyTier,
                            linkedin.activitySignals?.isGhostProfile
                              ? 'Ghost / Dormant'
                              : 'Active'
                          )}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] p-3.5">
                        <div className="text-[11px] text-slate-500">
                          Profile URL
                        </div>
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

                    <div className="rounded-lg border border-[#E2E8F0] p-4">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Recommended / Role-First Headline
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm font-medium text-[#0F172A]">
                        {renderText(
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
                      <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                        {renderText(
                          linkedin.aboutAudit || linkedin.summary,
                          'No LinkedIn summary audit returned.'
                        )}
                      </p>
                    </div>

                    {Array.isArray(linkedin.discrepancies) &&
                      linkedin.discrepancies.length > 0 && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-4">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                            Resume vs LinkedIn Discrepancies
                          </div>
                          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-900">
                            {linkedin.discrepancies.map((d, i) => (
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
                )}

                {/* Tab 4: Raw Parsed JSON & Diff Viewer */}
                {activeTab === 'diff' && (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="overflow-hidden rounded-lg border border-[#E2E8F0]">
                      <div className="border-b border-[#E2E8F0] bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700">
                        Original Resume JSON
                      </div>
                      <pre className="font-mono-num max-h-[480px] overflow-auto p-3 text-[11px] leading-relaxed">
                        {diff.origLines.map((l, i) => (
                          <div
                            key={i}
                            className={
                              l.changed ? 'bg-rose-50 text-rose-800' : 'text-slate-600'
                            }
                          >
                            {l.text}
                          </div>
                        ))}
                      </pre>
                    </div>

                    <div className="overflow-hidden rounded-lg border border-[#E2E8F0]">
                      <div className="border-b border-[#E2E8F0] bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700">
                        Updated ATS Resume JSON
                      </div>
                      <pre className="font-mono-num max-h-[480px] overflow-auto p-3 text-[11px] leading-relaxed">
                        {diff.updLines.map((l, i) => (
                          <div
                            key={i}
                            className={
                              l.changed
                                ? 'bg-emerald-50 text-emerald-800'
                                : 'text-slate-600'
                            }
                          >
                            {l.text}
                          </div>
                        ))}
                      </pre>
                    </div>
                  </div>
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
