// Round56 admin verify: chart array/true number fake nahi
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const { chartNumber } = await import('./chartNumbers.js')
ok(chartNumber(['50']) === 0 && chartNumber(true) === 0 && chartNumber('0x10') === 0
  && chartNumber({ valueOf: () => 50 }) === 0 && chartNumber(50) === 50
  && chartNumber('50') === 50 && chartNumber('2.5') === 2.5,
  'chart array/true/hex fake nahi, asal number salamat')
ok(chartNumber(NaN) === 0 && chartNumber(Infinity) === 0 && chartNumber(null) === 0
  && chartNumber('') === 0 && chartNumber(-3) === -3,
  'chart NaN/Infinity/null honest 0, asal negative salamat')
console.log(`ROUND56-ADMIN ${n}/${n} PASS`)
