import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../pages/SettingsPage.jsx','settings',"s73(item?.label)",'label: item.label'],
 ['../pages/CandidatesCRMPage.jsx','candidatescrm',"s73(r.name)",'const name = r.name'],
 ['../components/layout/AdminShell.jsx','adminshell',"s73(backendUrl)",'Backend: ${backendUrl}']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round73')&&s.includes(needle)&&!s.includes(bad),
  `${label} array label/name/backendUrl asal fake nahi, s73 wired`)
}
console.log(`ROUND73-ADMIN ${n}/${n} PASS`)
