// Round53 admin verify: bucketMeta constructor-label function,
// relevant>total gate-ready fake, hex/exp JD count
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const b = await import('./bucketMeta.js')
ok(b.specializationOf({ specialization: 'constructor' }).label === 'Constructor'
  && b.specializationOf({ specialization: 'healthcare' }).label === 'Healthcare'
  && b.specializationOf({ bucketKey: 'data-analyst::supply-chain::3-5' }).label === 'Supply Chain',
  'bucket constructor label function nahi, asal Healthcare/Supply Chain salamat')
ok(b.relevantJdCount({ jobCount: 0, relevantJdCount: 999 }) === 0
  && b.gateState({ specialization: 'healthcare', jobCount: 10, relevantJdCount: 999 }) === 'thin'
  && b.gateState({ specialization: 'healthcare', jobCount: 100, relevantJdCount: 40 }) === 'ready',
  'bucket relevant>total gate ready fake nahi, asal 40/100 ready salamat')
ok(b.totalJdCount({ jobCount: '0x10' }) === null
  && b.totalJdCount({ jobCount: '1e3' }) === null
  && b.totalJdCount({ jobCount: '120' }) === 120
  && b.totalJdCount({ jobCount: 24.9 }) === 24,
  'bucket hex/exp count fake nahi, asal 120/24.9-floor salamat')
console.log(`ROUND53-ADMIN ${n}/${n} PASS`)
