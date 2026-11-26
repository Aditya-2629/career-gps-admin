import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Database,
  Play,
  KeyRound,
  Save,
  CheckCircle2,
  SlidersHorizontal,
  Cpu,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatNumber, formatRelativeTime } from '../lib/format';
import {
  SectionHeader,
  Surface,
  Badge,
  Button,
  Skeleton,
  EmptyState,
  ErrorBanner,
} from '../components/ui/Primitives';
import KeyPoolMatrix from '../components/telemetry/KeyPoolMatrix';

export default function MarketEnginePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [buckets, setBuckets] = useState([]);
  const [keyPools, setKeyPools] = useState(null);
  const [rrPools, setRrPools] = useState(null);
  const [config, setConfig] = useState({});
  const [configText, setConfigText] = useState('{}');
  const [savingConfig, setSavingConfig] = useState(false);
  const [scrapingBucket, setScrapingBucket] = useState('');

  const loadEngine = useCallback(async () => {
    setError('');
    try {
      const [libRes, cfgRes, keysRes] = await Promise.allSettled([
        api.getMarketLibrary(),
        api.getEngineConfig(),
        api.getEngineKeys(),
      ]);

      if (libRes.status === 'fulfilled') {
        const list =
          libRes.value?.buckets ||
          libRes.value?.data ||
          (Array.isArray(libRes.value) ? libRes.value : []);
        setBuckets(list);
      }
      if (cfgRes.status === 'fulfilled') {
        const c = cfgRes.value || {};
        setKeyPools(c.keyPools || null);
        const targets = c.scrapeTargets || {};
        setConfig(targets);
        setConfigText(JSON.stringify(targets, null, 2));
      }
      if (keysRes.status === 'fulfilled') {
        setRrPools(keysRes.value?.pools || keysRes.value);
      }

      if (libRes.status === 'rejected' && cfgRes.status === 'rejected') {
        setError(
          libRes.reason?.message || 'Failed to load Market Engine endpoints.'
        );
      }
    } catch (err) {
      setError(err.message || 'Failed to load Market Engine data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEngine();
    const onRefresh = () => loadEngine();
    window.addEventListener('cgps:refresh', onRefresh);
    return () => window.removeEventListener('cgps:refresh', onRefresh);
  }, [loadEngine]);

  async function handleScrape(bucketKey) {
    setScrapingBucket(bucketKey);
    setStatusMsg('');
    setError('');
    try {
      const res = await api.scrapeBucket(bucketKey);
      setStatusMsg(res?.message || `Scrape triggered for "${bucketKey}".`);
      await loadEngine();
    } catch (err) {
      setError(err.message || `Scrape failed for "${bucketKey}".`);
    } finally {
      setScrapingBucket('');
    }
  }

  async function handleSaveConfig(e) {
    e.preventDefault();
    setSavingConfig(true);
    setStatusMsg('');
    setError('');
    try {
      const parsed = JSON.parse(configText);
      await api.updateEngineConfig(parsed);
      setConfig(parsed);
      setStatusMsg('Engine configuration updated.');
    } catch (err) {
      setError(err.message || 'Invalid JSON or failed to update config.');
    } finally {
      setSavingConfig(false);
    }
  }

  // Flatten keyPools from getEngineConfig
  const flattenedKeys = [];
  if (keyPools?.apify?.keys) {
    keyPools.apify.keys.forEach((k) =>
      flattenedKeys.push({
        label: `Apify #${k.index + 1}`,
        masked: k.masked,
        healthy: !k.isCooling,
        primary: k.isPrimary,
      })
    );
  }
  if (keyPools?.gemini?.keys) {
    keyPools.gemini.keys.forEach((k) =>
      flattenedKeys.push({
        label: `Gemini #${k.index + 1}`,
        masked: k.masked,
        healthy: true,
        primary: k.isPrimary,
      })
    );
  }
  if (keyPools?.openrouter) {
    flattenedKeys.push({
      label: 'OpenRouter',
      masked: keyPools.openrouter.activeKeyMasked,
      healthy: keyPools.openrouter.configured,
      primary: true,
    });
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Market JD & Scraper Engine"
        subtitle="Role bucket JD quality gates (8–10 JD target), 1-click Apify scraping, gateway config & key rotation"
        actions={
          <Link
            to="/telemetry#model-switcher"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A] hover:bg-slate-50"
          >
            <Cpu className="h-3.5 w-3.5 text-[#6366F1]" />
            Task Model Switcher
          </Link>
        }
      />

      <ErrorBanner error={error} onRetry={loadEngine} />

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Role Buckets & Quality Gate */}
      <Surface className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Role Buckets &amp; JD Quality Gate
            </h2>
            <p className="text-xs text-slate-500">
              Target 8–10 fresh JDs per bucket for accurate ATS &amp; market
              benchmarking
            </p>
          </div>
          <Badge tone="indigo">
            <span className="font-mono-num">{buckets.length}</span> buckets
          </Badge>
        </div>

        {loading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : buckets.length === 0 ? (
          <EmptyState
            icon={Database}
            title="No role buckets configured"
            description="Role buckets from /api/admin/market-library will appear here."
          />
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {buckets.map((role, idx) => {
              const bucketKey = role.bucketKey || role.key || role._id;
              const jdCount = Number(role.jobCount ?? role.jdCount ?? 0);
              const target = Number(role.targetCount ?? 10);
              const pct = Math.min(100, (jdCount / target) * 100);
              const meetsGate = jdCount >= 8;

              return (
                <div
                  key={bucketKey || idx}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/70"
                >
                  <div className="min-w-[220px]">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#0F172A]">
                        {role.roleName || role.label || bucketKey}
                      </span>
                      <Badge tone={meetsGate ? 'emerald' : 'amber'}>
                        {meetsGate ? 'Gate Met (8+)' : 'Needs JDs'}
                      </Badge>
                    </div>
                    <div className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                      {bucketKey} · Last scraped:{' '}
                      {formatRelativeTime(role.lastScrapedAt || role.updatedAt)}
                    </div>
                  </div>

                  <div className="flex min-w-[180px] max-w-xs flex-1 items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          meetsGate ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-slate-700">
                      {formatNumber(jdCount)}/{target}
                    </span>
                  </div>

                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={scrapingBucket === bucketKey}
                    onClick={() => handleScrape(bucketKey)}
                  >
                    <Play className="h-3 w-3 text-[#6366F1]" />
                    {scrapingBucket === bucketKey ? 'Scraping…' : 'Scrape Now'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </Surface>

      {/* API Key Pool & Round-Robin Matrix */}
      <KeyPoolMatrix
        pools={rrPools}
        loading={loading}
        onRefresh={loadEngine}
      />

      {/* Engine Config + API Key Rotation */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Surface className="p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#6366F1]" />
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Gateway &amp; Scrape Target Config
              </h2>
            </div>
            <span className="font-mono-num text-[11px] text-slate-400">
              {config.primaryModel || 'JSON Editor'}
            </span>
          </div>

          <form onSubmit={handleSaveConfig} className="space-y-3">
            <textarea
              rows={10}
              value={configText}
              onChange={(e) => setConfigText(e.target.value)}
              className="font-mono-num w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A] focus:border-[#6366F1] focus:bg-white focus:outline-none"
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={savingConfig}>
                <Save className="h-3.5 w-3.5" />
                {savingConfig ? 'Saving…' : 'Save Engine Config'}
              </Button>
            </div>
          </form>
        </Surface>

        <Surface className="p-5 lg:col-span-5">
          <div className="mb-3 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#7C3AED]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">
              SmartKeyPool Status
            </h2>
          </div>

          {loading ? (
            <Skeleton className="h-40 w-full" />
          ) : flattenedKeys.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="No API keys reported"
              description="Key rotation pool health from /api/admin/engine/config will appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {flattenedKeys.map((k, idx) => (
                <div
                  key={`${k.label}-${idx}`}
                  className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#0F172A]">
                      {k.label} {k.primary ? '(Primary)' : ''}
                    </div>
                    <div className="font-mono-num text-[11px] text-slate-500">
                      {k.masked}
                    </div>
                  </div>
                  <Badge tone={k.healthy ? 'emerald' : 'rose'}>
                    {k.healthy ? 'Active' : 'Cooling'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Surface>
      </div>
    </div>
  );
}
