// Round51 admin verify: date epoch fake + pct band garbage + yoe
// garbage + filename/download-naam garbage
import assert from 'node:assert'
import fs from 'node:fs'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const eq = await import('./exportQuestionnairePdf.js')
const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
ok(eq.safeDateText(72) === today && eq.safeDateText('72') === today
  && eq.safeDateText('2026-12-28T10:00:00Z') === 'Dec 28, 2026'
  && eq.safeDateText(1767225600000) === 'Jan 1, 2026',
  'date 72/epoch-chhota fake 1970 nahi, asal ISO/epoch salamat')
ok(eq.safePctText('abc%def') === 'Not provided'
  && eq.safePctText('50%–79% (Moderately Targeted)') === '50%–79% (Moderately Targeted)'
  && eq.safePctText(72) === '72%', 'pct band garbage nahi, asal band salamat')
ok(eq.safeYoeText('abc') === 'Not provided' && eq.safeYoeText('72') === 'Not provided'
  && eq.safeYoeText('5') === '5 YOE' && eq.safeYoeText('3-5 years') === '3-5 years'
  && eq.safeYoeText(5) === '5 YOE', 'yoe garbage/72 fake nahi, asal yoe salamat')
const apiSrc = fs.readFileSync(new URL('./api.js', import.meta.url), 'utf8')
ok(apiSrc.includes("if (typeof raw !== 'string' || !raw) return null;")
  && apiSrc.includes("typeof fallbackName === 'string' && fallbackName.trim()"),
  'admin filename/download-naam garbage guard (source)')
console.log(`ROUND51-ADMIN ${n}/${n} PASS`)
