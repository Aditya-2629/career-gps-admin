import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/motion/AnimatedContent.jsx','animatedcontent',"s71(className)",'className={className}'],
 ['../components/motion/SpotlightCard.jsx','spotlightcard',"s71(className)",'${className}'],
 ['../lib/costMode.jsx','costmode',"s71(className)",'${className}']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round71')&&s.includes(needle)&&!s.includes(bad),
  `${label} array className/size asal fake nahi, s71 wired`)
}
console.log(`ROUND71-ADMIN ${n}/${n} PASS`)
