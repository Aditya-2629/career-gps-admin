// Round41 admin verify: CountUp NaN/Infinity/decimals crash + costMode garbage storage
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const cu = await import('./countUpFormat.js')
ok(cu.formatCountUp(NaN) === '—' && cu.formatCountUp(Infinity) === '—' && cu.formatCountUp('garbage') === '—', 'NaN/Infinity/garbage admin par —, fake number nahi')
ok(cu.formatCountUp(1234.5, 2) === '1,234.50' && cu.formatCountUp(0) === '0', 'asal number + asli 0 salamat')
ok(cu.sanitizeCountUp(5, -1).decimals === 0 && cu.sanitizeCountUp(5, 101).decimals === 6 && cu.sanitizeCountUp(5, NaN).decimals === 0, 'decimals -1/101/NaN RangeError crash nahi')
ok(cu.formatCountUp('$1,200.50', 2) === '1,200.50', 'string paisa parse salamat')
const cm = await import('./costModeCore.js')
ok(cm.normalizeCostMode('garbage') === 'openrouter' && cm.normalizeCostMode('complete') === 'complete' && cm.normalizeCostMode(null) === 'openrouter', 'garbage cost mode OR-only default, complete salamat')
ok(cm.readStoredCostMode({ getItem: () => 'complete' }) === 'complete', 'stored complete salamat')
ok(cm.readStoredCostMode({ getItem: () => { throw new Error('denied') } }) === 'openrouter', 'localStorage throw par admin blank nahi')
ok(cm.readStoredCostMode(null) === 'openrouter' && cm.readStoredCostMode({ getItem: () => 'ALL' }) === 'openrouter', 'null/purana value default')
console.log(`ROUND41-ADMIN ${n}/${n} PASS`)
