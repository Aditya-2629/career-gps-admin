import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/crm/DeliveryModal.jsx','delivery',"typeof email === 'string'",'Boolean(email)'],
 ['../pages/OverviewPage.jsx','overview','posthog?.configured === true','Boolean(posthog?.configured)'],
 ['../components/crm/CandidateDossierDrawer.jsx','dossier','anatomyVal === true','Boolean(\n                          anatomyObj']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round78')&&s.includes(needle)&&!s.includes(bad),
  `${label} array send/configured/anatomy asal fake nahi, Round78 guard wired`)
}
console.log(`ROUND78-ADMIN ${n}/${n} PASS`)
