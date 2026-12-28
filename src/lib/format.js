export const DEFAULT_USD_TO_INR = 94;

// Keep for static/non-reactive fallback imports
export const USD_TO_INR = DEFAULT_USD_TO_INR;

import { getFxRate } from './fxRate.js'; // Round39 node-testable

// Round39: null/''/true Number() se 0/0/1 ban ke fake number banta tha — missing = —, asli 0 salamat.
// Round42: decimals -1/101/NaN par toLocaleString/toFixed RangeError se
// poora admin page crash (Round41 CountUp fix format.js mein bacha tha) —
// decimals hamesha 0-6 band mein, garbage par default.
function safeDecimals(decimals, fallback) {
  // Round50: [2]/true decimals Number() se 2/1 ban jaata tha.
  const d = typeof decimals === 'number' ? decimals
    : (typeof decimals === 'string' && /^\d+$/.test(decimals.trim())
      ? Number(decimals) : NaN);
  return Number.isFinite(d) ? Math.min(6, Math.max(0, Math.trunc(d))) : fallback;
}
// Round54: '0x10'/'1e3' Number() se $16/₹1,504/16% fake money banta tha —
// sirf decimal number/string asal amount hai.
function decimalNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v !== 'string') return NaN;
  const t = v.trim();
  return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(t) ? Number(t) : NaN;
}
export function formatUsd(amount, decimals = 2) {
  const num = decimalNum(amount);
  if (!Number.isFinite(num)) return '—';
  const d = safeDecimals(decimals, 2);
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  })}`;
}

/**
 * formatInr(usdAmount, decimals?, rate?)
 * rate: explicit override; if omitted, reads from live fxRate store.
 */
export function formatInr(usdAmount, decimals = 0, rate) {
  const num = decimalNum(usdAmount);
  if (!Number.isFinite(num)) return '—';
  // Round50: rate [95] array Number() se 95 ban ke INR badal deta tha.
  const rateNum = decimalNum(rate);
  const r = Number.isFinite(rateNum) && rateNum >= 20 && rateNum <= 300 ? rateNum : getFxRate();
  const inr = num * r;
  const d = safeDecimals(decimals, 0);
  return `₹${inr.toLocaleString('en-IN', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  })}`;
}

export function formatDualCurrency(usdAmount, usdDecimals = 2, rate) {
  return `${formatUsd(usdAmount, usdDecimals)} · ${formatInr(usdAmount, 0, rate)}`;
}

export function formatNumber(val) {
  const num = decimalNum(val);
  if (!Number.isFinite(num)) return '—';
  return num.toLocaleString('en-IN');
}

export function formatPct(val, decimals = 1) {
  const num = decimalNum(val);
  if (!Number.isFinite(num)) return '—';
  return `${num.toFixed(safeDecimals(decimals, 1))}%`;
}

function safeDate(dateInput) {
  // Round47: formatDate(true)='01 Jan 1970', relative(true)='20814d ago',
  // array date bhi asal ban jaata tha — sirf string/number/Date.
  if (!dateInput || (typeof dateInput !== 'string' && typeof dateInput !== 'number' && !(dateInput instanceof Date))) return null;
  const d = new Date(dateInput);
  return Number.isNaN(d.getTime()) ? null : d;
}
export function formatRelativeTime(dateInput) {
  if (!dateInput) return '—';
  const date = safeDate(dateInput);
  if (!date) return '—';
  const rawDiffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (rawDiffSec < -60) return '—'; // Round39: future timestamp "0s ago" fake tha
  const diffSec = Math.max(0, rawDiffSec);
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function formatDate(dateInput) {
  if (!dateInput) return '—';
  const date = safeDate(dateInput);
  if (!date) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getScoreTone(score) {
  const n = decimalNum(score);
  if (!Number.isFinite(n)) return 'neutral';
  if (n >= 75) return 'emerald';
  if (n >= 50) return 'amber';
  return 'rose';
}

export function normalizeWhatsAppUrl(phone, text = '', locationHint = '') {
  if (!phone) return null;
  if (typeof phone !== 'string' && typeof phone !== 'number') return null; // Round47: [number] array wa.me link fake
  const rawFull = String(phone).trim();
  // Round39: "ext 89" ke digits number mein chipak ke galat insaan ka
  // wa.me link bana dete the — extension pehle kaato.
  const raw = rawFull.replace(/\b(?:ext\.?|extension|x)\s*\d+\s*$/i, '').trim();
  const hasPlus = raw.startsWith('+');
  // Round45: "00" international prefix wa.me mein chipka rehta tha
  // (wa.me/0091... galat/band link) — 00 kaato, asal country code rakho.
  const digits = raw.replace(/[^\d]/g, '').replace(/^00(?=\d{10,})/, '');
  if (!digits) return null;

  let normalized = digits;
  if (hasPlus) {
    normalized = digits;
  } else if (digits.length >= 11 && digits.length <= 15) {
    normalized = digits;
  } else if (digits.length === 10) {
    const isUsFormat = /^\(\d{3}\)/.test(raw);
    const isIndiaLocation = /\b(india|hyderabad|bengaluru|bangalore|mumbai|delhi|chennai|pune|ahmedabad|kolkata|jaipur|kochi|indore|lucknow|surat|vadodara|noida|gurgaon|gurugram)\b/i.test(String(locationHint || ''));
    const isUsLocation = !isIndiaLocation && (
      /\b(us|usa|united states|canada|ca)\b/i.test(String(locationHint || '')) ||
      /,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b/.test(
        String(locationHint || '')
      ));
    if (isIndiaLocation && /^[6-9]/.test(digits)) {
      normalized = `91${digits}`;
    } else if (isUsFormat || isUsLocation) {
      normalized = `1${digits}`;
    } else if (/^[6-9]/.test(digits)) {
      normalized = `91${digits}`;
    } else {
      normalized = `1${digits}`;
    }
  }

  // Round39: 5-digit / 20-digit garbage ka wa.me link nahi (E.164 7-15,
  // bina country-code ke 10 se kam = adhura number).
  if (normalized.length < 10 || normalized.length > 15) return null;
  // Round50: text object/true/array wa.me mein [object Object] jaata tha.
  const cleanText = typeof text === 'string' ? text : '';
  return `https://wa.me/${normalized}${cleanText ? `?text=${encodeURIComponent(cleanText)}` : ''}`;
}
