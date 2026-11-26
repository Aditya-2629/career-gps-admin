import React, { useState } from 'react';
import { KeyRound, RefreshCw, Power } from 'lucide-react';
import { api } from '../../lib/api';
import { formatNumber, formatRelativeTime } from '../../lib/format';
import { Surface, Badge, Button, Skeleton, EmptyState } from '../ui/Primitives';

const PROVIDER_LABELS = {
  openrouter: 'OpenRouter',
  groq: 'Groq',
  gemini: 'Gemini',
  apify: 'Apify',
};

export default function KeyPoolMatrix({ pools = null, loading = false, onRefresh }) {
  const [busyKey, setBusyKey] = useState('');
  const [purging, setPurging] = useState(false);

  async function handleToggle(provider, index, currentlyActive) {
    const id = `${provider}-${index}`;
    setBusyKey(id);
    try {
      await api.toggleEngineKey({
        provider,
        index,
        enabled: !currentlyActive,
      });
      await onRefresh?.();
    } finally {
      setBusyKey('');
    }
  }

  async function handleResetAll() {
    setPurging(true);
    try {
      await api.purgeCooldowns();
      await onRefresh?.();
    } finally {
      setPurging(false);
    }
  }

  const entries = pools ? Object.entries(pools) : [];
  const totalKeys = entries.reduce(
    (sum, [, list]) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );

  return (
    <Surface className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#7C3AED]" />
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              API Key Pool &amp; Round-Robin Matrix
            </h2>
            <p className="text-xs text-slate-500">
              Live rotating cursor distribution, cooldowns, and manual key overrides
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={handleResetAll}
          disabled={purging}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${purging ? 'animate-spin' : ''}`} />
          {purging ? 'Resetting…' : 'Reset All Cooldowns'}
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2.5 p-5">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : totalKeys === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="No API keys configured"
          description="Configured keys from OPENROUTER_API_KEYS, GROQ_API_KEYS, GEMINI_API_KEYS, and APIFY_API_TOKENS will appear here."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Provider</th>
                <th className="px-4 py-2.5">Masked Key</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Requests Served</th>
                <th className="px-4 py-2.5 text-right">Failures</th>
                <th className="px-4 py-2.5">Last Used</th>
                <th className="px-4 py-2.5 text-right">Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {entries.map(([provider, list]) =>
                (Array.isArray(list) ? list : []).map((item) => {
                  const id = `${provider}-${item.index}`;
                  const isDisabled = item.status === 'disabled';
                  const tone =
                    item.status === 'active'
                      ? 'emerald'
                      : item.status === 'cooldown'
                        ? 'amber'
                        : item.status === 'exhausted'
                          ? 'rose'
                          : 'neutral';
                  const statusLabel =
                    item.status === 'cooldown'
                      ? `Cooldown ${item.cooldownRemainingSec}s`
                      : item.status === 'exhausted'
                        ? `Exhausted (${Math.ceil(item.cooldownRemainingSec / 60)}m)`
                        : item.status === 'disabled'
                          ? 'Paused'
                          : 'Active';

                  return (
                    <tr key={id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-[#0F172A]">
                        {PROVIDER_LABELS[provider] || provider} #{item.index + 1}
                      </td>
                      <td className="font-mono-num px-4 py-2.5 text-slate-700">
                        {item.maskedKey}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={tone}>{statusLabel}</Badge>
                      </td>
                      <td className="font-mono-num px-4 py-2.5 text-right font-semibold text-[#0F172A]">
                        {formatNumber(item.requestsServed)}
                      </td>
                      <td className="font-mono-num px-4 py-2.5 text-right text-slate-600">
                        {formatNumber(item.failures)}
                      </td>
                      <td className="font-mono-num px-4 py-2.5 text-[11px] text-slate-500">
                        {formatRelativeTime(item.lastUsedAt)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant={isDisabled ? 'emerald' : 'secondary'}
                          disabled={busyKey === id}
                          onClick={() =>
                            handleToggle(provider, item.index, !isDisabled)
                          }
                        >
                          <Power className="h-3 w-3" />
                          {isDisabled ? 'Enable' : 'Pause'}
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </Surface>
  );
}
