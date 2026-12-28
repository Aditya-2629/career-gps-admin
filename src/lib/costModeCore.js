// Round41: localStorage mein garbage/ purana value _mode ban jaata tha —
// na OR Only active, na All Cost, costing chup-chaap galat mode mein.
// Module-top localStorage.getItem kuch browser privacy modes mein throw
// karke admin blank bhi kar sakta tha. Pure core, node-testable.
export const COST_MODES = { OPENROUTER: 'openrouter', COMPLETE: 'complete' }
export function normalizeCostMode(value) {
  return value === COST_MODES.COMPLETE ? COST_MODES.COMPLETE : COST_MODES.OPENROUTER
}
export function readStoredCostMode(storage) {
  try { return normalizeCostMode(storage?.getItem('cgps_cost_mode')) }
  catch { return COST_MODES.OPENROUTER }
}
