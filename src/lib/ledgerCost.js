/**
 * Single source of truth for displaying backend ledger costs.
 * Rules:
 * - Verbatim backend ledger values ONLY (costInr / costUsd / aiCostInr / aiCostUsd).
 * - NEVER multiply USD by a hardcoded FX rate on the frontend.
 * - NEVER guess token prices or add hardcoded Apify estimates.
 * - Missing / null legacy records display "Unavailable" (or "—").
 */

export function finiteLedgerNum(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return null;
  }
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function formatLedgerUsd(val) {
  const n = finiteLedgerNum(val);
  if (n === null) return 'Unavailable';
  if (n === 0) return '$0.00';
  if (n < 0.0001) return `$${n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}`;
  if (n < 0.01) return `$${n.toFixed(5).replace(/0+$/, '').replace(/\.$/, '')}`;
  return `$${n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
}

export function formatLedgerInr(val) {
  const n = finiteLedgerNum(val);
  if (n === null) return 'Unavailable';
  if (n === 0) return '₹0';
  if (n < 0.01) return `₹${n.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')}`;
  if (n < 1) return `₹${n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}`;
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  })}`;
}

export function formatLedgerPair(costInr, costUsd) {
  const hasInr = finiteLedgerNum(costInr) !== null;
  const hasUsd = finiteLedgerNum(costUsd) !== null;
  if (!hasInr && !hasUsd) return 'Unavailable';
  const inrStr = hasInr ? formatLedgerInr(costInr) : '—';
  const usdStr = hasUsd ? formatLedgerUsd(costUsd) : '—';
  return `${inrStr} (${usdStr})`;
}

export function resolveLedgerCost(record, dossier = null) {
  // Precedence: OpenRouter-only LLM ledger FIRST — NEVER let a combined
  // total (costUsd/costInr/totalCostUsd/totalCostInr that includes Apify)
  // override the real LLM ledger. Pair USD & INR from the same source tier
  // so $0.00661 is never paired with a combined ₹2.49.
  const tiers = [
    [record?.costLedger?.costUsd, record?.costLedger?.costInr],
    [dossier?.costLedger?.costUsd, dossier?.costLedger?.costInr],
    [record?.openrouterCostUsd, record?.openrouterCostInr],
    [dossier?.openrouterCostUsd, dossier?.openrouterCostInr],
    [record?.orCostUsd, record?.orCostInr],
    [dossier?.orCostUsd, dossier?.orCostInr],
    [record?.aiCostUsd, record?.aiCostInr],
    [dossier?.aiCostUsd, dossier?.aiCostInr],
    [record?.costUsd, record?.costInr],
    [dossier?.costUsd, dossier?.costInr],
  ];

  let costUsd = null;
  let costInr = null;
  for (const [u, i] of tiers) {
    const nu = finiteLedgerNum(u);
    const ni = finiteLedgerNum(i);
    if (nu !== null || ni !== null) {
      costUsd = nu;
      costInr = ni;
      break;
    }
  }

  const apifyCostUsd =
    finiteLedgerNum(record?.apifyCostUsd) ??
    finiteLedgerNum(dossier?.apifyCostUsd) ??
    finiteLedgerNum(record?.costBreakdown?.apify?.costUsd) ??
    finiteLedgerNum(record?.costBreakdown?.apify) ??
    finiteLedgerNum(dossier?.costBreakdown?.apify?.costUsd) ??
    finiteLedgerNum(dossier?.costBreakdown?.apify) ??
    null;

  const apifyCostInr =
    finiteLedgerNum(record?.apifyCostInr) ??
    finiteLedgerNum(dossier?.apifyCostInr) ??
    finiteLedgerNum(record?.costBreakdown?.apify?.costInr) ??
    finiteLedgerNum(dossier?.costBreakdown?.apify?.costInr) ??
    null;

  const invocations =
    finiteLedgerNum(record?.invocations) ??
    finiteLedgerNum(record?.callCounts?.total) ??
    finiteLedgerNum(dossier?.invocations) ??
    finiteLedgerNum(dossier?.callCounts?.total) ??
    null;

  const geminiCalls =
    finiteLedgerNum(record?.geminiCalls) ??
    finiteLedgerNum(dossier?.geminiCalls) ??
    finiteLedgerNum(dossier?.telemetry?.geminiCalls) ??
    null;

  const model =
    (typeof record?.model === 'string' && record.model.trim()) ||
    (typeof dossier?.model === 'string' && dossier.model.trim()) ||
    (typeof dossier?.telemetry?.model === 'string' && dossier.telemetry.model.trim()) ||
    null;

  return {
    costUsd,
    costInr,
    apifyCostUsd,
    apifyCostInr,
    invocations,
    geminiCalls,
    model,
    hasLedger: costUsd !== null || costInr !== null,
  };
}
