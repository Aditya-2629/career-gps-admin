import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../pages/CandidatesCRMPage.jsx','crm','selectedIds[id] === true','Boolean(selectedIds[id])'],
 ['../components/crm/KanbanBoard.jsx','kanban',"typeof l._id === 'string'",'String(l._id || l.id) === String(id)'],
 ['../components/market/BucketInspectorDrawer.jsx','bucket',"typeof j._id === 'string'",'String(j._id || j.id) !== String(jdId)']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round79')&&s.includes(needle)&&!s.includes(bad),
  `${label} array selected/id asal fake nahi, Round79 guard wired`)
}
console.log(`ROUND79-ADMIN ${n}/${n} PASS`)
