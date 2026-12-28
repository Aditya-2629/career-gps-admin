/**
 * fxRate.js — Lightweight reactive USD→INR exchange-rate store.
 *
 * Usage:
 *   import { useFxRate, setFxRate, getFxRate } from '../lib/fxRate';
 *
 *   // In any component:
 *   const rate = useFxRate();         // re-renders on change
 *   const rate = getFxRate();         // snapshot (no subscription)
 *   setFxRate(95);                    // updates all subscribers
 */

const DEFAULT_RATE = 94;
let _rate = DEFAULT_RATE;
const _listeners = new Set();

/** Snapshot read — no subscription */
export function getFxRate() {
  return _rate;
}

/** Push a new rate to all subscribed components */
export function setFxRate(rate) {
  // Round49: [95] array Number() se 95 ban ke rate set kar deta tha.
  const r = typeof rate === 'number' ? rate
    : (typeof rate === 'string' && /^\d+(\.\d+)?$/.test(rate.trim()) ? Number(rate.trim()) : NaN);
  // Round39: 0.001 / 100000 rate saari ₹ costing jhoothi kar deta tha.
  if (!Number.isFinite(r) || r < 20 || r > 300) return;
  _rate = r;
  _listeners.forEach((fn) => fn(_rate));
}

/** React hook — subscribes the component and re-renders on rate change */
import { useState, useEffect } from 'react';

export function useFxRate() {
  const [rate, setRate] = useState(_rate);
  useEffect(() => {
    setRate(_rate); // sync in case rate changed before mount
    _listeners.add(setRate);
    return () => _listeners.delete(setRate);
  }, []);
  return rate;
}
