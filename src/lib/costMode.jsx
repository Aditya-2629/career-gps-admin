import React, { useState, useEffect } from 'react';

const STORAGE_KEY = 'cgps_cost_mode';

export const COST_MODES = {
  OPENROUTER: 'openrouter',
  COMPLETE: 'complete',
};

export const APIFY_COST_PER_LEAD = 0.008;

let _mode =
  (typeof window !== 'undefined' && localStorage.getItem(STORAGE_KEY)) ||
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
        className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-all ${
          mode === COST_MODES.OPENROUTER
            ? 'bg-white font-semibold text-[#6366F1] shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        title="Show only OpenRouter LLM costs (excluding Apify & free-tier Groq)"
      >
        OpenRouter Only
      </button>
      <button
        type="button"
        onClick={() => setCostMode(COST_MODES.COMPLETE)}
        className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-all ${
          mode === COST_MODES.COMPLETE
            ? 'bg-white font-semibold text-[#6366F1] shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        title="Show full combined costs (OpenRouter + Apify + Groq)"
      >
        Complete Cost
      </button>
    </div>
  );
}
