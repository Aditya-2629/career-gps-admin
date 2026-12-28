// Round44 admin verify: blob filename decode crash + id encode + query garbage
import assert from 'node:assert'
import fs from 'node:fs'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const src = fs.readFileSync(new URL('./api.js', import.meta.url), 'utf8')
const helpers = src.slice(src.indexOf('export function safeDecodeFilename'), src.indexOf('function emitApiError'))
const mod = await import(`data:text/javascript,${encodeURIComponent(helpers)}`)
ok(mod.safeDecodeFilename('resume-100%-final.docx') === 'resume-100%-final.docx', 'akela % filename crash nahi, asal naam fallback')
ok(mod.safeDecodeFilename('resume%20final.docx') === 'resume final.docx', 'asal encoded filename decode salamat')
ok(mod.safeDecodeFilename('') === null && mod.safeDecodeFilename(null) === null, 'khaali filename null')
ok(!/\$\{(id|userId)\}/.test(src), 'admin api mein bina-encode id interpolation nahi (path traversal guard)')
ok((src.match(/encodeURIComponent\(id\)/g) || []).length >= 8 && (src.match(/encodeURIComponent\(userId\)/g) || []).length >= 2, 'lead/user/knowledge ids encode hote hain (source)')
ok(src.includes('safeDecodeFilename(match[1])'), 'blob download asal mein safe decode use karta hai (source)')
console.log(`ROUND44-ADMIN ${n}/${n} PASS`)
