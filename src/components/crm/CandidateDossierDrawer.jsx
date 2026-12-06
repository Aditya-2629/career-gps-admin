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
  FileText,
  BarChart3,
  ListChecks,
  PhoneCall,
  ExternalLink,
  Copy,
  Check,
  MessageSquare,
  Trash2,
  ClipboardList,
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
import { downloadQuestionnairePdf } from '../../lib/exportQuestionnairePdf';

const TABS = [
  { id: 'overview', label: 'Scorecards & Funnel', icon: BarChart3 },
  { id: 'bullets', label: 'Bullet Audit & Override', icon: ListChecks },
  { id: 'linkedin', label: 'LinkedIn Studio', icon: Linkedin },
  { id: 'questionnaire', label: 'Questionnaire', icon: ClipboardList },
  { id: 'diff', label: 'Updated Resume', icon: FileText },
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
                variant="secondary"
                size="sm"
                disabled={loading}
                onClick={() => {
                  downloadQuestionnairePdf({ ...dossier, lead: merged, questionnaireAnswers });
                  downloadQuestionnairePdf({ ...dossier, lead: merged });
                  toast.success('Candidate Inputs PDF downloaded!', 'PDF Exported');
                }}
              >
                <FileDown className="h-3.5 w-3.5 text-[#15803D]" />
                Download Inputs PDF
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

                {/* Tab 4: Questionnaire Answers */}
                {activeTab === 'questionnaire' && (() => {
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
                      return val.map((v) => String(v).trim()).filter(Boolean);
                    }
                    if (typeof val === 'string' && val.trim()) {
                      return val
                        .split(/[,;\n]+/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                    }
                    return [];
                  };

                  const renderVal = (val) =>
                    val !== null && val !== undefined && String(val).trim() !== '' ? (
                      <span className="text-[#0F172A]">{String(val)}</span>
                    ) : (
                      <span className="italic text-slate-400">Not provided</span>
                    );

                  const fullName = pick('fullName', 'name') ?? merged.name ?? merged.fullName;
                  const email = pick('email') ?? merged.email;
                  const phone = pick('phone', 'whatsapp') ?? merged.phone ?? merged.whatsapp;
                  const targetRole = pick('targetRole', 'role', 'jobTitle') ?? merged.targetRole;
                  const expVal = pick('experience', 'yoe', 'yearsOfExperience') ?? merged.yoe;
                  const locationVal = pick('location', 'city', 'country') ?? merged.location;
                  const visaVal = pick('visaStatus', 'visa', 'workAuth', 'workAuthorization') ?? merged.visaStatus;
                  const rawLinkedin =
                    pick('linkedinUrl', 'linkedin', 'linkedinProfile') ?? merged.linkedinUrl;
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
                          <h3 className="text-xs font-semibold text-[#0F172A]">
                            Candidate Questionnaire Inputs
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            All profile, search, funnel, and challenge answers submitted during assessment
                          </p>
                        </div>
                        <Button
                          variant="emerald"
                          size="sm"
                          disabled={loading}
                          onClick={() => {
                            downloadQuestionnairePdf({ ...dossier, lead: merged, questionnaireAnswers });
                            downloadQuestionnairePdf({ ...dossier, lead: merged });
                            toast.success('Candidate Inputs PDF downloaded!', 'PDF Exported');
                          }}
                        >
                          <FileDown className="h-3.5 w-3.5" />
                          Download Inputs PDF
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {/* Card 1: Profile & Visa Status */}
                        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Profile &amp; Visa Status
                          </h3>
                          <dl className="space-y-2 text-xs">
                            {[
                              ['Full Name', renderVal(fullName)],
                              ['Email', renderVal(email)],
                              ['Phone', renderVal(phone)],
                              ['Target Role', renderVal(targetRole)],
                              [
                                'Experience',
                                expVal !== null && expVal !== undefined && String(expVal).trim() !== ''
                                  ? renderVal(typeof expVal === 'number' ? `${expVal} YOE` : expVal)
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
                                    className="inline-flex items-center gap-1 font-medium text-[#15803D] hover:underline break-all"
                                  >
                                    <span className="truncate max-w-[220px]">{String(rawLinkedin)}</span>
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
                        </div>

                        {/* Card 2: Job Search & Outreach */}
                        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Job Search &amp; Outreach
                          </h3>
                          <dl className="space-y-2.5 text-xs">
                            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-1.5">
                              <dt className="shrink-0 font-medium text-slate-500">JD Match %</dt>
                              <dd className="font-mono-num text-right font-semibold">
                                {jdMatchVal !== null && jdMatchVal !== undefined && String(jdMatchVal).trim() !== ''
                                  ? renderVal(String(jdMatchVal).includes('%') ? jdMatchVal : `${jdMatchVal}%`)
                                  : renderVal(null)}
                              </dd>
                            </div>
                            <div className="border-b border-slate-100 pb-2">
                              <dt className="mb-1.5 font-medium text-slate-500">Job Search Methods</dt>
                              <dd className="flex flex-wrap gap-1.5">
                                {searchMethods.length > 0 ? (
                                  searchMethods.map((m) => (
                                    <Badge key={m} tone="emerald">
                                      {m}
                                    </Badge>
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

                        {/* Card 3: 90-Day Hiring Funnel Inputs */}
                        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                            90-Day Hiring Funnel Inputs
                          </h3>
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4">
                            {funnelStats.map((item) => (
                              <div
                                key={item.label}
                                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
                              >
                                <div className="text-[10px] font-medium text-slate-500 leading-tight">
                                  {item.label}
                                </div>
                                <div className="font-mono-num mt-1 text-sm font-semibold">
                                  {item.val !== null && item.val !== undefined && String(item.val).trim() !== '' ? (
                                    <span className="text-[#0F172A]">{String(item.val)}</span>
                                  ) : (
                                    <span className="text-[11px] font-normal italic text-slate-400">
                                      Not provided
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Card 4: Challenges & Past Attempts */}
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
                                    <Badge key={t} tone="neutral">
                                      {t}
                                    </Badge>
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

                      {/* Collapsible Raw Answers JSON */}
                      <details className="rounded-lg border border-[#E2E8F0] bg-white">
                        <summary className="cursor-pointer select-none px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                          View Raw Answers JSON
                        </summary>
                        <pre className="font-mono-num max-h-[320px] overflow-auto border-t border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] leading-relaxed text-slate-700">
                          {JSON.stringify(qa, null, 2)}
                        </pre>
                      </details>
                    </div>
                  );
                })()}

                {/* Tab 5: Ready-to-Use Updated Resume Preview */}
                {activeTab === 'diff' && (() => {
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
                  const certifications = Array.isArray(upd.certifications)
                    ? upd.certifications
                    : [];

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
                          <span>{text}</span>
                        </div>
                        {(metrics.length > 0 || keywords.length > 0) && (
                          <div className="ml-3.5 flex flex-wrap gap-1.5">
                            {metrics.map((m, mIdx) => (
                              <Badge key={`m-${mIdx}`} tone="amber">
                                +{String(m)}
                              </Badge>
                            ))}
                            {keywords.map((kw, kIdx) => (
                              <Badge key={`k-${kIdx}`} tone="emerald">
                                +{String(kw)}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  };

                  return (
                    <div className="space-y-4">
                      {/* Top Action Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                        <div>
                          <h3 className="text-xs font-semibold text-[#0F172A]">
                            Ready-to-Use Updated Resume Preview
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Verify <span className="font-medium text-amber-700">amber addedMetrics</span> and{' '}
                            <span className="font-medium text-emerald-700">emerald addedKeywords</span> with the candidate on the 1:1 call.
                          </p>
                        </div>
                        <Button
                          variant="emerald"
                          size="sm"
                          onClick={() => handleDocxDownload('updated')}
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
                          {/* Candidate Header */}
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
                                {(cand.phone || merged.phone) && <span>{cand.phone || merged.phone}</span>}
                                {(cand.location || merged.location) && <span>{cand.location || merged.location}</span>}
                              </div>
                            </div>
                          )}

                          {/* Summary */}
                          {summary && (
                            <section>
                              <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Professional Summary
                              </h4>
                              <p className="text-xs leading-relaxed text-slate-700">{summary}</p>
                            </section>
                          )}

                          {/* Work Experience */}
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

                          {/* Projects */}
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

                          {/* Categorized Skills */}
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
                                            <span className="font-semibold text-slate-700 mr-1">
                                              {grp.category || grp.group}:
                                            </span>
                                          )}
                                          {items.map((sk, sIdx) => (
                                            <Badge key={sIdx} tone="neutral">
                                              {renderText(sk)}
                                            </Badge>
                                          ))}
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {rawSkills.map((sk, idx) => (
                                      <Badge key={idx} tone="neutral">
                                        {renderText(sk)}
                                      </Badge>
                                    ))}
                                  </div>
                                )
                              ) : (
                                <div className="space-y-2">
                                  {Object.entries(rawSkills).map(([cat, list]) => (
                                    <div key={cat} className="flex flex-wrap items-center gap-1.5 text-xs">
                                      <span className="font-semibold text-slate-700 mr-1">{cat}:</span>
                                      {(Array.isArray(list) ? list : String(list || '').split(',')).map((sk, idx) => (
                                        <Badge key={idx} tone="neutral">
                                          {String(sk).trim()}
                                        </Badge>
                                      ))}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </section>
                          )}

                          {/* Education & Certifications */}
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

                      {/* Compact Collapsible Raw JSON */}
                      <details className="rounded-lg border border-[#E2E8F0] bg-white">
                        <summary className="cursor-pointer select-none px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                          View Raw JSON
                        </summary>
                        <pre className="font-mono-num max-h-[360px] overflow-auto border-t border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] leading-relaxed text-slate-700">
                          {JSON.stringify(
                            {
                              updatedResumeJson: updatedJson,
                              originalResumeJson: originalJson,
                            },
                            null,
                            2
                          )}
                        </pre>
                      </details>
                    </div>
                  );
                })()}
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
