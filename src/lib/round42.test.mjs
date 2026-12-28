// Round42 admin verify: format decimals RangeError crash (CountUp class format.js mein bacha tha)
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const f = await import('./format.js')
ok(f.formatUsd(1, -1) === '$1' && f.formatUsd(1, 101) === '$1.000000', 'formatUsd decimals -1/101 crash nahi, 0-6 band')
ok(f.formatUsd(1, NaN) === '$1.00' && f.formatUsd(1.5, 2.9) === '$1.50', 'formatUsd NaN/fraction decimals default/trunc')
ok(f.formatInr(1, -1) === '₹94' && f.formatInr(1, NaN) === '₹94', 'formatInr decimals garbage crash nahi')
ok(f.formatPct(12.34, 101) === '12.340000%' && f.formatPct(12.34, -1) === '12%', 'formatPct decimals 101/-1 crash nahi')
ok(f.formatDualCurrency(1, -5).startsWith('$1'), 'dual currency garbage decimals crash nahi')
ok(f.formatUsd(0) === '$0.00' && f.formatUsd(null) === '—' && f.formatPct(0) === '0.0%', 'asli 0 salamat, missing — salamat')
ok(f.formatUsd(1234.5, 2) === '$1,234.50' && f.formatInr(100) === '₹9,400', 'asal paisa format salamat')
console.log(`ROUND42-ADMIN ${n}/${n} PASS`)
