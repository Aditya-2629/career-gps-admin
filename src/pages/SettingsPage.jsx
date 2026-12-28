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
  Plus,
  Share2,
  Globe,
  Users,
  Upload,
  X,
  Linkedin,
  Instagram,
  Youtube,
  ExternalLink,
} from 'lucide-react';
import { api, getApiBaseUrl } from '../lib/api';
import { isPublicHttpsImageUrl } from '../lib/publicHttpsImageUrl.js'; // Round29 private-host logo guard
import { setFxRate, useFxRate } from '../lib/fxRate';
import { chartNumber } from '../lib/chartNumbers'; // Round58 array/true teaser/fx/storage fake nahi
import { useToast } from '../components/ui/ToastProvider';
import {
  loadMessageTemplates,
  saveMessageTemplates,
  normalizeTemplates,
} from '../lib/templates';
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  ErrorBanner,
} from '../components/ui/Primitives';

const DEFAULT_SOCIAL_LINKS_CONFIG = {
  enabled: true,
  communityEnabled: false,
  communityLabel: 'Join Career GPS Community',
  communityUrl: '',
  items: [
    {
      id: 'linkedin',
      label: 'LinkedIn',
      url: '',
      icon: 'linkedin',
      logoUrl: '',
      enabled: false,
    },
    {
      id: 'instagram',
      label: 'Instagram',
      url: '',
      icon: 'instagram',
      logoUrl: '',
      enabled: false,
    },
    {
      id: 'youtube',
      label: 'YouTube',
      url: '',
      icon: 'youtube',
      logoUrl: '',
      enabled: false,
    },
    {
      id: 'website',
      label: 'Website',
      url: '',
      icon: 'website',
      logoUrl: '',
      enabled: false,
    },
  ],
};

const s73=(v)=>typeof v==='string'?v:''; // Round73 array label/url/icon asal social link fake ya save-trim crash nahi
function normalizeSocialLinksConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SOCIAL_LINKS_CONFIG,
      items: DEFAULT_SOCIAL_LINKS_CONFIG.items.map((l) => ({ ...l })),
    };
  }
  const sourceItems = Array.isArray(raw.items)
    ? raw.items
    : Array.isArray(raw.links)
      ? raw.links
      : null;

  const items = sourceItems
    ? sourceItems.map((item, idx) => ({
        id: s73(item?.id) || `link_${idx}_${Date.now()}`,
        label: s73(item?.label),
        url: s73(item?.url),
        icon: s73(item?.icon) || 'custom',
        logoUrl: s73(item?.logoUrl),
        enabled: item.enabled === true, // Round76: array enabled toggle fake nahi
      }))
    : DEFAULT_SOCIAL_LINKS_CONFIG.items.map((l) => ({ ...l }));

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    communityEnabled:
      typeof raw.communityEnabled === 'boolean'
        ? raw.communityEnabled
        : raw.community?.enabled === true, // Round76
    communityLabel:
      s73(raw.communityLabel) ||
      s73(raw.community?.label) ||
      DEFAULT_SOCIAL_LINKS_CONFIG.communityLabel,
    communityUrl: s73(raw.communityUrl) || s73(raw.community?.url),
    items,
  };
}

function SocialIconPreview({ icon, logoUrl, label }) {
  // Round28 claim public https tha par code sirf https: dekhta tha —
  // https://169.254.x / localhost. admin browser se fetch ho jaata tha.
  // Round29 asal public-https guard (assessment mirror).
  if (typeof logoUrl === 'string' && logoUrl && isPublicHttpsImageUrl(logoUrl.trim())) {
    return (
      <img
        src={logoUrl.trim()}
        referrerPolicy="no-referrer"
        alt={s73(label) || 'Custom logo'}
        className="h-5 w-5 shrink-0 rounded object-contain"
      />
    );
  }
  const cls = 'h-4 w-4 text-slate-600';
  switch (icon) {
    case 'linkedin':
      return <Linkedin className={cls} />;
    case 'instagram':
      return <Instagram className={cls} />;
    case 'youtube':
      return <Youtube className={cls} />;
    case 'website':
      return <Globe className={cls} />;
    default:
      return <ExternalLink className={cls} />;
  }
}

