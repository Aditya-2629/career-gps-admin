import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/ui/Primitives.jsx','primitives',"s72(className)",'${className}'],
 ['../components/ui/ToastProvider.jsx','toastprovider',"s72(item?.type)",'type = \'success\''],
 ['../components/charts/ModelBreakdownDonut.jsx','donut',"s72(title)",'{title}</h3>']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round72')&&s.includes(needle)&&!s.includes(bad),
  `${label} array className/type/title asal fake nahi, s72 wired`)
}
console.log(`ROUND72-ADMIN ${n}/${n} PASS`)
