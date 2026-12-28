// Round52 admin verify: model-cost garbage (array model/free/price,
// plain-object pricing crash, negative price, 'false' flags)
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const mc = await import('./modelCostCore.js')
const task = mc.PIPELINE_TASKS[0]
const dfltCost = mc.computeTaskCostUsd(task, mc.DEFAULT_GATEWAY_MODEL, null)
ok(dfltCost > 0 && mc.normalizeModelId(' OpenAI/GPT-OSS-120B:free ') === 'openai/gpt-oss-120b'
  && mc.normalizeModelId(['openai/gpt-oss-120b']) === ''
  && mc.isGroqOrFreeTask('x/model:free') === true
  && mc.isGroqOrFreeTask(['x/model:free']) === false,
  'modelId array asal model/free nahi, asal normalize salamat')
ok(mc.computeTaskCostUsd(task, 'x/model:free', null, true) === 0
  && mc.computeTaskCostUsd(task, ['x/model:free'], null, true) === dfltCost
  && mc.computeTaskCostUsd(null, 'openai/gpt-oss-120b', null) === 0
  && mc.computeTaskCostUsd({ avgIn: ['16000'], avgOut: -5 }, 'openai/gpt-oss-120b', null) === 0,
  'cost array-free $0 jhooth nahi, task/token garbage crash/negative nahi')
ok(mc.findModelPricing('openai/gpt-oss-120b', { get: 'nope' }).promptPricePer1M === 0.15
  && mc.computeTaskCostUsd(task, 'custom/model', new Map([['custom/model', { promptPricePer1M: -1, completionPricePer1M: ['0.4'] }]])) === dfltCost
  && mc.computeTaskCostUsd(task, 'constructor', null) === dfltCost,
  'pricing plain-object crash nahi, negative/array price fake cost nahi, constructor model default')
const core = mc.computePipelineUnitCost({})
ok(core > 0 && mc.computePipelineUnitCost({ taskModels: null }) === core
  && mc.computePipelineUnitCost({ taskModels: { resumeAudit: ['anthropic/claude-3.5-haiku'] } }) === core
  && mc.computePipelineUnitCost({ coreOnly: 'false' }) === core
  && mc.computePipelineUnitCost({ coreOnly: false }) > core
  && mc.computePipelineUnitCost(null) === core,
  'pipeline cost taskModels/coreOnly garbage fake nahi, asal core/all salamat')
console.log(`ROUND52-ADMIN ${n}/${n} PASS`)
