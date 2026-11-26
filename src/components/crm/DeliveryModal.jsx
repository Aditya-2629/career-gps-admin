import React, { useState } from 'react';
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
import { normalizeWhatsAppUrl } from '../../lib/format';
import {
  loadMessageTemplates,
  interpolateTemplate,
} from '../../lib/templates';
import { Button } from '../ui/Primitives';

export default function DeliveryModal({ candidate, onClose, onDelivered }) {
  const name = candidate?.name || candidate?.fullName || 'Candidate';
  const email = candidate?.email || '';
  const phone = candidate?.phone || candidate?.whatsapp || '';
  const targetRole = candidate?.targetRole || candidate?.role || 'your target role';
  const score = candidate?.overallScore ?? candidate?.score ?? candidate?.atsScore ?? null;
  const candidateAppBase = (
    import.meta.env.VITE_CANDIDATE_APP_URL ||
    window.location.origin.replace(/:\d+$/, ':5173')
  ).replace(/\/+$/, '');
  const reportUrl =
    candidate?.reportUrl ||
    `${candidateAppBase}/report?userId=${
      candidate?.userId || candidate?._id || ''
    }`;

  const templates = loadMessageTemplates();
  const [selectedTpl, setSelectedTpl] = useState('unlocked_delivery');

  const defaultMessage = interpolateTemplate(
    templates.unlocked_delivery?.body,
    { name, role: targetRole, score, reportUrl }
  );

  const [sendEmail, setSendEmail] = useState(Boolean(email));
  const [sendWhatsApp, setSendWhatsApp] = useState(Boolean(phone));
  const [includeDocx, setIncludeDocx] = useState(true);
  const [message, setMessage] = useState(defaultMessage);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const waDirectUrl = normalizeWhatsAppUrl(phone, message);

  async function handleCopy() {
    await navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleSend(e) {
    e.preventDefault();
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
        includeUpdatedDocx: includeDocx,
        message,
        email,
        phone,
      });
      setSuccess('Delivery triggered via backend.');
      onDelivered?.();
    } catch (err) {
      setError(err.message || 'Failed to trigger delivery.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Send Full Report &amp; Updated Resume
            </h3>
            <p className="text-xs text-slate-500">
              Deliver unlocked report link and ATS .docx to {name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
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
                className="accent-[#6366F1]"
              />
              <Mail className="h-4 w-4 text-[#6366F1]" />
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

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={includeDocx}
              onChange={(e) => setIncludeDocx(e.target.checked)}
              className="accent-[#6366F1]"
            />
            Attach / include Updated ATS Resume (`.docx`)
          </label>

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
                  className="h-7 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px] text-slate-700 focus:border-[#6366F1] focus:outline-none"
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
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#6366F1] hover:underline"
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
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#0F172A] focus:border-[#6366F1] focus:bg-white focus:outline-none"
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
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={sending || (!sendEmail && !sendWhatsApp)}
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? 'Sending…' : 'Trigger Delivery'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
