// Round46 admin verify: template single-pass injection + countUp fake
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const t = await import('./templates.js')
ok(t.interpolateTemplate('Hi {{name}}, score {{score}}', { name: 'A {{score}} B', score: 85 }) === 'Hi A {{score}} B, score 85', 'naam ke andar {{score}} nahi badla (pehle A 85 B)')
ok(t.interpolateTemplate('Hi {{name}}', { name: '{{role}}', role: 'Data Analyst' }) === 'Hi {{role}}', 'naam {{role}} role nahi bana')
ok(t.interpolateTemplate('Hi {{name}}, {{role}} {{score}}/100 {{reportUrl}}', { name: 'Asha', role: 'Data Analyst', score: 85, reportUrl: 'https://x' }) === 'Hi Asha, Data Analyst 85/100 https://x', 'asal template salamat')
ok(t.interpolateTemplate('Hi {{name}} {{phone}}', { name: 'Asha' }) === 'Hi Asha', 'unknown placeholder strip salamat')
const cu = await import('./countUpFormat.js')
ok(cu.formatCountUp([5]) === '—' && cu.formatCountUp('abc5') === '—' && cu.formatCountUp(true) === '—', 'array/abc5/bool fake number nahi')
ok(cu.formatCountUp(1200) === '1,200' && cu.formatCountUp('$1,200') === '1,200' && cu.formatCountUp('85%') === '85', 'asal number/$comma/% salamat')
console.log(`ROUND46-ADMIN ${n}/${n} PASS`)
