import React, { useState, useMemo } from 'react';
import { Cpu, Save, CheckCircle2, Search } from 'lucide-react';
import { Surface, Badge, Button, Skeleton } from '../ui/Primitives';
import { formatUsd, formatInr } from '../../lib/format';

export const DEFAULT_GATEWAY_MODEL = 'google/gemini-2.5-flash-lite';

// Token baselines for the model-switcher ESTIMATE only. Real recorded
// OpenRouter cost is ~₹0.88/candidate, ~₹1.25 with LinkedIn (27 Dec 2026);
// wherever a recorded DB average exists it wins over this estimate, and
// the old ~₹2/report figure (scrape cost folded in) was wrong.
export const PIPELINE_TASKS = [
  { key: 'resumeAudit', label: 'Resume Audit', avgIn: 16000, avgOut: 7500, isCore: true },
  { key: 'linkedin', label: 'LinkedIn', avgIn: 14000, avgOut: 6500, isCore: true },
  { key: 'unifiedSynthesis', label: 'Unified Synthesis', avgIn: 24000, avgOut: 9500, isCore: true },
  { key: 'actionPlan', label: 'Action Plan', avgIn: 16000, avgOut: 6500, isCore: true },
  { key: 'jdExtraction', label: 'JD Extraction', avgIn: 12000, avgOut: 4500, isCore: false },
  { key: 'atlasChatbot', label: 'Atlas Chatbot', avgIn: 10000, avgOut: 3800, isCore: false },
];

export const CORE_PIPELINE_TASKS = PIPELINE_TASKS.filter((t) => t.isCore);

export const FALLBACK_PRICING_MAP = {
  'google/gemini-2.5-flash-lite': { promptPricePer1M: 0.1, completionPricePer1M: 0.4 },
  'google/gemini-3.5-flash-lite': { promptPricePer1M: 0.1, completionPricePer1M: 0.4 },
  'google/gemini-2.5-flash': { promptPricePer1M: 0.15, completionPricePer1M: 0.6 },
  'openai/gpt-oss-120b': { promptPricePer1M: 0.15, completionPricePer1M: 0.6 },
  'deepseek/deepseek-chat': { promptPricePer1M: 0.14, completionPricePer1M: 0.28 },
  'meta-llama/llama-3.3-70b-instruct': { promptPricePer1M: 0.13, completionPricePer1M: 0.5 },
  'openai/gpt-4o-mini': { promptPricePer1M: 0.15, completionPricePer1M: 0.6 },
  'anthropic/claude-3.5-haiku': { promptPricePer1M: 0.8, completionPricePer1M: 4.0 },
};

const POPULAR_IDS = new Set(Object.keys(FALLBACK_PRICING_MAP));

export function normalizeModelId(modelId) {
  return String(modelId || '')
    .trim()
    .toLowerCase()
    .replace(/:free$/, '');
}

export function isGroqOrFreeTask(modelId) {
  if (!modelId) return false;
  const s = String(modelId).toLowerCase();
  return s.includes('groq') || s.endsWith(':free') || s.includes('/free');
}

export function findModelPricing(modelId, modelsById) {
  if (!modelId) return FALLBACK_PRICING_MAP[DEFAULT_GATEWAY_MODEL];
  const exact = modelsById?.get(modelId);
  if (exact) return exact;
  const norm = normalizeModelId(modelId);
  if (modelsById) {
    for (const [k, v] of modelsById.entries()) {
      if (normalizeModelId(k) === norm) return v;
    }
  }
  return (
    FALLBACK_PRICING_MAP[modelId] ||
    FALLBACK_PRICING_MAP[norm] ||
    FALLBACK_PRICING_MAP[DEFAULT_GATEWAY_MODEL]
  );
}

export function computeTaskCostUsd(task, modelId, modelsById, options = {}) {
  const isOrOnly =
    typeof options === 'boolean' ? options : (options?.isOrOnly ?? true);
  if (isOrOnly && isGroqOrFreeTask(modelId)) {
    return 0;
  }
  const m = findModelPricing(modelId, modelsById);
  const inPrice = Number(m?.promptPricePer1M ?? 0.1);
  const outPrice = Number(m?.completionPricePer1M ?? 0.4);
  return (task.avgIn / 1e6) * inPrice + (task.avgOut / 1e6) * outPrice;
}

export function computePipelineUnitCost({
  taskModels = {},
  modelsById,
  coreOnly = true,
  isOrOnly = true,
} = {}) {
  const tasks = coreOnly ? CORE_PIPELINE_TASKS : PIPELINE_TASKS;
  return tasks.reduce((sum, task) => {
    const rawModel = taskModels[task.key] || DEFAULT_GATEWAY_MODEL;
    return sum + computeTaskCostUsd(task, rawModel, modelsById, isOrOnly);
  }, 0);
}

