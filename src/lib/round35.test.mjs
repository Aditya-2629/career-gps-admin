// Round35 admin tod-phod: client-side CSV formula injection band.
import assert from 'node:assert';
import fs from 'node:fs';
import { csvCell } from './csvCell.js';
let pass = 0;
for (const evil of ['=2+5', '+cmd', '-cmd', '@cmd', ' =cmd', '\t=cmd', '|cmd', '\uFEFF=cmd']) {
  const out = csvCell(evil);
  assert.ok(out.startsWith('"\'') || out.startsWith("'"), `neutral: ${JSON.stringify(evil)} -> ${out}`);
}
assert.equal(csvCell('Aditya Kumar'), '"Aditya Kumar"');
assert.equal(csvCell('a"b'), '"a""b"');
assert.equal(csvCell('x,y'), '"x,y"');
assert.equal(csvCell(null), '""');
assert.equal(csvCell(85), '"85"');
pass++; console.log('ok csvCell formula guard');
const ghost = fs.readFileSync(new URL('../components/live/GhostLeadsTable.jsx', import.meta.url), 'utf8');
const crm = fs.readFileSync(new URL('../pages/CandidatesCRMPage.jsx', import.meta.url), 'utf8');
assert.ok(ghost.includes('row.map(csvCell)'), 'ghost export csvCell use karta hai');
assert.ok(crm.includes('row.map(csvCell)'), 'selected export csvCell use karta hai');
pass++; console.log('ok dono client CSV export wired');
console.log(`\nRound35 admin: ${pass}/${pass} = 100% (referent: Round35 admin checks)`);
