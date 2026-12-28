// Round50 admin verify: formatInr rate [95] + decimals garbage +
// WhatsApp text [object] + template body/key/vars garbage
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const fmt = await import('./format.js')
const fx = await import('./fxRate.js')
fx.setFxRate(94)
ok(fmt.formatInr(10, 0, [95]) === '₹940', 'formatInr rate [95] array fake nahi, store rate salamat')
ok(fmt.formatInr(10, 0, 95) === '₹950' && fmt.formatInr(10, 0, '96') === '₹960', 'asal rate 95/"96" salamat')
ok(fmt.formatUsd(1.234, [2]) === '$1.23' && fmt.formatUsd(1.234, true) === '$1.23'
  && fmt.formatUsd(1.234, 1) === '$1.2', 'decimals array/true fake nahi, asal 1 salamat')
ok(fmt.normalizeWhatsAppUrl('9876543210', { x: 1 }) === 'https://wa.me/919876543210'
  && fmt.normalizeWhatsAppUrl('9876543210', true) === 'https://wa.me/919876543210',
  'WhatsApp text object/true [object] link nahi')
ok(fmt.normalizeWhatsAppUrl('9876543210', 'Hi there') === 'https://wa.me/919876543210?text=Hi%20there',
  'asal WhatsApp text salamat')
const tpl = await import('./templates.js')
ok(tpl.interpolateTemplate({ x: 1 }, { name: 'Asha' }) === ''
  && tpl.interpolateTemplate(true, {}) === ''
  && tpl.interpolateTemplate(['Hi {{name}}'], { name: 'Asha' }) === '', 'template body object/true/array candidate message fake nahi')
ok(tpl.interpolateTemplate('Hi {{name}}', { name: 'Asha' }) === 'Hi Asha', 'asal template salamat')
ok(tpl.interpolateTemplate('Hi {{name}}', null) === 'Hi there', 'template null vars crash nahi')
const norm = tpl.normalizeTemplates([{ key: ['custom_x'], label: 'L', body: 'B' }])
ok(!('custom_x' in norm) || norm.custom_0?.body === 'B', 'template key array asal key fake nahi')
const norm2 = tpl.normalizeTemplates([{ key: 'custom_x', label: 'L', body: 'B' }])
ok(norm2.custom_x?.body === 'B', 'asal template key salamat')
console.log(`ROUND50-ADMIN ${n}/${n} PASS`)
