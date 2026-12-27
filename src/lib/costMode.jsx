import React, { useState, useEffect } from 'react';

/**
 * Cost display mode (Aditya, 27 Dec 2026):
 * - "OpenRouter only" is the DEFAULT per-candidate cost view
 *   (with LinkedIn the real figure is ~₹1.25 = ₹0.88 + ~₹0.37).
 * - "All cost" adds the Apify scrape share on top.
 * Apify's actual charge is recorded by the backend from the run
 * endpoint (usageTotalUsd, settle-read). Where a scrape's actual
 * charge was never returned, All-cost adds the flat estimate below
 * and every surface must mark that figure with "~" / "estimate" —
 * an estimate is never shown as an exact actual.
 */
// v2 key: resets any previously stored mode so the default really is
// OpenRouter only on first load after this change.
const STORAGE_KEY = 'cgps_cost_mode_v2';

export const COST_MODES = {
  OPENROUTER: 'openrouter',
  COMPLETE: 'complete',
};

/** Flat fallback per scrape, ONLY when the actual Apify charge is unknown. */
export const APIFY_ESTIMATED_COST_PER_SCRAPE_USD = 0.008;
// Back-compat name for existing imports; same estimate, same rule.
export const APIFY_COST_PER_LEAD = APIFY_ESTIMATED_COST_PER_SCRAPE_USD;

let _mode =
  (typeof window !== 'undefined' &&
    [COST_MODES.OPENROUTER, COST_MODES.COMPLETE].includes(
      localStorage.getItem(STORAGE_KEY)
    ) &&
    localStorage.getItem(STORAGE_KEY)) ||
  COST_MODES.OPENROUTER;

const _listeners = new Set();

export function getCostMode() {
  return _mode;
}

export function setCostMode(mode) {
  if (mode !== COST_MODES.OPENROUTER && mode !== COST_MODES.COMPLETE) return;
  _mode = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {}
  _listeners.forEach((fn) => fn(_mode));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('cgps:cost_mode_change', { detail: mode })
    );
  }
}

export function useCostMode() {
  const [mode, setMode] = useState(_mode);

  useEffect(() => {
    setMode(_mode);
    _listeners.add(setMode);
    const onCustom = (e) => {
      if (e?.detail) setMode(e.detail);
    };
    window.addEventListener('cgps:cost_mode_change', onCustom);
    return () => {
      _listeners.delete(setMode);
      window.removeEventListener('cgps:cost_mode_change', onCustom);
    };
  }, []);

  return mode;
}

/**
 * Read the Apify share out of a costBreakdown in any shape the API has
 * used: number, or { costUsd, calls/callCount, unknownCostCalls }.
 * Returns { present, actualUsd, calls, unknownCalls } where actualUsd
 * is only money Apify actually reported; a 0/null cost with calls > 0
 * means the charge was never returned (unknown), not free.
 */
export function apifyShareOf(costBreakdown) {
  const entry =
    costBreakdown && typeof costBreakdown === 'object'
      ? costBreakdown.apify ?? costBreakdown.scraper
      : undefined;
  if (entry === undefined || entry === null) {
    return { present: false, actualUsd: 0, calls: 0, unknownCalls: 0 };
  }
  if (typeof entry === 'number' || typeof entry === 'string') {
    const actualUsd = Number(entry) || 0;
    return {
      present: true,
      actualUsd,
      calls: actualUsd > 0 ? 1 : 0,
      unknownCalls: 0,
    };
  }
  const actualUsd = Number(entry.costUsd ?? entry.cost ?? entry.amount ?? 0) || 0;
  const calls = Number(entry.calls ?? entry.callCount ?? 0) || 0;
  const unknownCalls =
    entry.unknownCostCalls != null
      ? Number(entry.unknownCostCalls) || 0
      : calls > 0 && actualUsd <= 0
        ? calls
        : 0;
  return { present: true, actualUsd, calls, unknownCalls };
}

/**
 * The one run-cost rule every surface (CRM table, Kanban, dossier)
 * shares, so the toggle changes the number the same way everywhere:
 * - OpenRouter only: the recorded OpenRouter share.
 * - All cost: recorded total (OpenRouter + Apify actual + any other
 *   recorded provider) plus the flat estimate for each scrape whose
 *   actual charge is unknown. `estimated: true` => mark with "~".
 */
export function runCostForMode(row, isOrOnly) {
  const totalUsd =
    Number(row?.aiCostUsd ?? row?.runCostUsd ?? row?.costUsd ?? row?.totalUsd ?? 0) || 0;
  const apify = apifyShareOf(row?.costBreakdown);
  const openrouterUsd = Number(
    row?.openrouterCostUsd ??
      row?.orCostUsd ??
      Math.max(0, totalUsd - apify.actualUsd)
  ) || 0;
  if (isOrOnly) {
    return { usd: openrouterUsd, estimated: false, apify, openrouterUsd, totalUsd };
  }
  const estimateUsd = apify.unknownCalls * APIFY_ESTIMATED_COST_PER_SCRAPE_USD;
  return {
    usd: totalUsd + estimateUsd,
    estimated: estimateUsd > 0,
    estimateUsd,
    apify,
    openrouterUsd,
    totalUsd,
  };
}

export function CostModeToggle({ size = 'sm', className = '' }) {
  const mode = useCostMode();

  return (
    <div
      role="group"
      aria-label="Cost Display Mode"
      className={`inline-flex items-center rounded-lg border border-[#E2E8F0] bg-slate-100 p-0.5 text-xs select-none ${className}`}
    >
      <button
        type="button"
        onClick={() => setCostMode(COST_MODES.OPENROUTER)}
        className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-all ${
          mode === COST_MODES.OPENROUTER
            ? 'bg-white font-semibold text-[#15803D] shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        title="Per-candidate cost counting OpenRouter only (default)"
      >
        OpenRouter only
      </button>
      <button
        type="button"
        onClick={() => setCostMode(COST_MODES.COMPLETE)}
        className={`cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-all ${
          mode === COST_MODES.COMPLETE
            ? 'bg-white font-semibold text-[#15803D] shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        title="Per-candidate cost including Apify scraping (actual charge where returned, marked estimate where not)"
      >
        All cost
      </button>
    </div>
  );
}
