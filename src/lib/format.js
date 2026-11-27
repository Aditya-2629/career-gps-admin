export const DEFAULT_USD_TO_INR = 94;

// Keep for static/non-reactive fallback imports
export const USD_TO_INR = DEFAULT_USD_TO_INR;

import { getFxRate } from './fxRate';

export function formatUsd(amount, decimals = 2) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/**
 * formatInr(usdAmount, decimals?, rate?)
 * rate: explicit override; if omitted, reads from live fxRate store.
 */
export function formatInr(usdAmount, decimals = 0, rate) {
  const num = Number(usdAmount);
  if (!Number.isFinite(num)) return '₹0';
  const r = Number.isFinite(Number(rate)) && Number(rate) > 0
    ? Number(rate)
    : getFxRate();
  const inr = num * r;
  return `₹${inr.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatDualCurrency(usdAmount, usdDecimals = 2, rate) {
  return `${formatUsd(usdAmount, usdDecimals)} · ${formatInr(usdAmount, 0, rate)}`;
}

export function formatNumber(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN');
}

export function formatPct(val, decimals = 1) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0%';
  return `${num.toFixed(decimals)}%`;
}

export function formatRelativeTime(dateInput) {
  if (!dateInput) return '—';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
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
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getScoreTone(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return 'neutral';
  if (n >= 75) return 'emerald';
  if (n >= 50) return 'amber';
  return 'rose';
}

export function normalizeWhatsAppUrl(phone, text = '', locationHint = '') {
  if (!phone) return null;
  const raw = String(phone).trim();
  const hasPlus = raw.startsWith('+');
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return null;

  let normalized = digits;
  if (hasPlus) {
    normalized = digits;
  } else if (digits.length >= 11 && digits.length <= 15) {
    normalized = digits;
  } else if (digits.length === 10) {
    const isUsFormat = /^\(\d{3}\)/.test(raw);
    const isUsLocation =
      /\b(us|usa|united states|canada|ca)\b/i.test(String(locationHint || '')) ||
      /,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b/.test(
        String(locationHint || '')
      );
    if (isUsFormat || isUsLocation) {
      normalized = `1${digits}`;
    } else if (/^[6-9]/.test(digits)) {
      normalized = `91${digits}`;
    } else {
      normalized = `1${digits}`;
    }
  }

  return `https://wa.me/${normalized}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