export default function SettingsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [mainSavedOk, setMainSavedOk] = useState(false);

  const [teaserModeEnabled, setTeaserModeEnabled] = useState(true);
  const [teaserPercentage, setTeaserPercentage] = useState(50);
  const [bookingUrl, setBookingUrl] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [fomoHeadline, setFomoHeadline] = useState('');
  const [ctaSubtext, setCtaSubtext] = useState('');
  const [fomoCtaLabel, setFomoCtaLabel] = useState('');
  const [aiPaused, setAiPaused] = useState(false);

  // MongoDB Storage Meter
  const [storage, setStorage] = useState(null);
  const [storageError, setStorageError] = useState('');
  const [purging, setPurging] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [templates, setTemplates] = useState(() => loadMessageTemplates());
  const [savingTpl, setSavingTpl] = useState(false);
  const [tplSavedOk, setTplSavedOk] = useState(false);
  const [socialLinksConfig, setSocialLinksConfig] = useState(() =>
    normalizeSocialLinksConfig(null)
  );
  const [savingSocial, setSavingSocial] = useState(false);
  const [socialSavedOk, setSocialSavedOk] = useState(false);

  // Currency & FX Rate
  const liveFxRate = useFxRate();
  const [autoSyncFx, setAutoSyncFx] = useState(false);
  const [manualFxRate, setManualFxRate] = useState('94');
  const [savingFx, setSavingFx] = useState(false);
  const [fxSavedOk, setFxSavedOk] = useState(false);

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
            chartNumber(s.teaserVisiblePercent ?? s.teaserPercentage)
          );
        }
        setBookingUrl(s.callBookingUrl || s.bookingUrl || s.calendlyUrl || '');
        setWhatsappNumber(
          s.whatsappCtaNumber || s.whatsappNumber || s.supportPhone || ''
        );
        setFomoHeadline(s.ctaHeadline || s.fomoHeadline || '');
        setCtaSubtext(s.ctaSubtext || s.fomoSubtext || '');
        setFomoCtaLabel(s.ctaButtonLabel || s.fomoCtaLabel || '');
        if (typeof s.aiPaused === 'boolean') {
          setAiPaused(s.aiPaused);
        }
        if (s.messageTemplates && typeof s.messageTemplates === 'object') {
          const merged = normalizeTemplates({
            ...loadMessageTemplates(),
            ...normalizeTemplates(s.messageTemplates),
          });
          setTemplates(merged);
          saveMessageTemplates(merged);
        }
        if (s.socialLinksConfig && typeof s.socialLinksConfig === 'object') {
          setSocialLinksConfig(normalizeSocialLinksConfig(s.socialLinksConfig));
        }
        // Hydrate FX rate
        if (typeof s.autoSyncFxRate === 'boolean') {
          setAutoSyncFx(s.autoSyncFxRate);
        }
        const savedRate = chartNumber(s.usdToInrRate);
        if (Number.isFinite(savedRate) && savedRate > 0) {
          setManualFxRate(String(savedRate));
          setFxRate(savedRate);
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
        teaserPercentage: chartNumber(teaserPercentage),
        callBookingUrl: bookingUrl.trim(),
        whatsappCtaNumber: whatsappNumber.trim(),
        fomoHeadline: fomoHeadline.trim(),
        ctaSubtext: ctaSubtext.trim(),
        fomoCtaLabel: fomoCtaLabel.trim(),
        aiPaused,
      });
      setSavedMsg('System, Teaser & AI Guardrail settings saved.');
      setMainSavedOk(true);
      setTimeout(() => setMainSavedOk(false), 3000);
      toast.success('System, Teaser & AI Guardrail settings saved!', 'Settings Saved');
    } catch (err) {
      setError(err.message || 'Failed to save settings.');
      toast.error(err.message || 'Failed to save settings.');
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
    toast.success('Cal.com webhook URL copied to clipboard!', 'Copied');
    setTimeout(() => setCopiedWebhook(false), 1800);
  }

  async function handleSaveFxRate() {
    const r = chartNumber(manualFxRate);
    if (!Number.isFinite(r) || r <= 0) {
      setError('Enter a valid positive exchange rate.');
      return;
    }
    setSavingFx(true);
    setFxSavedOk(false);
    setError('');
    setSavedMsg('');
    try {
      await api.updateSettings({
        autoSyncFxRate: autoSyncFx,
        usdToInrRate: r,
      });
      setFxRate(r);
      setFxSavedOk(true);
      setSavedMsg(`USD → INR rate set to ₹${r}. All ₹ figures updated.`);
      toast.success(`USD → INR rate set to ₹${r}. All ₹ figures updated.`, 'FX Rate Saved');
      setTimeout(() => setFxSavedOk(false), 3000);
    } catch (err) {
      setError(err.message || 'Failed to save exchange rate.');
      toast.error(err.message || 'Failed to save exchange rate.');
    } finally {
      setSavingFx(false);
    }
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
      setTplSavedOk(true);
      setTimeout(() => setTplSavedOk(false), 3000);
      setSavingTpl(false);
    }
  }

  async function handleSaveSocialLinks() {
    setSavingSocial(true);
    setSocialSavedOk(false);
    setError('');
    setSavedMsg('');
    try {
      const payload = {
        enabled: socialLinksConfig.enabled === true, // Round76
        communityEnabled: socialLinksConfig.communityEnabled === true, // Round76
        communityLabel: s73(socialLinksConfig.communityLabel).trim(),
        communityUrl: s73(socialLinksConfig.communityUrl).trim(),
        items: socialLinksConfig.items.map((item) => ({
          ...item,
          label: s73(item.label).trim(),
          url: s73(item.url).trim(),
          logoUrl: s73(item.logoUrl).trim(),
        })),
      };
      const res = await api.updateSettings({ socialLinksConfig: payload });
      const returnedConfig =
        res?.data?.socialLinksConfig ||
        res?.settings?.socialLinksConfig ||
        res?.socialLinksConfig;
      setSocialLinksConfig(
        normalizeSocialLinksConfig(returnedConfig || payload)
      );
      setSocialSavedOk(true);
      setSavedMsg('Social Media & Community Links saved.');
      setTimeout(() => setSocialSavedOk(false), 3000);
    } catch (err) {
      setError(err.message || 'Failed to save social links.');
    } finally {
      setSavingSocial(false);
    }
  }

  function updateSocialLink(id, patch) {
    setSocialLinksConfig((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  }

  function handleAddCustomSocialLink() {
    setSocialLinksConfig((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `custom_${Date.now()}`,
          label: 'Custom Link',
          url: '',
          icon: 'custom',
          logoUrl: '',
          enabled: true,
        },
      ],
    }));
  }

  function handleDeleteSocialLink(id) {
    setSocialLinksConfig((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
    }));
  }

  function handleLogoFileUpload(id, file) {
    if (!file) return;
    if (file.size > 300 * 1024) {
      setError('Custom logo image must be under 300 KB for PDF compatibility.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSocialLink(id, { logoUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  const usedMb = chartNumber(
    storage?.usedMb ?? storage?.storageMb ?? storage?.dataSizeMb ?? 0
  );
  const limitMb = chartNumber(storage?.limitMb ?? 512) || 512;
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
        subtitle="Teaser gate, AI guardrail, storage, webhooks & templates"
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
                    Blurs the bottom {100 - teaserPercentage}% of new reports
                    until unlocked.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={teaserModeEnabled}
                  onClick={() => setTeaserModeEnabled((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    teaserModeEnabled ? 'bg-[#15803D]' : 'bg-slate-300'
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
                  <span className="font-mono-num font-semibold text-[#15803D]">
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
                  className="w-full accent-[#15803D] disabled:opacity-50"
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
                    className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#15803D] focus:outline-none"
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
                    className="font-mono-num h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#15803D] focus:outline-none"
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
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#15803D] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  FOMO Modal Message (Subtext)
                </label>
                <textarea
                  rows={3}
                  value={ctaSubtext}
                  onChange={(e) => setCtaSubtext(e.target.value)}
                  placeholder="Book a free 1-on-1 session to unlock all bullet rewrites and your ATS resume."
                  className="w-full rounded-lg border border-[#E2E8F0] p-2.5 text-xs leading-relaxed text-[#0F172A] placeholder:text-slate-400 focus:border-[#15803D] focus:outline-none"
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
                  className="h-9 w-full rounded-lg border border-[#E2E8F0] px-3 text-xs focus:border-[#15803D] focus:outline-none"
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
                      Kill-switch: halts new LLM runs during quota spikes.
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

              <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] pt-4">
                {mainSavedOk && (
                  <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Saved
                  </span>
                )}
                <Button type="submit" disabled={saving}>
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Saving…' : mainSavedOk ? 'Saved' : 'Save Settings'}
                </Button>
              </div>
            </Surface>

            {/* Right Column: Gate Preview + Storage Meter + Booking Webhook */}
            <div className="space-y-5 lg:col-span-5">
              {/* MongoDB Free-Tier Storage Meter */}
              <Surface className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HardDrive className="h-4 w-4 text-[#15803D]" />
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
                  <Webhook className="h-4 w-4 text-[#15803D]" />
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Booking Webhook URL
                  </h2>
                </div>
                <p className="mb-2.5 text-xs text-slate-500">
                  Paste into Calendly to auto-mark leads as Call Booked.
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
                    <div className="mt-4 rounded-lg border border-emerald-200 bg-white p-3.5 text-center shadow-sm">
                      <div className="text-xs font-semibold text-[#0F172A]">
                        {fomoHeadline ||
                          'Unlock your full 4-Phase Career GPS & ATS-ready DOCX'}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                        {ctaSubtext ||
                          'Book a free 1-on-1 session to unlock all bullet rewrites and your ATS resume.'}
                      </p>
                      <div className="mt-2.5 inline-flex rounded-lg bg-[#15803D] px-3 py-1.5 text-[11px] font-medium text-white">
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
                  <MessageSquare className="h-4 w-4 text-[#15803D]" />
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
              <div className="flex items-center gap-2">
                {tplSavedOk && (
                  <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Saved
                  </span>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const key = `custom_${Date.now()}`;
                    setTemplates((prev) => ({
                      ...prev,
                      [key]: {
                        key,
                        label: 'New Custom Template',
                        channel: 'WhatsApp',
                        subject: '',
                        body: 'Hi {{name}}, ',
                      },
                    }));
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Template
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveTemplates}
                  disabled={savingTpl}
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingTpl ? 'Saving…' : tplSavedOk ? 'Saved' : 'Save Templates'}
                </Button>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {Object.entries(templates).map(([key, tpl]) => (
                <div
                  key={key}
                  className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={tpl.label || ''}
                      onChange={(e) =>
                        setTemplates((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], label: e.target.value },
                        }))
                      }
                      className="h-7 flex-1 rounded border border-[#E2E8F0] bg-white px-2 text-xs font-semibold text-[#0F172A] focus:border-[#15803D] focus:outline-none"
                    />
                    <select
                      value={tpl.channel || 'WhatsApp'}
                      onChange={(e) =>
                        setTemplates((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], channel: e.target.value },
                        }))
                      }
                      className="h-7 rounded border border-[#E2E8F0] bg-white px-2 text-[11px] text-slate-700"
                    >
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Email">Email</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setTemplates((prev) => {
                          const next = { ...prev };
                          delete next[key];
                          return next;
                        })
                      }
                      className="cursor-pointer rounded border border-[#E2E8F0] bg-white p-1 text-rose-500 hover:bg-rose-50"
                      title="Delete Template"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {tpl.channel === 'Email' && (
                    <input
                      type="text"
                      value={tpl.subject || ''}
                      onChange={(e) =>
                        setTemplates((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], subject: e.target.value },
                        }))
                      }
                      placeholder="Email subject line…"
                      className="h-7 w-full rounded border border-[#E2E8F0] bg-white px-2 text-[11px] text-slate-700 focus:border-[#15803D] focus:outline-none"
                    />
                  )}

                  <textarea
                    rows={4}
                    value={tpl.body || ''}
                    onChange={(e) =>
                      setTemplates((prev) => ({
                        ...prev,
                        [key]: { ...prev[key], body: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-xs leading-relaxed text-[#0F172A] focus:border-[#15803D] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </Surface>

          {/* Currency & Exchange Rate Card */}
          <Surface className="p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base leading-none">₹</span>
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Currency &amp; Exchange Rate (USD → INR)
                  </h2>
                  <Badge tone="slate">
                    Live: ₹{liveFxRate}/USD
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Sets every ₹ figure across the console.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-4">
              {/* Auto-Sync Toggle */}
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium text-slate-700">
                  Auto-Sync Live USD/INR Rate
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSyncFx}
                  onClick={() => setAutoSyncFx((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    autoSyncFx ? 'bg-[#15803D]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      autoSyncFx ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
                <Badge tone={autoSyncFx ? 'emerald' : 'slate'}>
                  {autoSyncFx ? 'Auto (Live FX API)' : 'Manual'}
                </Badge>
              </div>

              {/* Rate Input */}
              <div className="flex items-end gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    USD to INR Rate (₹)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-slate-500">₹</span>
                    <input
                      type="number"
                      min={1}
                      step={0.01}
                      value={manualFxRate}
                      onChange={(e) => setManualFxRate(e.target.value)}
                      disabled={autoSyncFx}
                      placeholder="94"
                      className="font-mono-num h-9 w-28 rounded-lg border border-[#E2E8F0] px-2.5 text-sm text-[#0F172A] focus:border-[#15803D] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <span className="text-xs text-slate-400">/ USD</span>
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={handleSaveFxRate}
                  disabled={savingFx}
                >
                  {fxSavedOk ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      Saved
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      {savingFx ? 'Saving…' : 'Save Rate'}
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Surface>

          {/* Social Media & Community Links Manager */}
          <Surface className="space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <Share2 className="h-4 w-4 text-[#15803D]" />
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Social Media &amp; Community Links
                  </h2>
                  <Badge tone={socialLinksConfig.enabled ? 'emerald' : 'slate'}>
                    {socialLinksConfig.enabled ? 'Visible on Reports' : 'Hidden'}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Links shown in candidate web reports and PDFs.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <span>Show Social &amp; Community Links on Reports &amp; PDFs</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={socialLinksConfig.enabled}
                    onClick={() =>
                      setSocialLinksConfig((prev) => ({
                        ...prev,
                        enabled: !prev.enabled,
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      socialLinksConfig.enabled ? 'bg-[#15803D]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                        socialLinksConfig.enabled
                          ? 'translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </label>
              </div>
            </div>

            {/* Community Row */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#15803D]" />
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Community CTA Row
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={socialLinksConfig.communityEnabled}
                  onClick={() =>
                    setSocialLinksConfig((prev) => ({
                      ...prev,
                      communityEnabled: !prev.communityEnabled,
                    }))
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    socialLinksConfig.communityEnabled
                      ? 'bg-[#15803D]'
                      : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      socialLinksConfig.communityEnabled
                        ? 'translate-x-4'
                        : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Button Label
                  </label>
                  <input
                    type="text"
                    value={socialLinksConfig.communityLabel}
                    onChange={(e) =>
                      setSocialLinksConfig((prev) => ({
                        ...prev,
                        communityLabel: e.target.value,
                      }))
                    }
                    placeholder="Join Career GPS Community"
                    className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs focus:border-[#15803D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Community URL
                  </label>
                  <input
                    type="url"
                    value={socialLinksConfig.communityUrl}
                    onChange={(e) =>
                      setSocialLinksConfig((prev) => ({
                        ...prev,
                        communityUrl: e.target.value,
                      }))
                    }
                    placeholder="https://chat.whatsapp.com/..."
                    className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs focus:border-[#15803D] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Social Links List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">
                  Social Links ({socialLinksConfig.items.length})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleAddCustomSocialLink}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Custom Link
                </Button>
              </div>

              <div className="space-y-2.5">
                {socialLinksConfig.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div className="grid items-center gap-3 md:grid-cols-12">
                      {/* Toggle + Live 20x20 Preview */}
                      <div className="flex items-center gap-2.5 md:col-span-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.enabled}
                          onClick={() =>
                            updateSocialLink(item.id, { enabled: !item.enabled })
                          }
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                            item.enabled ? 'bg-[#15803D]' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                              item.enabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                        <div
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-white"
                          title="Live 20x20 icon preview"
                        >
                          <SocialIconPreview
                            icon={item.icon}
                            logoUrl={item.logoUrl}
                            label={item.label}
                          />
                        </div>
                      </div>

                      {/* Label */}
                      <div className="md:col-span-2">
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) =>
                            updateSocialLink(item.id, { label: e.target.value })
                          }
                          placeholder="Label"
                          className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#15803D] focus:outline-none"
                        />
                      </div>

                      {/* URL */}
                      <div className="md:col-span-3">
                        <input
                          type="url"
                          value={item.url}
                          onChange={(e) =>
                            updateSocialLink(item.id, { url: e.target.value })
                          }
                          placeholder="https://..."
                          className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs focus:border-[#15803D] focus:outline-none"
                        />
                      </div>

                      {/* Icon Selector */}
                      <div className="md:col-span-2">
                        <select
                          value={item.icon}
                          onChange={(e) =>
                            updateSocialLink(item.id, { icon: e.target.value })
                          }
                          className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs text-slate-700 focus:border-[#15803D] focus:outline-none"
                        >
                          <option value="linkedin">linkedin</option>
                          <option value="instagram">instagram</option>
                          <option value="youtube">youtube</option>
                          <option value="website">website</option>
                          <option value="custom">custom</option>
                        </select>
                      </div>

                      {/* Custom Logo URL / Upload + Delete */}
                      <div className="flex items-center gap-1.5 md:col-span-3">
                        <input
                          type="text"
                          value={item.logoUrl || ''}
                          onChange={(e) =>
                            updateSocialLink(item.id, {
                              logoUrl: e.target.value,
                            })
                          }
                          placeholder="Custom logo PNG/JPG URL"
                          className="h-8 min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] focus:border-[#15803D] focus:outline-none"
                        />
                        {item.logoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSocialLink(item.id, { logoUrl: '' })
                            }
                            className="cursor-pointer rounded border border-[#E2E8F0] bg-white p-1.5 text-slate-400 hover:text-slate-700"
                            title="Clear custom logo"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <label
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          title="Upload PNG/JPG (converted to base64)"
                        >
                          <Upload className="h-3 w-3" />
                          <span className="hidden sm:inline">Upload</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              handleLogoFileUpload(item.id, file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDeleteSocialLink(item.id)}
                          className="cursor-pointer rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-rose-500 hover:bg-rose-50"
                          title="Delete Link"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] pt-4">
              {socialSavedOk && (
                <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Saved
                </span>
              )}
              <Button
                type="button"
                onClick={handleSaveSocialLinks}
                disabled={savingSocial}
              >
                <Save className="h-3.5 w-3.5" />
                {savingSocial ? 'Saving…' : 'Save Social Links'}
              </Button>
            </div>
          </Surface>
        </div>
      )}
    </div>
  );
}
