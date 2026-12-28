import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
for(const [f,label,needle,bad] of [
 ['../components/crm/KanbanBoard.jsx','kanban',"s64(row.name)",'{row.name ||'],
 ['../pages/KnowledgeBasePage.jsx','knowledgebase',"s64(e.role)",'String(v).toLowerCase'],
 ['../pages/OverviewPage.jsx','overview',"s64(l.followUpDate)",'String(l.followUpDate)']]){
 const s=fs.readFileSync(new URL(f,import.meta.url),'utf8')
 ok(s.includes('Round64')&&s.includes(needle)&&!s.includes(bad),
  `${label} array naam/role/date/url asal fake nahi, s64 wired`)
}
console.log(`ROUND64-ADMIN ${n}/${n} PASS`)
