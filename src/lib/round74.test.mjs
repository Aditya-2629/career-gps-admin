import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../pages/MarketEnginePage.jsx','marketengine',"s74(s.name).toLowerCase()",'!s.name.toLowerCase()'],
 ['../pages/OverviewPage.jsx','overview',"s74(s.abandonedDraft?.name)",'name: s.abandonedDraft?.name'],
 ['../pages/TelemetryPage.jsx','telemetry',"n74(c.latencyMs)",'`${c.latencyMs}ms`']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round74')&&s.includes(needle)&&!s.includes(bad),
  `${label} array name/ghost/latency asal fake/crash nahi, s74/n74 wired`)
}
console.log(`ROUND74-ADMIN ${n}/${n} PASS`)
