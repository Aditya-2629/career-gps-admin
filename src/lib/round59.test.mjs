import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
const {chartNumber}=await import('./chartNumbers.js')
ok(chartNumber(['500'])===0&&chartNumber(true)===0&&chartNumber(500)===500&&chartNumber('0.5')===0.5,'overview/funnel array visits/cost fake nahi, asal salamat')
const ov=fs.readFileSync(new URL('../pages/OverviewPage.jsx',import.meta.url),'utf8')
const fn=fs.readFileSync(new URL('../components/charts/TrafficFunnelDiagram.jsx',import.meta.url),'utf8')
ok(ov.includes('chartNumber(d.totalVisitors')&&ov.includes('chartNumber(stats?.todayLlmSpendUsd')&&!/(?<![A-Za-z])Number\((?!e\.target)/.test(ov),'overview data Number() coercion nahi, chartNumber wired')
ok(fn.includes('chartNumber(found?.count')&&fn.includes('chartNumber(')&&!/(?<![A-Za-z])Number\((?!isFinite)/.test(fn),'funnel data Number() coercion nahi, chartNumber wired')
console.log(`ROUND59-ADMIN ${n}/${n} PASS`)
