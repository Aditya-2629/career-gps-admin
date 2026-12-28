import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/market/SpecializationTag.jsx','specializationtag',"s69(spec.label)",'{spec.label}'],
 ['../components/ui/Primitives.jsx','primitives',"s69(title)",'{title}'],
 ['../components/layout/AdminShell.jsx','adminshell',"s69(apiError.message)",'{apiError.message}']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round69')&&s.includes(needle)&&!s.includes(bad),
  `${label} array naam/label/message asal fake nahi, s69 wired`)
}
console.log(`ROUND69-ADMIN ${n}/${n} PASS`)
