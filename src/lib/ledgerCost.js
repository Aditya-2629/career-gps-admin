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
  const costUsd =
    finiteLedgerNum(record?.costUsd) ??
    finiteLedgerNum(record?.aiCostUsd) ??
    finiteLedgerNum(record?.openrouterCostUsd) ??
    finiteLedgerNum(dossier?.costUsd) ??
    finiteLedgerNum(dossier?.aiCostUsd) ??
    finiteLedgerNum(dossier?.totalCostUsd) ??
    finiteLedgerNum(dossier?.costs?.totalUsd) ??
    finiteLedgerNum(dossier?.costs?.total) ??
    null;

  const costInr =
    finiteLedgerNum(record?.costInr) ??
    finiteLedgerNum(record?.aiCostInr) ??
    finiteLedgerNum(record?.openrouterCostInr) ??
    finiteLedgerNum(dossier?.costInr) ??
    finiteLedgerNum(dossier?.aiCostInr) ??
    finiteLedgerNum(dossier?.totalCostInr) ??
    finiteLedgerNum(dossier?.costs?.totalInr) ??
    null;

  const apifyCostUsd =
    finiteLedgerNum(record?.apifyCostUsd) ??
    finiteLedgerNum(dossier?.apifyCostUsd) ??
    finiteLedgerNum(dossier?.costBreakdown?.apify?.costUsd) ??
    finiteLedgerNum(dossier?.costBreakdown?.apify) ??
    null;

  const apifyCostInr =
    finiteLedgerNum(record?.apifyCostInr) ??
    finiteLedgerNum(dossier?.apifyCostInr) ??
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
