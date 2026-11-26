import React, { useEffect, useState, useCallback } from 'react';
import {
  EyeOff,
  Eye,
  Save,
  CheckCircle2,
  PhoneCall,
  Link2,
  HardDrive,
  Trash2,
  ShieldAlert,
  Copy,
  Check,
  Webhook,
  MessageSquare,
} from 'lucide-react';
import { api, getApiBaseUrl } from '../lib/api';
import {
  loadMessageTemplates,
  saveMessageTemplates,
} from '../lib/templates';
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  ErrorBanner,
} from '../components/ui/Primitives';

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const [teaserModeEnabled, setTeaserModeEnabled] = useState(true);
  const [teaserPercentage, setTeaserPercentage] = useState(50);
  const [bookingUrl, setBookingUrl] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [fomoHeadline, setFomoHeadline] = useState('');
  const [fomoCtaLabel, setFomoCtaLabel] = useState('');
  const [aiPaused, setAiPaused] = useState(false);

  // MongoDB Storage Meter
  const [storage, setStorage] = useState(null);
  const [storageError, setStorageError] = useState('');
  const [purging, setPurging] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [templates, setTemplates] = useState(() => loadMessageTemplates());
  const [savingTpl, setSavingTpl] = useState(false);

  const webhookUrl = `${getApiBaseUrl()}/api/webhooks/booking`;

  const loadSettings = useCallback(async () => {
    setError('');
    setStorageError('');
    try {
      const [setRes, storRes] = await Promise.allSettled([
        api.getSettings(),
        api.getSystemStorage(),
      ]);

      if (setRes.status === 'fulfilled') {
        const res = setRes.value;
        const s = res?.data || res?.settings || res || {};
        if (typeof s.teaserModeEnabled === 'boolean') {
          setTeaserModeEnabled(s.teaserModeEnabled);
        }
        if (s.teaserVisiblePercent != null || s.teaserPercentage != null) {
          setTeaserPercentage(
            Number(s.teaserVisiblePercent ?? s.teaserPercentage)
          );
        }
        setBookingUrl(s.callBookingUrl || s.bookingUrl || s.calendlyUrl || '');
        setWhatsappNumber(
          s.whatsappCtaNumber || s.whatsappNumber || s.supportPhone || ''
        );
        setFomoHeadline(s.ctaHeadline || s.fomoHeadline || '');
        setFomoCtaLabel(s.ctaButtonLabel || s.fomoCtaLabel || '');
        if (typeof s.aiPaused === 'boolean') {
          setAiPaused(s.aiPaused);
        }
        if (s.messageTemplates && typeof s.messageTemplates === 'object') {
          const merged = { ...loadMessageTemplates(), ...s.messageTemplates };
          setTemplates(merged);
          saveMessageTemplates(merged);
        }
      } else {
        setError(setRes.reason?.message || 'Failed to load system settings.');
      }

      if (storRes.status === 'fulfilled') {
        setStorage(storRes.value?.data || storRes.value);
      } else {
        setStorageError(
          storRes.reason?.message || 'Storage telemetry unavailable.'
        );
      }
    } catch (err) {
      setError(err.message || 'Failed to load system settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      await api.updateSettings({
        teaserModeEnabled,
        teaserPercentage: Number(teaserPercentage),
        callBookingUrl: bookingUrl.trim(),
        whatsappCtaNumber: whatsappNumber.trim(),
        fomoHeadline: fomoHeadline.trim(),
        fomoCtaLabel: fomoCtaLabel.trim(),
        aiPaused,
      });
      setSavedMsg('System, Teaser & AI Guardrail settings saved.');
    } catch (err) {
      setError(err.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handlePurgeSessions() {
    setPurging(true);
    setError('');
    setSavedMsg('');
    try {
      const res = await api.cleanupOldSessions();
      setSavedMsg(
        res?.message ||
          `Purged ${res?.deletedCount ?? 0} old visitor sessions.`
      );
      await loadSettings();
    } catch (err) {
      setError(err.message || 'Failed to purge old visitor sessions.');
    } finally {
      setPurging(false);
    }
  }

  async function handleCopyWebhook() {
    await navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 1800);
  }

  async function handleSaveTemplates() {
    setSavingTpl(true);
    setError('');
    setSavedMsg('');
    saveMessageTemplates(templates);
    try {
      await api.updateSettings({ messageTemplates: templates });
      setSavedMsg('WhatsApp & Email templates saved.');
    } catch {
      setSavedMsg('Templates saved locally.');
    } finally {
      setSavingTpl(false);
    }
  }

  const usedMb = Number(
    storage?.usedMb ?? storage?.storageMb ?? storage?.dataSizeMb ?? 0
  );
  const limitMb = Number(storage?.limitMb ?? 512);
  const usedPct = Math.min(100, Math.max(0, (usedMb / limitMb) * 100));
  const meterColor =
    usedPct >= 85
      ? 'bg-rose-500'
      : usedPct >= 65
        ? 'bg-amber-500'
        : 'bg-[#10B981]';

  return (
    <div className="space-y-5">
      <SectionHeader
        title="System & Teaser Controls"
        subtitle="Manage global 50% Teaser Blur mode, AI pause guardrail, MongoDB storage, and booking webhooks"
      />

      <ErrorBanner error={error} onRetry={loadSettings} />

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      {loading ? (
        <Surface className="p-6">
          <Skeleton className="h-64 w-full" />
        </Surface>
      ) : (
        <div className="space-y-5">
          <form onSubmit={handleSave} className="grid gap-5 lg:grid-cols-12">
            {/* Teaser Mode & AI Guardrail Card */}
            <Surface className="space-y-5 p-6 lg:col-span-7">
              <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-[#0F172A]">
                      50% Teaser &amp; Blur Gate
                    </h2>
                    <Badge tone={teaserModeEnabled ? 'amber' : 'emerald'}>
                      {teaserModeEnabled ? 'Teaser Active' : 'Full Access'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    When enabled, new candidate reports blur the bottom{' '}
                    {100 - teaserPercentage}% of insights until unlocked by an
                    admin or after a booked strategy call.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={teaserModeEnabled}
                  onClick={() => setTeaserModeEnabled((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    teaserModeEnabled ? 'bg-[#6366F1]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      teaserModeEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-700">
                    Visible Teaser Percentage
                  </label>
                  <span className="font-mono-num font-semibold text-[#6366F1]">
                    {teaserPercentage}% visible / {100 - teaserPercentage}% blurred
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={90}
                  step={5}
                  value={teaserPercentage}
                  onChange={(e) => setTeaserPercentage(Number(e.target.value))}
                  disabled={!teaserModeEnabled}
                  className="w-full accent-[#6366F1] disabled:opacity-50"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <Link2 className="h-3.5 w-3.5 text-slate-400" />
                    Calendly / Call Booking URL
                  </label>
                  <input
                    type="url"
                    value={bookingUrl}
                    onChange={(e) => setBookingUrl(e.target.value)}
                    placeholder="https://cal.com/crafture/career-gps"
                    className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#6366F1] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <PhoneCall className="h-3.5 w-3.5 text-slate-400" />
                    WhatsApp Concierge Number
                  </label>
                  <input
                    type="text"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="font-mono-num h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#6366F1] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  FOMO CTA Headline
                </label>
                <input
                  type="text"
                  value={fomoHeadline}
                  onChange={(e) => setFomoHeadline(e.target.value)}
                  placeholder="Unlock your full 4-Phase Career GPS & ATS-ready DOCX"
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#6366F1] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  FOMO CTA Button Label
                </label>
                <input
                  type="text"
                  value={fomoCtaLabel}
                  onChange={(e) => setFomoCtaLabel(e.target.value)}
                  placeholder="Book 15-Min Strategy Call to Unlock"
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#6366F1] focus:outline-none"
                />
              </div>

              {/* AI Engine Guardrail */}
              <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      aiPaused ? 'text-rose-600' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                      <span>AI Engine Guardrail: Pause New AI Assessments</span>
                      <Badge tone={aiPaused ? 'rose' : 'emerald'}>
                        {aiPaused ? 'Paused' : 'Live'}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Emergency kill-switch to halt new OpenRouter/LLM runs
                      during quota spikes.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={aiPaused}
                  onClick={() => setAiPaused((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    aiPaused ? 'bg-rose-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      aiPaused ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
                <Button type="submit" disabled={saving}>
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Saving…' : 'Save Settings'}
                </Button>
              </div>
            </Surface>

            {/* Right Column: Gate Preview + Storage Meter + Booking Webhook */}
            <div className="space-y-5 lg:col-span-5">
              {/* MongoDB Free-Tier Storage Meter */}
              <Surface className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HardDrive className="h-4 w-4 text-[#6366F1]" />
                    <h2 className="text-sm font-semibold text-[#0F172A]">
                      MongoDB Free-Tier Storage
                    </h2>
                  </div>
                  <span className="font-mono-num text-xs font-semibold text-[#0F172A]">
                    {usedMb.toFixed(1)} MB / {limitMb} MB
                  </span>
                </div>

                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${meterColor}`}
                    style={{ width: `${usedPct}%` }}
                  />
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-mono-num">
                    {usedPct.toFixed(1)}% utilized
                  </span>
                  {storageError && (
                    <span className="text-amber-700">{storageError}</span>
                  )}
                </div>

                <div className="mt-4 flex justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handlePurgeSessions}
                    disabled={purging}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    {purging ? 'Purging…' : 'Purge Old Visitor Sessions'}
                  </Button>
                </div>
              </Surface>

              {/* Booking Webhook URL */}
              <Surface className="p-5">
                <div className="mb-2 flex items-center gap-2">
                  <Webhook className="h-4 w-4 text-[#7C3AED]" />
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Booking Webhook URL
                  </h2>
                </div>
                <p className="mb-2.5 text-xs text-slate-500">
                  Paste into SuperProfile or Calendly to auto-mark leads as Call
                  Booked.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={webhookUrl}
                    className="font-mono-num h-8 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[11px] text-slate-700 focus:outline-none"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleCopyWebhook}
                  >
                    {copiedWebhook ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              </Surface>

              {/* Live Preview Card */}
              <Surface className="p-5">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {teaserModeEnabled ? (
                    <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  Candidate Report Gate Preview
                </div>

                <div className="relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="space-y-2">
                    <div className="h-3 w-1/2 rounded bg-slate-300" />
                    <div className="h-2.5 w-full rounded bg-slate-200" />
                    <div className="h-2.5 w-5/6 rounded bg-slate-200" />
                  </div>

                  <div
                    className={`mt-4 space-y-2 transition-all ${
                      teaserModeEnabled ? 'blur-[4px] select-none' : ''
                    }`}
                  >
                    <div className="h-10 rounded-lg border border-[#E2E8F0] bg-white" />
                    <div className="h-10 rounded-lg border border-[#E2E8F0] bg-white" />
                  </div>

                  {teaserModeEnabled && (
                    <div className="mt-4 rounded-lg border border-indigo-200 bg-white p-3.5 text-center shadow-sm">
                      <div className="text-xs font-semibold text-[#0F172A]">
                        {fomoHeadline ||
                          'Unlock your full 4-Phase Career GPS & ATS-ready DOCX'}
                      </div>
                      <div className="mt-2 inline-flex rounded-lg bg-[#6366F1] px-3 py-1.5 text-[11px] font-medium text-white">
                        {fomoCtaLabel || 'Book 15-Min Strategy Call to Unlock'}
                      </div>
                    </div>
                  )}
                </div>
              </Surface>
            </div>
          </form>

          {/* WhatsApp & Email Templates Editor */}
          <Surface className="p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-[#6366F1]" />
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    WhatsApp &amp; Email Templates
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Available placeholders:{' '}
                  <code className="font-mono-num rounded bg-slate-100 px-1 py-0.5 text-[11px]">
                    {'{{name}}'}
                  </code>
                  ,{' '}
                  <code className="font-mono-num rounded bg-slate-100 px-1 py-0.5 text-[11px]">
                    {'{{role}}'}
                  </code>
                  ,{' '}
                  <code className="font-mono-num rounded bg-slate-100 px-1 py-0.5 text-[11px]">
                    {'{{score}}'}
                  </code>
                  ,{' '}
                  <code className="font-mono-num rounded bg-slate-100 px-1 py-0.5 text-[11px]">
                    {'{{reportUrl}}'}
                  </code>
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveTemplates}
                disabled={savingTpl}
              >
                <Save className="h-3.5 w-3.5" />
                {savingTpl ? 'Saving…' : 'Save Templates'}
              </Button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {Object.entries(templates).map(([key, tpl]) => (
                <div
                  key={key}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {tpl.label || key}
                    </span>
                    <span className="font-mono-num text-[10px] text-slate-400">
                      {key}
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    value={tpl.body || ''}
                    onChange={(e) =>
                      setTemplates((prev) => ({
                        ...prev,
                        [key]: { ...prev[key], body: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-xs leading-relaxed text-[#0F172A] focus:border-[#6366F1] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </Surface>
        </div>
      )}
    </div>
  );
}
