import React, { useState, useEffect } from 'react';
import { COST_MODES, normalizeCostMode, readStoredCostMode } from './costModeCore.js';

const STORAGE_KEY = 'cgps_cost_mode';
export { COST_MODES };

export const APIFY_COST_PER_LEAD = 0.008;

let _mode = typeof window !== 'undefined' ? readStoredCostMode(localStorage) : COST_MODES.OPENROUTER;

const _listeners = new Set();

export function getCostMode() {
  return _mode;
}

export function setCostMode(mode) {
  _mode = normalizeCostMode(mode);
  try {
    localStorage.setItem(STORAGE_KEY, _mode);
  } catch {}
  _listeners.forEach((fn) => { try { fn(_mode); } catch {} });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('cgps:cost_mode_change', { detail: _mode })
    );
  }
}

export function useCostMode() {
  const [mode, setMode] = useState(_mode);

  useEffect(() => {
    setMode(_mode);
    _listeners.add(setMode);
    const onCustom = (e) => {
      if (e?.detail) setMode(normalizeCostMode(e.detail));
    };
    window.addEventListener('cgps:cost_mode_change', onCustom);
    return () => {
      _listeners.delete(setMode);
      window.removeEventListener('cgps:cost_mode_change', onCustom);
    };
  }, []);

  return mode;
}

// Round71: array size/className coercion se asal toggle style fake.
const s71 = (v) => (typeof v === 'string' ? v : '');
export function CostModeToggle({ size = 'sm', className = '' }) {
  const mode = useCostMode();

  return (
    <div
      role="group"
      aria-label="Cost Display Mode"
      data-size={s71(size) || 'sm'}
      className={`inline-flex items-center rounded-lg border border-[#E2E8F0] bg-slate-100 p-0.5 text-xs select-none ${s71(className)}`}
    >
      <button
        type="button"
        onClick={() => setCostMode(COST_MODES.OPENROUTER)}
        className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-all ${
          mode === COST_MODES.OPENROUTER
            ? 'bg-white font-semibold text-[#15803D] shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        title="Show only OpenRouter LLM costs (excluding Apify & free-tier Groq)"
      >
        OR Only
      </button>
      <button
        type="button"
        onClick={() => setCostMode(COST_MODES.COMPLETE)}
        className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-all ${
          mode === COST_MODES.COMPLETE
            ? 'bg-white font-semibold text-[#15803D] shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        title="Show full combined costs (OpenRouter + Apify + Groq)"
      >
        All Cost
      </button>
    </div>
  );
}
