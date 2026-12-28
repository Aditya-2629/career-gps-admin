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
} from 'lucide-react';
import { api } from '../../lib/api';
import { safeHref } from '../../lib/safeHref'; // Round28 reportUrl scheme guard
import { normalizeWhatsAppUrl } from '../../lib/format';
import {
  loadMessageTemplates,
  interpolateTemplate,
} from '../../lib/templates';
import { Button } from '../ui/Primitives';
import { chartNumber } from '../../lib/chartNumbers'; // Round62
import { useToast } from '../ui/ToastProvider';

export default function DeliveryModal({ candidate, onClose, onDelivered }) {
  const toast = useToast();
  // Round62: naam/email/phone/role/score/reportUrl array se candidate message fake
  const s62=(v)=>typeof v==='string'&&v.trim()?v.trim():'';
  const name = s62(candidate?.name) || s62(candidate?.fullName) || 'Candidate';
  const email = s62(candidate?.email);
  const phone = s62(candidate?.phone) || s62(candidate?.whatsapp);
  const targetRole = s62(candidate?.targetRole) || s62(candidate?.role) || 'your target role';
  const rawScore = candidate?.overallScore ?? candidate?.score ?? candidate?.atsScore ?? null;
  const score = rawScore==null ? null : (chartNumber(rawScore) || null);
  const rawId = candidate?.userId || candidate?._id || candidate?.id || '';
  const candidateId = s62(rawId) || (typeof rawId==='number'&&Number.isFinite(rawId)?String(rawId):'');
  const candidateAppBase = (
    import.meta.env.VITE_CANDIDATE_APP_URL ||
    'https://carrer-gps-asess.onrender.com'
  ).replace(/\/+$/, '');
  // Round28: candidate.reportUrl API se aata hai — unsafe scheme ho to
  // constructed report link hi jayega (message/WhatsApp mein bhi).
  const reportUrl =
    (s62(candidate?.reportUrl) && safeHref(s62(candidate?.reportUrl)) !== '#'
      ? safeHref(s62(candidate?.reportUrl))
      : null) ||
    (candidateId ? `${candidateAppBase}/report/${candidateId}` : `${candidateAppBase}/report`);

  const templates = loadMessageTemplates();
  const templateKeys = Object.keys(templates);
  const [selectedTpl, setSelectedTpl] = useState(
    templateKeys.includes('unlocked_delivery')
      ? 'unlocked_delivery'
      : templateKeys[0] || ''
  );

  // Round78: array email/phone Boolean() se send fake tha — string hi.
  const [sendEmail, setSendEmail] = useState(typeof email === 'string' && email.trim().length > 0);
  const [sendWhatsApp, setSendWhatsApp] = useState(typeof phone === 'string' && phone.trim().length > 0);
  const [includeReport, setIncludeReport] = useState(true);
  const [attachDocx, setAttachDocx] = useState(true);

  const activePreset =
    includeReport && attachDocx
      ? 'both'
      : includeReport
        ? 'report'
        : attachDocx
          ? 'resume'
          : 'custom';

  function buildDefaultMessage(hasReport, hasResume) {
    if (hasReport && hasResume) {
      return (
        templates.unlocked_delivery?.body
          ? interpolateTemplate(templates.unlocked_delivery.body, {
              name,
              role: targetRole,
              score,
              reportUrl,
            })
          : `Hi ${name}, your Crafture Career GPS Full Assessment Report and ATS-Optimized Resume (.docx) for ${targetRole}${score ? ` (Score: ${score}/100)` : ''} are now unlocked!\n\nView your full report: ${reportUrl}\n\nLet us know if you would like to schedule a 1:1 strategy walkthrough.`
      );
    }
    if (hasReport) {
      return `Hi ${name}, your Crafture Career GPS Full Assessment Report for ${targetRole}${score ? ` (Score: ${score}/100)` : ''} is now unlocked!\n\nView your full report: ${reportUrl}\n\nLet us know if you would like to schedule a 1:1 strategy walkthrough.`;
    }
    if (hasResume) {
      return `Hi ${name}, your ATS-optimized tailored resume (.docx) for ${targetRole}${score ? ` (Score: ${score}/100)` : ''} is ready and attached.\n\nLet us know if you would like to schedule a 1:1 strategy walkthrough.`;
    }
    return `Hi ${name}, here are your updated Career GPS documents for ${targetRole}.`;
  }

  const [message, setMessage] = useState(() => buildDefaultMessage(true, true));
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  function handlePreset(preset) {
    if (preset === 'both') {
      setIncludeReport(true);
      setAttachDocx(true);
      setMessage(buildDefaultMessage(true, true));
    } else if (preset === 'report') {
      setIncludeReport(true);
      setAttachDocx(false);
      setMessage(buildDefaultMessage(true, false));
    } else if (preset === 'resume') {
      setIncludeReport(false);
      setAttachDocx(true);
      setMessage(buildDefaultMessage(false, true));
    }
  }

  function handleToggleReport(checked) {
    setIncludeReport(checked);
    if (!checked && attachDocx) {
      handlePreset('resume');
    } else if (checked && !attachDocx) {
      handlePreset('report');
    } else if (checked && attachDocx) {
      handlePreset('both');
    }
  }

  function handleToggleResume(checked) {
    setAttachDocx(checked);
    if (!checked && includeReport) {
      handlePreset('report');
    } else if (checked && !includeReport) {
      handlePreset('resume');
    } else if (checked && includeReport) {
      handlePreset('both');
    }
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
    if (!includeReport && !attachDocx) {
      setError('Select at least one attachment: Full Report or Updated Resume.');
      return;
    }
    if (!sendEmail && !sendWhatsApp) {
      setError('Select at least one channel: Email or WhatsApp.');
      return;
    }
    setError('');
    setSuccess('');
    setSending(true);
    try {
      const leadId = candidate?._id || candidate?.id;
      await api.deliverLead(leadId, {
        channels: [
          ...(sendEmail ? ['email'] : []),
          ...(sendWhatsApp ? ['whatsapp'] : []),
        ],
        includeReport,
        attachDocx,
        includeResume: attachDocx,
        includeUpdatedDocx: attachDocx,
        message,
        email,
        phone,
        reportUrl: includeReport ? reportUrl : '',
      });
      setSuccess('Delivery triggered via backend.');
      toast.success(`Full report & assets dispatched for ${name}!`, 'Delivery Dispatched');
      onDelivered?.();
    } catch (err) {
      setError(err.message || 'Failed to trigger delivery.');
      toast.error(err.message || 'Failed to trigger delivery.', 'Delivery Error');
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
            </div>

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
                href={safeHref(waDirectUrl)}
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
                disabled={
                  sending ||
                  (!sendEmail && !sendWhatsApp) ||
                  (!includeReport && !attachDocx)
                }
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? 'Sending…' : 'Trigger Delivery'}
              </Button>
            </div>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
