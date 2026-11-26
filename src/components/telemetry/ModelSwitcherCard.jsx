import React from 'react';
import { Cpu, Save, CheckCircle2 } from 'lucide-react';
import { Surface, Badge, Button, Skeleton } from '../ui/Primitives';
import { formatUsd, formatInr } from '../../lib/format';

export const PIPELINE_TASKS = [
  { key: 'resumeAudit', label: 'Resume Audit', avgIn: 3200, avgOut: 1400 },
  { key: 'linkedin', label: 'LinkedIn', avgIn: 2800, avgOut: 1100 },
  { key: 'unifiedSynthesis', label: 'Unified Synthesis', avgIn: 4500, avgOut: 1600 },
  { key: 'actionPlan', label: 'Action Plan', avgIn: 3000, avgOut: 1200 },
  { key: 'jdExtraction', label: 'JD Extraction', avgIn: 2400, avgOut: 800 },
  { key: 'atlasChatbot', label: 'Atlas Chatbot', avgIn: 2200, avgOut: 600 },
];

export function computeTaskCostUsd(task, modelId, modelsById) {
  const m = modelsById.get(modelId);
  if (!m) return 0;
  const inPrice = Number(m.promptPricePer1M ?? 0);
  const outPrice = Number(m.completionPricePer1M ?? 0);
  return (task.avgIn / 1e6) * inPrice + (task.avgOut / 1e6) * outPrice;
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
  const modelsById = new Map(models.map((m) => [m.id, m]));
  const hasChanges = PIPELINE_TASKS.some(
    (t) =>
      draftTaskModels[t.key] &&
      draftTaskModels[t.key] !== savedTaskModels[t.key]
  );

  return (
    <Surface id="model-switcher" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[#6366F1]" />
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Active AI Pipeline &amp; Model Switcher
            </h2>
            <p className="text-xs text-slate-500">
              Test OpenRouter models per task to see live cost &amp; runway
              impact before saving
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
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
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Task Name</th>
                <th className="px-4 py-2.5">Saved Model</th>
                <th className="px-4 py-2.5">Live Model Selector (OpenRouter Pricing / 1M)</th>
                <th className="px-4 py-2.5 text-right">Est. Cost / Run</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {PIPELINE_TASKS.map((task) => {
                const currentSaved = savedTaskModels[task.key] || '—';
                const selected =
                  draftTaskModels[task.key] || currentSaved || '';
                const estUsd = computeTaskCostUsd(task, selected, modelsById);
                const isModified =
                  selected && currentSaved && selected !== currentSaved;

                // Ensure selected model is always in dropdown options
                const options = models.some((m) => m.id === selected)
                  ? models
                  : [
                      ...(selected
                        ? [
                            {
                              id: selected,
                              name: selected,
                              promptPricePer1M: 0,
                              completionPricePer1M: 0,
                            },
                          ]
                        : []),
                      ...models,
                    ];

                return (
                  <tr key={task.key} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-[#0F172A]">
                      {task.label}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={isModified ? 'amber' : 'neutral'}>
                        <span className="font-mono-num">{currentSaved}</span>
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        value={selected}
                        onChange={(e) =>
                          onChangeModel(task.key, e.target.value)
                        }
                        className="font-mono-num h-8 w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] text-[#0F172A] focus:border-[#6366F1] focus:outline-none"
                      >
                        {options.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.id} ($
                            {Number(m.promptPricePer1M ?? 0).toFixed(2)} in / $
                            {Number(m.completionPricePer1M ?? 0).toFixed(2)} out)
                          </option>
                        ))}
                      </select>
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
      )}
    </Surface>
  );
}
