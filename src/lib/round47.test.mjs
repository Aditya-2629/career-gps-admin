// Round47 admin verify: date 1970/20814d fake + wa array + csv object
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const f = await import('./format.js')
ok(f.formatDate(true) === '—' && f.formatDate(['2026-01-01']) === '—', 'admin date true/array 1970/fake nahi')
ok(f.formatRelativeTime(true) === '—' && f.formatRelativeTime(['2026-01-01']) === '—', 'admin relative true 20814d fake nahi')
ok(f.formatDate('2026-01-01').includes('2026') && f.formatRelativeTime(Date.now() - 5000).endsWith('s ago'), 'asal admin date/relative salamat')
ok(f.normalizeWhatsAppUrl(['9876543210']) === null && f.normalizeWhatsAppUrl({ x: 1 }) === null, 'WhatsApp array/object fake link nahi')
ok(f.normalizeWhatsAppUrl('9876543210') === 'https://wa.me/919876543210', 'asal WhatsApp number salamat')
const c = await import('./csvCell.js')
ok(c.csvCell({ x: 1 }) === '""' && c.csvCell(['=cmd']) === '""', 'admin CSV object/array [object Object] nahi')
ok(c.csvCell('=cmd').includes("'=") && c.csvCell('Asha') === '"Asha"', 'asal admin CSV formula-guard/naam salamat')
console.log(`ROUND47-ADMIN ${n}/${n} PASS`)
