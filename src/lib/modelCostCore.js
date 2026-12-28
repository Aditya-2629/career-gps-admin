// Round52: admin costing helpers ModelSwitcherCard.jsx se yahan aaye
// (node-testable core, costModeCore jaisa pattern). Garbage shape par
// costing jhooth bolta tha: modelId ['openai/gpt-oss-120b'] array
// String() se asal model, ['x:free'] free ban ke cost $0, price
// ['0.1']/negative se fake/negative cost, modelsById plain object par
// crash, task null crash, coreOnly/isOrOnly 'false' string truthy.
// Sirf asal string model, Map pricing, finite >=0 price/token.
export const DEFAULT_GATEWAY_MODEL = 'google/gemini-2.5-flash-lite';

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

const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const price = (v, dflt) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : dflt);
const tokens = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

export function normalizeModelId(modelId) {
  return (typeof modelId === 'string' ? modelId : '')
    .trim()
    .toLowerCase()
    .replace(/:free$/, '');
}

export function isGroqOrFreeTask(modelId) {
  if (typeof modelId !== 'string' || !modelId) return false;
  const s = modelId.toLowerCase();
  return s.includes('groq') || s.endsWith(':free') || s.includes('/free');
}

function sanitizePricing(raw) {
  const m = plain(raw);
  if (!m) return null;
  const dflt = FALLBACK_PRICING_MAP[DEFAULT_GATEWAY_MODEL];
  return {
    ...m,
    promptPricePer1M: price(m.promptPricePer1M, dflt.promptPricePer1M),
    completionPricePer1M: price(m.completionPricePer1M, dflt.completionPricePer1M),
  };
}

export function findModelPricing(modelId, modelsById) {
  const dflt = FALLBACK_PRICING_MAP[DEFAULT_GATEWAY_MODEL];
  if (typeof modelId !== 'string' || !modelId) return dflt;
  const map = modelsById instanceof Map ? modelsById : null;
  const exact = sanitizePricing(map?.get(modelId));
  if (exact) return exact;
  const norm = normalizeModelId(modelId);
  if (map) {
    for (const [k, v] of map.entries()) {
      if (normalizeModelId(k) === norm) return sanitizePricing(v) || dflt;
    }
  }
  return (
    (Object.hasOwn(FALLBACK_PRICING_MAP, modelId) ? FALLBACK_PRICING_MAP[modelId] : null) ||
    (Object.hasOwn(FALLBACK_PRICING_MAP, norm) ? FALLBACK_PRICING_MAP[norm] : null) ||
    dflt
  );
}

export function computeTaskCostUsd(task, modelId, modelsById, options = {}) {
  const isOrOnly =
    typeof options === 'boolean' ? options
      : (typeof plain(options)?.isOrOnly === 'boolean' ? options.isOrOnly : true);
  if (isOrOnly && isGroqOrFreeTask(modelId)) return 0;
  const t = plain(task);
  if (!t) return 0;
  const m = findModelPricing(modelId, modelsById);
  return (tokens(t.avgIn) / 1e6) * m.promptPricePer1M
    + (tokens(t.avgOut) / 1e6) * m.completionPricePer1M;
}

export function computePipelineUnitCost(opts = {}) {
  const o = plain(opts) || {};
  const taskModels = plain(o.taskModels) || {};
  const coreOnly = typeof o.coreOnly === 'boolean' ? o.coreOnly : true;
  const isOrOnly = typeof o.isOrOnly === 'boolean' ? o.isOrOnly : true;
  const tasks = coreOnly ? CORE_PIPELINE_TASKS : PIPELINE_TASKS;
  return tasks.reduce((sum, task) => {
    const raw = taskModels[task.key];
    const rawModel = typeof raw === 'string' && raw ? raw : DEFAULT_GATEWAY_MODEL;
    return sum + computeTaskCostUsd(task, rawModel, o.modelsById, isOrOnly);
  }, 0);
}
