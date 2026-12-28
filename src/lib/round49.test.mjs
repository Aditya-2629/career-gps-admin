// Round49 admin verify: bucketKey object passthrough + fxRate [95]
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const bm = await import('./bucketMeta.js')
ok(bm.bucketKeyOf({ key: { x: 1 } }) === '' && bm.bucketKeyOf({ key: ['a::b::c'] }) === ''
  && bm.bucketKeyOf({ bucketKey: true, key: 'data::healthcare::3-5' }) === 'data::healthcare::3-5', 'bucketKey object/array/true fake nahi, asal key salamat')
ok(bm.specializationOf({ key: { x: 1 } }) === null
  && bm.specializationOf({ key: 'data::healthcare::3-5' })?.label === 'Healthcare', 'spec object key fake tag nahi, asal Healthcare salamat')
const fx = await import('./fxRate.js')
fx.setFxRate(94); fx.setFxRate([95])
ok(fx.getFxRate() === 94, 'fx [95] array rate set fake nahi')
fx.setFxRate(true); fx.setFxRate({ x: 1 })
ok(fx.getFxRate() === 94, 'fx true/object rate fake nahi')
fx.setFxRate(95); ok(fx.getFxRate() === 95, 'asal fx 95 salamat')
fx.setFxRate('96'); ok(fx.getFxRate() === 96, 'asal fx "96" salamat')
import fs from 'node:fs'
const page = fs.readFileSync(new URL('../pages/MarketEnginePage.jsx', import.meta.url), 'utf8')
ok(page.includes("typeof v === 'string' && v") && !page.includes('return b.bucketKey || b.key || b._id;'), 'MarketEngine local bucketKey mirror guard (source)')
console.log(`ROUND49-ADMIN ${n}/${n} PASS`)
