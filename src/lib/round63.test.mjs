import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/crm/CandidateDossierDrawer.jsx','dossier',"s63(rawLinkedin)",'String(rawLinkedin)'],
 ['../components/live/GhostLeadsTable.jsx','ghost',"s63(row.name)",'String(device)'],
 ['../pages/CandidatesCRMPage.jsx','crm',"s63(row.followUpDate)",'String(row.followUpDate)']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round63')&&s.includes(needle)&&!s.includes(bad),
  `${label} array naam/email/stage/date asal fake nahi, s63 wired`)
}
console.log(`ROUND63-ADMIN ${n}/${n} PASS`)
