import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/ui/InfoTooltip.jsx','infotooltip',"s70(text)",'{text}'],
 ['../components/motion/CountUp.jsx','countup',"s70(prefix)",'{prefix}'],
 ['../components/motion/ShimmerButton.jsx','shimmerbutton',"s70(size)",'[size]']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round70')&&s.includes(needle)&&!s.includes(bad),
  `${label} array text/prefix/size asal fake nahi, s70 wired`)
}
console.log(`ROUND70-ADMIN ${n}/${n} PASS`)
