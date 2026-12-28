// Round43 admin verify: questionnaire PDF fake score/date/yoe/pct
import assert from 'node:assert'
import fs from 'node:fs'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
// jsPDF import node mein bhaari hai; helpers source se nikaal ke chalao
// (exact wahi code jo PDF use karta hai).
const src = fs.readFileSync(new URL('./exportQuestionnairePdf.js', import.meta.url), 'utf8')
const helpers = src.slice(src.indexOf('export function safeScoreText'), src.indexOf('function isNonEmpty'))
const mod = await import(`data:text/javascript,${encodeURIComponent(helpers)}`)
ok(mod.safeScoreText(true) === '—' && mod.safeScoreText(150) === '—' && mod.safeScoreText(-1) === '—', 'score true/150/-1 fake /100 nahi')
ok(mod.safeScoreText(72) === '72/100' && mod.safeScoreText('72') === '72/100' && mod.safeScoreText(0) === '0/100', 'asal score salamat')
ok(mod.safeScoreText({}) === '—' && mod.safeScoreText(NaN) === '—' && mod.safeScoreText(null) === '—', 'score object/NaN/null dash')
ok(mod.safeYoeText(NaN) === 'Not provided' && mod.safeYoeText(999) === 'Not provided' && mod.safeYoeText({}) === 'Not provided', 'yoe NaN/999/object fake nahi')
ok(mod.safeYoeText(5) === '5 YOE' && mod.safeYoeText('3 to 5 years') === '3 to 5 years', 'asal yoe salamat')
ok(mod.safePctText({}) === 'Not provided' && mod.safePctText(150) === 'Not provided' && mod.safePctText('150%') === 'Not provided', 'pct object/150 fake nahi')
ok(mod.safePctText(60) === '60%' && mod.safePctText('50%–79% (Moderately Targeted)') === '50%–79% (Moderately Targeted)', 'asal pct + band salamat')
ok(!/Invalid/.test(mod.safeDateText('garbage-date')) && /2026/.test(mod.safeDateText('2026-12-28T00:00:00Z')), 'invalid date PDF mein nahi, asal date salamat')
ok(src.includes('safeScoreText(lead.overallScore') && src.includes('safeDateText(rawDate)') && src.includes('.slice(0, 60)'), 'PDF asal mein helpers + filename cap use karta hai (source)')
console.log(`ROUND43-ADMIN ${n}/${n} PASS`)
