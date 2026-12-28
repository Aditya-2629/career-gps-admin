import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../pages/MarketEnginePage.jsx','marketengine',"s66(role.roleName)",'{role.roleName ||'],
 ['../components/market/BucketInspectorDrawer.jsx','bucketinspector',"s66(jd.title)",'{jd.title ||'],
 ['../pages/TelemetryPage.jsx','telemetry',"s66(c.stage)",'{c.stage ||']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round66')&&s.includes(needle)&&!s.includes(bad),
  `${label} array role/title/stage asal fake nahi, s66 wired`)
}
console.log(`ROUND66-ADMIN ${n}/${n} PASS`)
