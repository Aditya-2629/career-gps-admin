// Round55 admin verify: api-base array host fake allowed nahi,
// asal preset/same-origin/localhost salamat
import assert from 'node:assert'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const g = await import('./apiBaseGuard.js')
ok(g.isAllowedApiBaseUrl(['https://carrer-gps-asess.onrender.com']) === false
  && g.isAllowedApiBaseUrl({ toString: () => 'https://carrer-gps-asess.onrender.com' }) === false
  && g.isAllowedApiBaseUrl(true) === false
  && g.isAllowedApiBaseUrl('https://carrer-gps-asess.onrender.com') === true,
  'apiBase array/object host fake allowed nahi, asal preset salamat')
ok(g.isAllowedApiBaseUrl('') === true
  && g.isAllowedApiBaseUrl('http://localhost:5000') === true
  && g.isAllowedApiBaseUrl('https://evil.onrender.com') === false
  && g.isAllowedApiBaseUrl('https://staging.example.com', ['https://staging.example.com']) === false
  && g.isAllowedApiBaseUrl('https://staging.example.com', 'https://staging.example.com') === true,
  'apiBase same-origin/localhost/default salamat, evil band')
console.log(`ROUND55-ADMIN ${n}/${n} PASS`)
