import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/crm/KanbanBoard.jsx','kanban',"row.unlocked === true",'row.reportUnlocked ||'],
 ['../pages/KnowledgeBasePage.jsx','knowledgebase',"s64(ins.summary)",'ins.summary || ins.insight'],
 ['../components/telemetry/KeyPoolMatrix.jsx','keypool',"idx75 + 1",'#{item.index + 1}']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round75')&&s.includes(needle)&&!s.includes(bad),
  `${label} array unlock/insight/index asal fake nahi, Round75 guard wired`)
}
console.log(`ROUND75-ADMIN ${n}/${n} PASS`)
