import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
const {chartNumber}=await import('./chartNumbers.js')
ok(chartNumber(['80'])===0&&chartNumber(true)===0&&chartNumber(80)===80&&chartNumber('80')===80,'bucket/balance/cooldown/price array fake nahi, asal salamat')
for(const [f,label] of [['../components/market/BucketInspectorDrawer.jsx','bucket'],['../components/layout/AdminShell.jsx','shell'],['../components/telemetry/KeyPoolMatrix.jsx','keypool'],['../components/telemetry/ModelSwitcherCard.jsx','model']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes("from '../../lib/chartNumbers'")&&s.includes('chartNumber(')&&!/(?<![A-Za-z.])Number\((?!s\.replace|e\.target)/.test(s),`${label} data Number() coercion nahi, chartNumber wired`)
}
console.log(`ROUND61-ADMIN ${n}/${n} PASS`)
