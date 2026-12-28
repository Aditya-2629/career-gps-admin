// Round39 admin tod-phod: fake-zero format + WhatsApp extension/length/India + FX absurd rate.
import assert from 'node:assert';
import { formatUsd, formatInr, formatNumber, formatPct, getScoreTone, normalizeWhatsAppUrl, formatRelativeTime } from './format.js';
import { setFxRate, getFxRate } from './fxRate.js';
let pass = 0; const ok = (c, m) => { assert(c, m); pass++; console.log('ok', m); };
ok(formatUsd(null) === '—' && formatUsd('') === '—' && formatUsd(true) === '—', 'missing cost fake $0/$1 nahi');
ok(formatUsd(0) === '$0.00' && formatInr(0) === '₹0', 'asli 0 salamat');
ok(formatInr(null) === '—' && formatNumber(null) === '—' && formatPct(null) === '—', 'missing inr/number/pct fake 0 nahi');
ok(getScoreTone(null) === 'neutral' && getScoreTone(0) === 'rose' && getScoreTone(80) === 'emerald', 'missing score neutral, asli tone salamat');
ok(normalizeWhatsAppUrl('+1 555 123 4567 ext 89') === 'https://wa.me/15551234567', 'extension digits number mein nahi');
ok(normalizeWhatsAppUrl('12345') === null && normalizeWhatsAppUrl('+12345678901234567890') === null, 'garbage length wa.me nahi');
ok(normalizeWhatsAppUrl('9876543210', '', 'Hyderabad, IN') === 'https://wa.me/919876543210', 'Hyderabad IN India (pehle US 1)');
ok(normalizeWhatsAppUrl('9876543210', '', 'Indianapolis, IN') === 'https://wa.me/19876543210', 'Indianapolis IN US salamat');
ok(normalizeWhatsAppUrl('(555) 123-4567') === 'https://wa.me/15551234567', 'US format salamat');
ok(formatRelativeTime(new Date(Date.now() + 86400000)) === '—', 'future timestamp 0s ago fake nahi');
setFxRate(0.001); ok(getFxRate() === 94, 'absurd low FX reject');
setFxRate(100000); ok(getFxRate() === 94, 'absurd high FX reject');
setFxRate(95); ok(getFxRate() === 95 && formatInr(100) === '₹9,500', 'asal FX salamat');
console.log(`\nRound39 admin: ${pass}/${pass} = 100% (referent: Round39 admin checks)`);
