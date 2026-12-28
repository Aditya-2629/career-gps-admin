import assert from 'node:assert'; import fs from 'node:fs'
let n=0; const ok=(c,m)=>{assert(c,m);n++;console.log('ok',n,m)}
const {chartNumber}=await import('./chartNumbers.js')
ok(chartNumber(['0.5'])===0&&chartNumber(true)===0&&chartNumber(0.5)===0.5&&chartNumber('85')===85,'dossier/kanban array cost/score fake nahi, asal salamat')
const dos=fs.readFileSync(new URL('../components/crm/CandidateDossierDrawer.jsx',import.meta.url),'utf8')
ok(dos.includes("from '../../lib/chartNumbers'")&&dos.includes('chartNumber(v)')&&dos.includes('merged.aiCostUsd')
 &&dos.includes('Array.isArray(val)) return fallback')
 &&!/(?<![A-Za-z])Number\((?!s\.replace)/.test(dos),'dossier data Number() coercion nahi, chartNumber wired')
const kan=fs.readFileSync(new URL('../components/crm/KanbanBoard.jsx',import.meta.url),'utf8')
ok(kan.includes("from '../../lib/chartNumbers'")&&kan.includes('chartNumber(')
 &&kan.includes("typeof row.leadStage === 'string'")
 &&!/(?<![A-Za-z])Number\((?!s\.replace)/.test(kan),'kanban data Number()/stage coercion nahi, chartNumber wired')
console.log(`ROUND60-ADMIN ${n}/${n} PASS`)
