import React, { useState, useMemo } from 'react';
import { Cpu, Save, CheckCircle2, Search } from 'lucide-react';
import { Surface, Badge, Button, Skeleton } from '../ui/Primitives';
import { formatUsd, formatInr } from '../../lib/format';
import { chartNumber } from '../../lib/chartNumbers'; // Round61: ['2'] price fake nahi

// Round52: costing core lib/modelCostCore.js mein (node-testable);
// yahan se re-export taaki Overview/Telemetry imports na tootein.
export {
  DEFAULT_GATEWAY_MODEL, PIPELINE_TASKS, CORE_PIPELINE_TASKS,
  FALLBACK_PRICING_MAP, normalizeModelId, isGroqOrFreeTask,
  findModelPricing, computeTaskCostUsd, computePipelineUnitCost,
} from '../../lib/modelCostCore';
import {
  DEFAULT_GATEWAY_MODEL, PIPELINE_TASKS, FALLBACK_PRICING_MAP,
  normalizeModelId, isGroqOrFreeTask, computeTaskCostUsd,
} from '../../lib/modelCostCore';

const s68=(v)=>typeof v==='string'?v:''; // Round68
const s76=s68; // Round76 array model naam search fake nahi
const POPULAR_IDS = new Set(Object.keys(FALLBACK_PRICING_MAP));

export function toModelIdString(val, fallback = '') {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') return val.trim() || fallback;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (typeof val === 'object') {
    const candidate = val.id ?? val.model ?? val.primary ?? val.name ?? '';
    return candidate ? String(candidate).trim() : fallback;
  }
  return fallback;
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

  const safeModels = useMemo(() => (Array.isArray(models) ? models : []), [models]);
  const safeSaved = useMemo(
    () =>
      savedTaskModels &&
      typeof savedTaskModels === 'object' &&
      !Array.isArray(savedTaskModels)
        ? savedTaskModels
        : {},
    [savedTaskModels]
  );
  const safeDraft = useMemo(
    () =>
      draftTaskModels &&
      typeof draftTaskModels === 'object' &&
      !Array.isArray(draftTaskModels)
        ? draftTaskModels
        : {},
    [draftTaskModels]
  );

  const mergedModels = useMemo(() => {
    const byId = new Map();
    Object.entries(FALLBACK_PRICING_MAP).forEach(([id, p]) => {
      byId.set(id, { id, name: id, ...p });
    });
    safeModels.forEach((m) => {
      if (!m || typeof m !== 'object') return;
      const id = toModelIdString(m.id ?? m.model);
      if (!id) return;
      byId.set(id, {
        ...m,
        id,
        name: typeof m.name === 'string' ? m.name : id,
      });
    });
    return Array.from(byId.values());
  }, [safeModels]);

  const modelsById = useMemo(
    () => new Map(mergedModels.map((m) => [m.id, m])),
    [mergedModels]
  );

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return mergedModels;
    return mergedModels.filter(
      (m) =>
        toModelIdString(m?.id).toLowerCase().includes(q) ||
        s76(m?.name).toLowerCase().includes(q)
    );
  }, [mergedModels, modelSearch]);

  const popularModels = filteredModels.filter((m) => POPULAR_IDS.has(m.id));
  const otherModels = filteredModels.filter((m) => !POPULAR_IDS.has(m.id));

  const hasChanges = PIPELINE_TASKS.some((t) => {
    const draftId = toModelIdString(safeDraft[t.key]);
    const savedId = toModelIdString(safeSaved[t.key]);
    return draftId && draftId !== savedId;
  });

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
          <div className="max-w-full overflow-x-auto">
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
                  toModelIdString(safeSaved[task.key]) || DEFAULT_GATEWAY_MODEL;
                const rawSelected =
                  toModelIdString(safeDraft[task.key]) || currentSaved;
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
                    <td className="px-4 py-2.5 whitespace-nowrap font-semibold text-[#0F172A]">
                      <div className="flex items-center gap-1.5">
                        <span>{s68(task.label)}</span>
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
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <Badge tone={isModified ? 'amber' : 'neutral'}>
                        <span className="font-mono-num">{s68(currentSaved)}</span>
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex min-w-[220px] items-center gap-2">
                        <select
                          value={selected}
                          onChange={(e) =>
                            onChangeModel?.(task.key, e.target.value)
                          }
                          className="font-mono-num h-8 w-full min-w-[200px] max-w-md rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] text-[#0F172A] focus:border-[#15803D] focus:outline-none"
                        >
                          {!modelsById.has(selected) && (
                            <option value={selected}>{selected}</option>
                          )}
                          {popularModels.length > 0 && (
                            <optgroup label="Popular Crafture Models">
                              {popularModels.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {s68(m.id)} ($
                                  {chartNumber(m.promptPricePer1M ?? 0).toFixed(2)}{' '}
                                  in / $
                                  {chartNumber(m.completionPricePer1M ?? 0).toFixed(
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
                                  {s68(m.id)} ($
                                  {chartNumber(m.promptPricePer1M ?? 0).toFixed(2)}{' '}
                                  in / $
                                  {chartNumber(m.completionPricePer1M ?? 0).toFixed(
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
                    <td className="font-mono-num px-4 py-2.5 text-right whitespace-nowrap font-semibold text-[#0F172A]">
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
