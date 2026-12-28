// Round57 admin verify: CRM/Market array score/cost/JD-count fake nahi (source + chartNumber)
import assert from 'node:assert'
import fs from 'node:fs'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const { chartNumber } = await import('./chartNumbers.js')
ok(chartNumber(['90']) === 0 && chartNumber(true) === 0 && chartNumber(['0.5']) === 0
  && chartNumber(90) === 90 && chartNumber('90') === 90 && chartNumber(0.5) === 0.5,
  'crm/market array score-cost fake nahi, asal salamat')
const crm = fs.readFileSync(new URL('../pages/CandidatesCRMPage.jsx', import.meta.url), 'utf8')
const market = fs.readFileSync(new URL('../pages/MarketEnginePage.jsx', import.meta.url), 'utf8')
ok(!/(?<![A-Za-z])Number\(row\.|(?<![A-Za-z])Number\(r\.|(?<![A-Za-z])Number\(v\)|(?<![A-Za-z])Number\(usd\)/.test(crm)
  && !/(?<![A-Za-z])Number\(weight\)|(?<![A-Za-z])Number\(rawWeight\)|(?<![A-Za-z])Number\(role\.|(?<![A-Za-z])Number\(b\.jobCount|(?<![A-Za-z])Number\(item\.|(?<![A-Za-z])Number\(s\.weight\)/.test(market)
  && crm.includes('chartNumber(row.overallScore') && market.includes('chartNumber(role.jobCount'),
  'crm/market pages data Number() coercion nahi, chartNumber wired')
console.log(`ROUND57-ADMIN ${n}/${n} PASS`)
