// Round54 admin verify: format hex/exp fake money/pct/score,
// decimals/rate hex, asal decimal + comma-lane preserved
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const f = await import('./format.js')
ok(f.formatUsd('0x10') === '—' && f.formatUsd('1e3') === '—'
  && f.formatUsd(16) === '$16.00' && f.formatUsd('16.5') === '$16.50'
  && f.formatUsd('1,200') === '—',
  'formatUsd hex/exp fake $ nahi, asal $16 salamat, comma lane wahi')
ok(f.formatInr('0x10') === '—' && f.formatDualCurrency('0x10') === '— · —'
  && f.formatNumber('0x10') === '—' && f.formatPct('0x10') === '—'
  && f.formatNumber(1200) === '1,200' && f.formatPct(16) === '16.0%',
  'formatInr/dual/number/pct hex fake nahi, asal salamat')
ok(f.getScoreTone('0x10') === 'neutral' && f.getScoreTone(88) === 'emerald'
  && f.formatUsd(16, '0x2') === '$16.00'
  && f.formatInr(10, 0, '0x5f') !== '₹950',
  'format score/decimals/rate hex fake nahi, asal salamat')
console.log(`ROUND54-ADMIN ${n}/${n} PASS`)
