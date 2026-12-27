import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  X,
  Send,
  Mail,
  MessageSquare,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import { api, getCandidateAppBaseUrl } from '../../lib/api';
import { normalizeReportUrl } from '../../lib/reportUrl';
import { normalizeWhatsAppUrl } from '../../lib/format';
import {
  loadMessageTemplates,
  interpolateTemplate,
} from '../../lib/templates';
import { Badge, Button } from '../ui/Primitives';
import {
  normalizeShipGate,
  shipGateFromError,
  prepDisplay,
  prepDocSourceLabel,
} from '../../lib/v2Display';
import { useToast } from '../ui/ToastProvider';

export default function DeliveryModal({ candidate, onClose, onDelivered }) {
  const toast = useToast();
  const name = candidate?.name || candidate?.fullName || 'Candidate';
  const email = candidate?.email || '';
  const phone = candidate?.phone || candidate?.whatsapp || '';
  const targetRole = candidate?.targetRole || candidate?.role || 'your target role';
  const score = candidate?.overallScore ?? candidate?.score ?? candidate?.atsScore ?? null;

  const candidateId = candidate?.userId || candidate?._id || candidate?.id || '';
  const candidateAppBase = getCandidateAppBaseUrl();
  const reportUrl = normalizeReportUrl(
    candidate?.reportUrl,
    candidateAppBase,
    candidateId,
  );

  const templates = loadMessageTemplates();
  const templateKeys = Object.keys(templates);
  const [selectedTpl, setSelectedTpl] = useState(
    templateKeys.includes('unlocked_delivery')
      ? 'unlocked_delivery'
      : templateKeys[0] || ''
  );

  const [sendEmail, setSendEmail] = useState(Boolean(email));
  const [sendWhatsApp, setSendWhatsApp] = useState(Boolean(phone));
  const [deliveryMode, setDeliveryMode] = useState('full');
  const [includeReport, setIncludeReport] = useState(true);
  const [attachDocx, setAttachDocx] = useState(true);
  const [includePrepDoc, setIncludePrepDoc] = useState(
    Boolean(candidate?.interviewPrepDoc && candidate.interviewPrepDoc.status !== 'not_generated')
  );

  const activePreset =
    deliveryMode === 'prep_doc_only'
      ? 'prep_doc_only'
      : includeReport && attachDocx
        ? 'both'
        : includeReport
          ? 'report'
          : attachDocx
            ? 'resume'
            : 'custom';

  function buildDefaultMessage(hasReport, hasResume, hasPrepDoc = includePrepDoc, mode = deliveryMode) {
    if (mode === 'prep_doc_only' || (!hasReport && !hasResume && hasPrepDoc)) {
      return `Hi ${name}, your custom Interview Defense & Prep Doc (PDF) for ${targetRole} is ready and attached!\n\nIt covers high-risk resume defense questions, technical deep-dives, and targeted prep strategies.\n\nLet us know if you would like to schedule a 1:1 strategy walkthrough.`;
    }
    const prepSuffix = hasPrepDoc
      ? '\n\nWe have also included your tailored Interview Defense & Prep Doc PDF to help you prepare for technical rounds.'
      : '';
    if (hasReport && hasResume) {
      const base = templates.unlocked_delivery?.body
        ? interpolateTemplate(templates.unlocked_delivery.body, {
            name,
            role: targetRole,
            score,
            reportUrl,
          })
        : `Hi ${name}, your Crafture Career GPS Full Assessment Report and ATS-Optimized Resume (.docx) for ${targetRole}${score ? ` (Score: ${score}/100)` : ''} are now unlocked!\n\nView your full report: ${reportUrl}\n\nLet us know if you would like to schedule a 1:1 strategy walkthrough.`;
      return `${base}${prepSuffix}`;
    }
    if (hasReport) {
      return `Hi ${name}, your Crafture Career GPS Full Assessment Report for ${targetRole}${score ? ` (Score: ${score}/100)` : ''} is now unlocked!\n\nView your full report: ${reportUrl}${prepSuffix}\n\nLet us know if you would like to schedule a 1:1 strategy walkthrough.`;
    }
    if (hasResume) {
      return `Hi ${name}, your ATS-optimized tailored resume (.docx) for ${targetRole}${score ? ` (Score: ${score}/100)` : ''} is ready and attached.${prepSuffix}\n\nLet us know if you would like to schedule a 1:1 strategy walkthrough.`;
    }
    return `Hi ${name}, here are your updated Career GPS documents for ${targetRole}.`;
  }

  const [message, setMessage] = useState(() =>
    buildDefaultMessage(
      true,
      true,
      Boolean(candidate?.interviewPrepDoc && candidate.interviewPrepDoc.status !== 'not_generated'),
      'full'
    )
  );
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  /* V2 ship gate: known upfront from the dossier, or learned from a 409. */
  const [serverShipGate, setServerShipGate] = useState(null);
  const [overrideShipGate, setOverrideShipGate] = useState(false);
  const knownShipGate = normalizeShipGate(candidate);
  const shipGate = serverShipGate?.present ? serverShipGate : knownShipGate;
  const shipGateBlocked = shipGate.present && shipGate.blocked;
  const prep = prepDisplay(candidate?.v2?.prep);
  const prepSource = prepDocSourceLabel(candidate?.interviewPrepDoc, candidate?.v2);

  function handleDeliveryModeChange(mode) {
    setDeliveryMode(mode);
    if (mode === 'prep_doc_only') {
      setIncludeReport(false);
      setAttachDocx(false);
      setIncludePrepDoc(true);
      setMessage(buildDefaultMessage(false, false, true, 'prep_doc_only'));
    } else {
      const hasPrep = Boolean(
        candidate?.interviewPrepDoc && candidate.interviewPrepDoc.status !== 'not_generated'
      );
      setIncludeReport(true);
      setAttachDocx(true);
      setIncludePrepDoc(hasPrep);
      setMessage(buildDefaultMessage(true, true, hasPrep, 'full'));
    }
  }

  function handlePreset(preset) {
    setDeliveryMode('full');
    if (preset === 'both') {
      setIncludeReport(true);
      setAttachDocx(true);
      setMessage(buildDefaultMessage(true, true, includePrepDoc, 'full'));
    } else if (preset === 'report') {
      setIncludeReport(true);
      setAttachDocx(false);
      setMessage(buildDefaultMessage(true, false, includePrepDoc, 'full'));
    } else if (preset === 'resume') {
      setIncludeReport(false);
      setAttachDocx(true);
      setMessage(buildDefaultMessage(false, true, includePrepDoc, 'full'));
    }
  }

  function handleToggleReport(checked) {
    setDeliveryMode('full');
    setIncludeReport(checked);
    setMessage(buildDefaultMessage(checked, attachDocx, includePrepDoc, 'full'));
  }

  function handleToggleResume(checked) {
    setDeliveryMode('full');
    setAttachDocx(checked);
    setMessage(buildDefaultMessage(includeReport, checked, includePrepDoc, 'full'));
  }

  function handleTogglePrepDoc(checked) {
    setIncludePrepDoc(checked);
    setMessage(buildDefaultMessage(includeReport, attachDocx, checked, deliveryMode));
  }

  const waDirectUrl = normalizeWhatsAppUrl(phone, message);

  async function handleCopy() {
    await navigator.clipboard.writeText(message);
    setCopied(true);
    toast.success('Message & report links copied to clipboard!', 'Copied');
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleSend(e) {
    e.preventDefault();
    if (!includeReport && !attachDocx && !includePrepDoc) {
      setError('Select at least one attachment: Full Report, Updated Resume, or Prep Doc.');
      return;
    }
    if (!sendEmail && !sendWhatsApp) {
      setError('Select at least one channel: Email or WhatsApp.');
      return;
    }
    if (shipGateBlocked && !overrideShipGate) {
      setError(
        'Ship-gate is blocked. Review the reasons and tick the explicit override to send anyway.'
      );
      return;
    }
    setError('');
    setSuccess('');
    setSending(true);
    try {
      const leadId = candidate?._id || candidate?.id;
      const isPrepOnly = deliveryMode === 'prep_doc_only';
      await api.deliverFullReport(leadId, {
        channels: [
          ...(sendEmail ? ['email'] : []),
          ...(sendWhatsApp ? ['whatsapp'] : []),
        ],
        includeReport: isPrepOnly ? false : includeReport,
        attachDocx: isPrepOnly ? false : attachDocx,
        includeResume: isPrepOnly ? false : attachDocx,
        includeUpdatedDocx: isPrepOnly ? false : attachDocx,
        includePrepDoc: isPrepOnly ? true : includePrepDoc,
        prepDocOnly: isPrepOnly,
        message,
        email,
        phone,
        reportUrl: !isPrepOnly && includeReport ? reportUrl : '',
        ...(shipGateBlocked && overrideShipGate
          ? { overrideShipGate: true }
          : {}),
      });
      setSuccess('Delivery triggered via backend.');
      toast.success(`Full report & assets dispatched for ${name}!`, 'Delivery Dispatched');
      onDelivered?.();
    } catch (err) {
      const gateFromServer = shipGateFromError(err);
      if (err?.status === 409 && gateFromServer.present) {
        /* Backend refused: show reasons inline, require explicit override. */
        setServerShipGate(gateFromServer);
        setOverrideShipGate(false);
        setError(
          'Delivery blocked by the ship gate (409). Review the reasons below and tick the explicit override to send anyway.'
        );
      } else {
        setError(err.message || 'Failed to trigger delivery.');
        toast.error(err.message || 'Failed to trigger delivery.', 'Delivery Error');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-xs"
      onClick={() => onClose?.()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 4 }}
        transition={{ type: 'spring', damping: 25, stiffness: 350 }}
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              {includeReport && attachDocx
                ? 'Send Full Report & Updated Resume'
                : includeReport
                  ? 'Send Full Report (Link + PDF)'
                  : 'Send Updated ATS Resume (.docx)'}
            </h3>
            <p className="text-xs text-slate-500">To {name}</p>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close delivery modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSend} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
              {success}
            </div>
          )}

          <p className="rounded-lg bg-[#F8FAFC] px-3 py-2 text-[11px] leading-relaxed text-slate-500">
            Flow: 50% teaser → full report unlocks free after WhatsApp/call
            booking. The candidate never downloads the rewritten resume —
            admin sends the free ATS resume + prep doc after booking.
          </p>

          {shipGateBlocked && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-800">
                <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
                Ship-gate BLOCKED — normal send is disabled
              </div>
              {shipGate.reasons.length > 0 ? (
                <ul className="list-disc space-y-0.5 pl-9 text-xs text-rose-800">
                  {shipGate.reasons.map((reason, i) => (
                    <li key={i}>{reason}</li>
                  ))}
                </ul>
              ) : (
                <p className="pl-6 text-xs text-rose-700">
                  No reasons returned — check the V2 Review tab in the dossier.
                </p>
              )}
              <label className="flex cursor-pointer items-start gap-2 pl-6 text-xs font-medium text-rose-900">
                <input
                  type="checkbox"
                  checked={overrideShipGate}
                  onChange={(e) => setOverrideShipGate(e.target.checked)}
                  className="mt-0.5 accent-rose-600"
                />
                <span>
                  I reviewed the block reasons and explicitly override the
                  ship gate for this delivery.
                </span>
              </label>
            </div>
          )}

          {/* Delivery Mode Segmented Toggle */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Delivery Mode
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
              <button
                type="button"
                onClick={() => handleDeliveryModeChange('full')}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  deliveryMode === 'full'
                    ? 'bg-[#15803D] font-semibold text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-[#0F172A]'
                }`}
              >
                Full Package (Report + Resume)
              </button>
              <button
                type="button"
                onClick={() => handleDeliveryModeChange('prep_doc_only')}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  deliveryMode === 'prep_doc_only'
                    ? 'bg-[#15803D] font-semibold text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-[#0F172A]'
                }`}
              >
                Prep Doc Only
              </button>
            </div>
          </div>

          {/* Channels */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#E2E8F0] p-3 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="accent-[#15803D]"
              />
              <Mail className="h-4 w-4 text-[#15803D]" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#0F172A]">Email</div>
                <div className="truncate text-[11px] text-slate-500">
                  {email || 'No email'}
                </div>
              </div>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#E2E8F0] p-3 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={sendWhatsApp}
                onChange={(e) => setSendWhatsApp(e.target.checked)}
                className="accent-[#10B981]"
              />
              <MessageSquare className="h-4 w-4 text-[#10B981]" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#0F172A]">
                  WhatsApp
                </div>
                <div className="font-mono-num truncate text-[11px] text-slate-500">
                  {phone || 'No phone'}
                </div>
              </div>
            </label>
          </div>

          {/* Deliver Attachments & Preset Pills */}
          <div className="space-y-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Delivery Content
              </span>
              {deliveryMode === 'full' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePreset('both')}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      activePreset === 'both'
                        ? 'bg-[#15803D] font-semibold text-white shadow-xs'
                        : 'border border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Both
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePreset('report')}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      activePreset === 'report'
                        ? 'bg-[#15803D] font-semibold text-white shadow-xs'
                        : 'border border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Report Only
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePreset('resume')}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      activePreset === 'resume'
                        ? 'bg-[#15803D] font-semibold text-white shadow-xs'
                        : 'border border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Resume Only
                  </button>
                </div>
              )}
            </div>

            {deliveryMode === 'full' && (
              <div className="grid gap-2 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 transition-colors ${
                    includeReport
                      ? 'border-emerald-200 bg-emerald-50/50 text-[#0F172A]'
                      : 'border-[#E2E8F0] bg-white text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={includeReport}
                    onChange={(e) => handleToggleReport(e.target.checked)}
                    className="accent-[#15803D]"
                  />
                  <div className="min-w-0 text-xs">
                    <div className="font-medium text-[#0F172A]">
                      Include Full Report (Link + PDF)
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      Live candidate report link
                    </div>
                  </div>
                </label>

                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 transition-colors ${
                    attachDocx
                      ? 'border-emerald-200 bg-emerald-50/50 text-[#0F172A]'
                      : 'border-[#E2E8F0] bg-white text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={attachDocx}
                    onChange={(e) => handleToggleResume(e.target.checked)}
                    className="accent-[#15803D]"
                  />
                  <div className="min-w-0 text-xs">
                    <div className="font-medium text-[#0F172A]">
                      Attach Updated ATS Resume (.docx)
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      Generated Word document
                    </div>
                  </div>
                </label>
              </div>
            )}

            <label
              className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 transition-colors ${
                includePrepDoc
                  ? 'border-emerald-200 bg-emerald-50/50 text-[#0F172A]'
                  : 'border-[#E2E8F0] bg-white text-slate-500 hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={includePrepDoc}
                disabled={deliveryMode === 'prep_doc_only'}
                onChange={(e) => handleTogglePrepDoc(e.target.checked)}
                className="accent-[#15803D]"
              />
              <div className="min-w-0 text-xs">
                <div className="flex flex-wrap items-center gap-1.5 font-medium text-[#0F172A]">
                  Include Interview Prep Doc (.pdf)
                  {prepSource && <Badge tone="sky">{prepSource}</Badge>}
                  {prep.present && prep.status && (
                    <Badge tone={prep.status === 'blocked' ? 'rose' : 'neutral'}>
                      {prep.statusLabel}
                    </Badge>
                  )}
                </div>
                <div className="truncate text-[11px] text-slate-500">
                  Attach custom Interview Defense &amp; Prep Doc PDF
                  {prep.present && prep.suggestedMetricCount !== null
                    ? ` · ${prep.suggestedMetricCount} suggested metrics`
                    : ''}
                  {prep.present && prep.prepCardCount !== null
                    ? ` · ${prep.prepCardCount} prep cards`
                    : ''}
                </div>
              </div>
            </label>
          </div>

          {/* Message Template */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-700">
                  Message Template
                </label>
                <select
                  value={selectedTpl}
                  onChange={(e) => {
                    const key = e.target.value;
                    setSelectedTpl(key);
                    const tpl = templates[key];
                    if (tpl) {
                      setMessage(
                        interpolateTemplate(tpl.body, {
                          name,
                          role: targetRole,
                          score,
                          reportUrl,
                        })
                      );
                    }
                  }}
                  className="h-7 rounded-md border border-[#E2E8F0] bg-[#F8FAF9] px-2 text-[11px] text-slate-700 focus:border-[#15803D] focus:outline-none"
                >
                  {Object.entries(templates).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label || k}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#15803D] hover:underline"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy text
                  </>
                )}
              </button>
            </div>
            <textarea
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAF9] p-3 text-xs leading-relaxed text-[#0F172A] focus:border-[#15803D] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4">
            {waDirectUrl ? (
              <a
                href={waDirectUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in WhatsApp Web
              </a>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" onClick={() => onClose?.()}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={shipGateBlocked && overrideShipGate ? 'danger' : 'primary'}
                disabled={
                  sending ||
                  (!sendEmail && !sendWhatsApp) ||
                  (!includeReport && !attachDocx && !includePrepDoc) ||
                  (shipGateBlocked && !overrideShipGate)
                }
              >
                <Send className="h-3.5 w-3.5" />
                {sending
                  ? 'Sending…'
                  : shipGateBlocked
                    ? overrideShipGate
                      ? 'Override & Send'
                      : 'Blocked by Ship Gate'
                    : 'Trigger Delivery'}
              </Button>
            </div>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
