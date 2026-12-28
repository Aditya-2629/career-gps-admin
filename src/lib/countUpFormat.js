// Round41: CountUp admin par "NaN"/"∞" dikha sakta tha (backend se
// NaN/Infinity numericValue) aur decimals -1/101 par toLocaleString
// RangeError se poora admin page crash. Pure helper taaki node test
// asal code chala sake. Missing/garbage = 0 nahi, caller "—" dikhaye:
// isliye valid flag alag hai.
export function sanitizeCountUp(value, decimals = 0) {
  // Round46: [5] -> "5", "abc5" -> 5 fake number admin par dikhta tha.
  // Sirf asal number ya saaf numeric string ($/comma/% chalega).
  const numeric = typeof value === 'number'
    ? value
    : typeof value === 'string' && /^[+-]?\$?[\d,]+(?:\.\d+)?%?$/.test(value.trim())
      ? parseFloat(value.trim().replace(/[$,%]/g, ''))
      : NaN
  const valid = Number.isFinite(numeric)
  const d = Number.isFinite(decimals) ? Math.min(6, Math.max(0, Math.trunc(decimals))) : 0
  return { valid, target: valid ? numeric : 0, decimals: d }
}
export function formatCountUp(value, decimals = 0) {
  const { valid, target, decimals: d } = sanitizeCountUp(value, decimals)
  if (!valid) return '—'
  return target.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d })
}