export default function ModelSwitcherCard({
  models = [],
  savedTaskModels = {},
  draftTaskModels = {},
  onChangeModel,
  onSave,
  saving = false,
  savedNotice = '',
  loading = false,
}) {
  const [modelSearch, setModelSearch] = useState('');

  const mergedModels = useMemo(() => {
    const byId = new Map();
    Object.entries(FALLBACK_PRICING_MAP).forEach(([id, p]) => {
      byId.set(id, { id, name: id, ...p });
    });
    models.forEach((m) => {
      if (m?.id) byId.set(m.id, m);
    });
    return Array.from(byId.values());
  }, [models]);

  const modelsById = useMemo(
    () => new Map(mergedModels.map((m) => [m.id, m])),
    [mergedModels]
  );

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return mergedModels;
    return mergedModels.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        String(m.name || '').toLowerCase().includes(q)
    );
  }, [mergedModels, modelSearch]);

  const popularModels = filteredModels.filter((m) => POPULAR_IDS.has(m.id));
  const otherModels = filteredModels.filter((m) => !POPULAR_IDS.has(m.id));

  const hasChanges = PIPELINE_TASKS.some(
    (t) =>
      draftTaskModels[t.key] &&
      draftTaskModels[t.key] !== savedTaskModels[t.key]
  );

  return (
    <Surface id="model-switcher" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[#15803D]" />
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Active AI Pipeline &amp; Model Switcher
            </h2>
            <p className="text-xs text-slate-500">
              Per-task model. Edit to preview cost, then save to apply.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={modelSearch}
              onChange={(e) => setModelSearch(e.target.value)}
              placeholder="Filter models…"
              className="h-7 w-40 rounded-lg border border-[#E2E8F0] bg-[#F8FAF9] pr-2 pl-7 text-[11px] text-[#0F172A] placeholder:text-slate-400 focus:border-[#15803D] focus:bg-white focus:outline-none"
            />
          </div>

          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {savedNotice}
            </span>
          )}
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={saving || !hasChanges}
            onClick={onSave}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Applying…' : 'Save / Apply'}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2 p-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Task Name</th>
                <th className="px-4 py-2.5">Saved Model</th>
                <th className="px-4 py-2.5">
                  Live Model Selector (OpenRouter Pricing / 1M)
                </th>
                <th className="px-4 py-2.5 text-right">Est. Cost / Run</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {PIPELINE_TASKS.map((task) => {
                const currentSaved =
                  savedTaskModels[task.key] || DEFAULT_GATEWAY_MODEL;
                const rawSelected = draftTaskModels[task.key] || currentSaved;
                const matchedOption = mergedModels.find(
                  (m) =>
                    m.id === rawSelected ||
                    normalizeModelId(m.id) === normalizeModelId(rawSelected)
                );
                const selected =
                  matchedOption?.id || rawSelected || DEFAULT_GATEWAY_MODEL;
                // OpenRouter-only model cost: :free / Groq models bill $0.
                // (Apify is added separately at pipeline level, not per task.)
                const estUsd = computeTaskCostUsd(
                  task,
                  selected,
                  modelsById,
                  true
                );
                const isModified =
                  selected &&
                  currentSaved &&
                  normalizeModelId(selected) !== normalizeModelId(currentSaved);

                return (
                  <tr key={task.key} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-[#0F172A]">
                      <div className="flex items-center gap-1.5">
                        <span>{task.label}</span>
                        {task.isCore ? (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                            Core
                          </span>
                        ) : (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                            On-Demand
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={isModified ? 'amber' : 'neutral'}>
                        <span className="font-mono-num">{currentSaved}</span>
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <select
                          value={selected}
                          onChange={(e) =>
                            onChangeModel(task.key, e.target.value)
                          }
                          className="font-mono-num h-8 w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] text-[#0F172A] focus:border-[#15803D] focus:outline-none"
                        >
                          {!modelsById.has(selected) && (
                            <option value={selected}>{selected}</option>
                          )}
                          {popularModels.length > 0 && (
                            <optgroup label="Popular Crafture Models">
                              {popularModels.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.id} ($
                                  {Number(m.promptPricePer1M ?? 0).toFixed(2)}{' '}
                                  in / $
                                  {Number(m.completionPricePer1M ?? 0).toFixed(
                                    2
                                  )}{' '}
                                  out)
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {otherModels.length > 0 && (
                            <optgroup label="All OpenRouter Models">
                              {otherModels.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.id} ($
                                  {Number(m.promptPricePer1M ?? 0).toFixed(2)}{' '}
                                  in / $
                                  {Number(m.completionPricePer1M ?? 0).toFixed(
                                    2
                                  )}{' '}
                                  out)
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                        {isGroqOrFreeTask(selected) && (
                          <Badge tone="emerald">Free</Badge>
                        )}
                      </div>
                    </td>
                    <td className="font-mono-num px-4 py-2.5 text-right font-semibold text-[#0F172A]">
                      {formatUsd(estUsd, 5)} · {formatInr(estUsd, 2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
          <div className="border-t border-[#E2E8F0] px-5 py-2.5 text-[11px] text-slate-500">
            :free and Groq models cost $0 — use them as zero-cost fallbacks.
            On failure a task falls back to the configured fallback model.
          </div>
        </>
      )}
    </Surface>
  );
}
