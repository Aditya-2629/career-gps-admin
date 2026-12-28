// Round56: chart data ['50']/true Number() se asal visits/cost fake
// ban jaata tha — sirf asal number ya saaf numeric string gine.
export function chartNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  if (typeof v === 'string' && /^-?\d+(?:\.\d+)?$/.test(v.trim())) return Number(v.trim())
  return 0
}
export default chartNumber
