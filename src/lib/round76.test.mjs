import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../pages/CandidatesCRMPage.jsx','candidatescrm',"s76(l.candidateName)",'Boolean(l.reportUnlocked'],
 ['../pages/SettingsPage.jsx','settings',"item.enabled === true",'Boolean(item.enabled)'],
 ['../components/telemetry/ModelSwitcherCard.jsx','modelswitcher',"s76(m.name)",'String(m.name']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round76')&&s.includes(needle)&&!s.includes(bad),
  `${label} array naam/unlock/enabled asal fake nahi, Round76 guard wired`)
}
console.log(`ROUND76-ADMIN ${n}/${n} PASS`)
