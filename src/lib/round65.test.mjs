import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/layout/CommandPalette.jsx','commandpalette',"s65(l.candidateName)",'{l.candidateName ||'],
 ['../components/ui/ToastProvider.jsx','toast',"s65(item?.message)",'title, message, duration = 3500'],
 ['../pages/LoginPage.jsx','login',"typeof err?.message === 'string'",'setError(err.message']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round65')&&s.includes(needle)&&!s.includes(bad),
  `${label} array naam/message/error asal fake nahi, s65 wired`)
}
console.log(`ROUND65-ADMIN ${n}/${n} PASS`)
