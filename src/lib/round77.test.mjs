import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../pages/KnowledgeBasePage.jsx','knowledgebase',"(selected.approved ?? selected.isActive ?? true) === true",'Boolean(selected.approved'],
 ['../pages/OverviewPage.jsx','overview',"l.reportUnlocked === true",'Boolean(l.reportUnlocked'],
 ['../components/crm/CandidateDossierDrawer.jsx','dossier',"merged.reportUnlocked === true",'Boolean(\n    merged.reportUnlocked']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round77')&&s.includes(needle)&&!s.includes(bad),
  `${label} array approved/booked/unlock asal fake nahi, Round77 guard wired`)
}
console.log(`ROUND77-ADMIN ${n}/${n} PASS`)
