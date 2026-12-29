import React, { useState } from 'react';
import { KeyRound, RefreshCw, Power, Plus, Trash2, FlaskConical, X } from 'lucide-react';
import { api } from '../../lib/api';
import { formatNumber, formatRelativeTime } from '../../lib/format';
import { Surface, Badge, Button, Skeleton, EmptyState } from '../ui/Primitives';
import { chartNumber } from '../../lib/chartNumbers'; // Round61

const s67=(v)=>typeof v==='string'?v:'' // Round67: array naam/date asal fake nahi
const PROVIDER_LABELS = {

  openrouter: 'OpenRouter',
  groq: 'Groq',
  gemini: 'Gemini',
  apify: 'Apify',
};

export default function KeyPoolMatrix({ pools = null, loading = false, onRefresh }) {
  const [busyKey, setBusyKey] = useState('');
  const [purging, setPurging] = useState(false);
  const [notice, setNotice] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Add API Key panel
  const [showAdd, setShowAdd] = useState(false);
  const [newProvider, setNewProvider] = useState('openrouter');
  const [rawKeysText, setRawKeysText] = useState('');
  const [adding, setAdding] = useState(false);

  async function handleToggle(provider, index, currentlyActive) {
    const id = `${provider}-${index}`;
    setBusyKey(id);
    setErrMsg('');
    try {
      await api.toggleEngineKey({
        provider,
        index,
        enabled: !currentlyActive,
      });
      await onRefresh?.();
    } catch (err) {
      setErrMsg(err.message || 'Failed to toggle key.');
    } finally {
      setBusyKey('');
    }
  }

  async function handleTest(provider, item) {
    const id = `${provider}-${item.index}-test`;
    setBusyKey(id);
    setErrMsg('');
    setNotice('');
    try {
      const res = await api.testEngineKey({
        provider,
        index: item.index,
        keyId: item.id || item._id,
      });
      setNotice(
        s67(res?.message) || `${PROVIDER_LABELS[s67(provider)] || s67(provider) || 'Provider'} #${item.index + 1} verified OK.`
      );
    } catch (err) {
      setErrMsg(err.message || 'Key test failed.');
    } finally {
      setBusyKey('');
    }
  }

  async function handleDelete(provider, item) {
    const id = `${provider}-${item.index}-del`;
    setBusyKey(id);
    setErrMsg('');
    try {
      await api.deleteEngineKey({
        provider,
        index: item.index,
        keyId: item.id || item._id,
      });
      await onRefresh?.();
    } catch (err) {
      setErrMsg(err.message || 'Failed to delete key.');
    } finally {
      setBusyKey('');
    }
  }

  async function handleAddKeys(e) {
    e.preventDefault();
    const parsed = rawKeysText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsed.length === 0) return;

    setAdding(true);
    setErrMsg('');
    setNotice('');
    try {
      for (const key of parsed) {
        await api.addEngineKey({
          provider: newProvider,
          service: newProvider,
          key,
          token: key,
        });
      }
      setRawKeysText('');
      setShowAdd(false);
      setNotice(`Added ${parsed.length} ${PROVIDER_LABELS[newProvider]} key(s).`);
      await onRefresh?.();
    } catch (err) {
      setErrMsg(err.message || 'Failed to add API key.');
    } finally {
      setAdding(false);
    }
  }

  async function handleResetAll() {
    setPurging(true);
    setErrMsg('');
    try {
      await api.purgeCooldowns();
      await onRefresh?.();
    } catch (err) {
      setErrMsg(err.message || 'Reset failed.');
    } finally {
      setPurging(false);
    }
  }

  const entries = pools ? Object.entries(pools) : [];
  const totalKeys = entries.reduce(
    (sum, [, list]) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );
  const flatKeys = entries.flatMap(([, list]) =>
    Array.isArray(list) ? list : []
  );
  const activeKeys = flatKeys.filter((k) => k.status === 'active').length;
  const cooldownKeys = flatKeys.filter(
    (k) => k.status === 'cooldown' || k.status === 'exhausted'
  ).length;

  return (
    <Surface className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#15803D]" />
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              API Key Pool &amp; Round-Robin Matrix
            </h2>
            <p className="font-mono-num text-xs text-slate-500">
              {totalKeys} keys · {activeKeys} active · {cooldownKeys} cooldown
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="primary"
            onClick={() => setShowAdd((v) => !v)}
          >
            <Plus className="h-3.5 w-3.5" />
            Add API Key
          </Button>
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
      </div>

      {notice && (
        <div className="border-b border-emerald-200 bg-emerald-50 px-5 py-2 text-xs text-emerald-800">
          {notice}
        </div>
      )}
      {errMsg && (
        <div className="border-b border-rose-200 bg-rose-50 px-5 py-2 text-xs text-rose-800">
          {errMsg}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleAddKeys}
          className="space-y-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#0F172A]">
              Inject New API Key(s)
            </span>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="cursor-pointer rounded p-1 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                Provider
              </label>
              <select
                value={newProvider}
                onChange={(e) => setNewProvider(e.target.value)}
                className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#0F172A] focus:border-[#15803D] focus:outline-none"
              >
                <option value="openrouter">OpenRouter</option>
                <option value="groq">Groq</option>
                <option value="gemini">Gemini</option>
                <option value="apify">Apify</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                API Key(s) (paste 1 or multiple comma/newline-separated)
              </label>
              <textarea
                rows={2}
                required
                value={rawKeysText}
                onChange={(e) => setRawKeysText(e.target.value)}
                placeholder="sk-or-v1-..., sk-or-v1-..."
                className="font-mono-num w-full rounded-lg border border-[#E2E8F0] bg-white p-2 text-xs text-[#0F172A] focus:border-[#15803D] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setShowAdd(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={adding}>
              {adding ? 'Saving…' : 'Save Key(s)'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="space-y-2.5 p-5">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : totalKeys === 0 ? (
        <EmptyState
          icon={KeyRound}
          title="No API keys configured"
          description="Add keys above or configure OPENROUTER_API_KEYS, GROQ_API_KEYS, GEMINI_API_KEYS, and APIFY_API_TOKENS in .env."
        />
      ) : (
        <div className="max-w-full overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Provider</th>
                <th className="px-4 py-2.5">Masked Key</th>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Served</th>
                <th className="px-4 py-2.5 text-right">Failures</th>
                <th className="px-4 py-2.5">Last Used</th>
                <th className="px-4 py-2.5 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {entries.map(([provider, list]) =>
                (Array.isArray(list) ? list : []).map((item) => {
                  const idx75 = typeof item.index === 'number' && Number.isFinite(item.index) ? item.index : 0; // Round75: array index/status fake tha
                  const id = `${provider}-${idx75}`;
                  const isDisabled = item.status === 'disabled';
                  const isDb = s67(item.source).toUpperCase() === 'DB';
                  const tone =
                    item.status === 'active'
                      ? 'emerald'
                      : item.status === 'cooldown'
                        ? 'amber'
                        : item.status === 'exhausted'
                          ? 'rose'
                          : 'neutral';
                  // Only show a remaining-time suffix when the backend
                  // actually returned one; otherwise "Cooldown 0s" /
                  // "Exhausted (0m)" would be wrong.
                  const cooldownSecs = chartNumber(item.cooldownRemainingSec ?? 0);
                  const statusLabel =
                    item.status === 'cooldown'
                      ? cooldownSecs > 0
                        ? `Cooldown ${cooldownSecs}s`
                        : 'Cooldown'
                      : item.status === 'exhausted'
                        ? cooldownSecs > 0
                          ? `Exhausted (${Math.ceil(cooldownSecs / 60)}m)`
                          : 'Exhausted'
                        : item.status === 'disabled'
                          ? 'Paused'
                          : 'Active';

                  return (
                    <tr key={id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-[#0F172A]">
                        {PROVIDER_LABELS[s67(provider)] || s67(provider) || 'Provider'} #{idx75 + 1}
                      </td>
                      <td className="font-mono-num px-4 py-2.5 text-slate-700">
                        {s67(item.maskedKey) || '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={isDb ? 'emerald' : 'neutral'}>
                          {isDb ? 'DB' : 'ENV'}
                        </Badge>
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
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busyKey === `${id}-test`}
                            onClick={() => handleTest(provider, item)}
                            title="Test Key"
                          >
                            <FlaskConical className="h-3 w-3" />
                            Test
                          </Button>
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
                            {isDisabled ? 'Resume' : 'Pause'}
                          </Button>
                          {isDb && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={busyKey === `${id}-del`}
                              onClick={() => handleDelete(provider, item)}
                              title="Delete DB Key"
                            >
                              <Trash2 className="h-3 w-3 text-rose-500" />
                            </Button>
                          )}
                        </div>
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
