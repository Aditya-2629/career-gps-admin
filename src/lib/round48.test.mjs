// Round48 admin verify: PDF date 1970 + formatText JSON/[object] + download name
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const p = await import('./exportQuestionnairePdf.js')
const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
ok(p.safeDateText(true) === today && p.safeDateText(['2020-01-02']) === today, 'admin PDF date true/array 1970/fake nahi, today fallback')
ok(p.safeDateText('2020-01-02').includes('2020') && p.safeDateText(Date.UTC(2020, 0, 2)).includes('2020'), 'asal admin PDF date salamat')
ok(p.formatText({ x: 1 }) === 'Not provided' && p.formatText([{ name: { x: 1 } }, true, 'SQL']) === 'SQL', 'formatText object JSON/[object] nahi, asal SQL salamat')
ok(p.formatText({ label: 'Data Analyst' }) === 'Data Analyst' && p.formatText('Asha') === 'Asha' && p.formatText(true) === 'Yes', 'asal formatText label/naam/bool salamat')
import fs from 'node:fs'
const src = fs.readFileSync(new URL('./api.js', import.meta.url), 'utf8')
const helpers = src.slice(src.indexOf('export function safeResumeDownload'), src.indexOf('export const api = {'))
const a = await import(`data:text/javascript,${encodeURIComponent(helpers)}`)
ok(src.includes('safeResumeDownload(candidateName, version)'), 'download asal mein safe helper use karta hai (source)')
ok(a.safeResumeDownload({ x: 1 }, { x: 1 }).filename === 'candidate-updated-resume.docx', 'download naam/version object fake nahi')
ok(a.safeResumeDownload(['Asha'], true).filename === 'candidate-updated-resume.docx', 'download naam array/version true fake nahi')
ok(a.safeResumeDownload('Asha Rao', 'original').filename === 'asha-rao-original-resume.docx', 'asal download naam/version salamat')
console.log(`ROUND48-ADMIN ${n}/${n} PASS`)
