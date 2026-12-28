// Round45 admin verify: format array fake + WhatsApp 00 prefix
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const fmt = await import('./format.js')
ok(fmt.formatUsd([]) === '—' && fmt.formatUsd([5]) === '—' && fmt.formatInr([]) === '—', 'array amount $0.00/$5 fake nahi')
ok(fmt.formatNumber([]) === '—' && fmt.formatPct([]) === '—' && fmt.getScoreTone([]) === 'neutral', 'array number/pct/score fake nahi')
ok(fmt.formatUsd(5) === '$5.00' && fmt.formatUsd(0) === '$0.00' && fmt.getScoreTone(80) === 'emerald', 'asal number/0/score salamat')
ok(fmt.normalizeWhatsAppUrl('0014155550132') === 'https://wa.me/14155550132', '00 prefix kata, US wa.me sahi')
ok(fmt.normalizeWhatsAppUrl('0091 98765 43210') === 'https://wa.me/919876543210', '0091 prefix kata, India wa.me sahi')
ok(fmt.normalizeWhatsAppUrl('+1 (415) 555-0132') === 'https://wa.me/14155550132' && fmt.normalizeWhatsAppUrl('9876543210') === 'https://wa.me/919876543210', 'asal +1 / India 10-digit salamat')
console.log(`ROUND45-ADMIN ${n}/${n} PASS`)
