import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../pages/CandidatesCRMPage.jsx','crm',"typeof l._id === 'string'",'String(l._id || l.id) === String(leadIdParam)'],
 ['../pages/MarketEnginePage.jsx','market',"typeof j._id === 'string'",'String(j._id || j.id) !== String(jdId)'],
 ['../components/crm/KanbanBoard.jsx','kanban',"typeof leadId === 'string'",'String(leadId)']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round80')&&s.includes(needle)&&!s.includes(bad),`${label} array id asal fake nahi, Round80 guard wired`)
}
console.log(`ROUND80-ADMIN ${n}/${n} PASS`)
