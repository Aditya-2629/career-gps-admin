import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/charts/AttributionChart.jsx','attribution',"s68(entry.name)",'{entry.name}'],
 ['../components/charts/TrafficFunnelDiagram.jsx','funnel',"s68(stage.label)",'{stage.label}'],
 ['../components/telemetry/ModelSwitcherCard.jsx','modelswitcher',"s68(task.label)",'{task.label}']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round68')&&s.includes(needle)&&!s.includes(bad),
  `${label} array naam/label/model asal fake nahi, s68 wired`)
}
console.log(`ROUND68-ADMIN ${n}/${n} PASS`)
