import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
const {chartNumber}=await import('./chartNumbers.js')
ok(chartNumber(['85'])===0&&chartNumber(85)===85,'delivery score array fake nahi, asal salamat')
for(const [f,label,needle] of [
 ['../components/charts/AttributionChart.jsx','attribution',"s62(d.source)"],
 ['../components/charts/SkillGapHeatmap.jsx','skillgap',"s62(d.skill)"],
 ['../components/crm/DeliveryModal.jsx','delivery',"s62(candidate?.reportUrl)"]]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round62')&&s.includes(needle)&&!s.includes('String(candidate.reportUrl)')&&!s.includes('String(item.role)'),
  `${label} array text asal fake nahi, s62 wired`)
}
console.log(`ROUND62-ADMIN ${n}/${n} PASS`)
