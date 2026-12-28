// Round58 admin verify: Settings/Telemetry array teaser/fx/storage/balance/cost fake nahi
import assert from 'node:assert'
import fs from 'node:fs'
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok', n, m) }
const { chartNumber } = await import('./chartNumbers.js')
ok(chartNumber(['50']) === 0 && chartNumber(true) === 0 && chartNumber(['94']) === 0
  && chartNumber(50) === 50 && chartNumber('94.5') === 94.5 && chartNumber(0.5) === 0.5,
  'settings/telemetry array number fake nahi, asal salamat')
const settings = fs.readFileSync(new URL('../pages/SettingsPage.jsx', import.meta.url), 'utf8')
const telemetry = fs.readFileSync(new URL('../pages/TelemetryPage.jsx', import.meta.url), 'utf8')
ok(!/(?<![A-Za-z])Number\(s\.|(?<![A-Za-z])Number\(storage|(?<![A-Za-z])Number\(teaserPercentage\)|(?<![A-Za-z])Number\(manualFxRate\)/.test(settings)
  && settings.includes('chartNumber(s.teaserVisiblePercent') && settings.includes('chartNumber(s.usdToInrRate)')
  && !settings.includes('String(logoUrl)'),
  'settings page data Number()/String() coercion nahi, chartNumber wired')
ok(!/(?<![A-Za-z])Number\(balance|(?<![A-Za-z])Number\(stats|(?<![A-Za-z])Number\(c\./.test(telemetry)
  && telemetry.includes('chartNumber(balance.limit)') && telemetry.includes('chartNumber(c.costUsd'),
  'telemetry page data Number() coercion nahi, chartNumber wired')
console.log(`ROUND58-ADMIN ${n}/${n} PASS`)
