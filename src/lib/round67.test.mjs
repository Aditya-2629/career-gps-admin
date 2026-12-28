import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/charts/ModelBreakdownDonut.jsx','donut',"s67(item.name)",'{item.name}'],
 ['../components/telemetry/KeyPoolMatrix.jsx','keypool',"s67(item.maskedKey)",'{item.maskedKey}'],
 ['../components/charts/CostTrendChart.jsx','costtrend',"s67(d?.date)",'date: d.date']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round67')&&s.includes(needle)&&!s.includes(bad),
  `${label} array model/provider/date asal fake nahi, s67 wired`)
}
console.log(`ROUND67-ADMIN ${n}/${n} PASS`)
