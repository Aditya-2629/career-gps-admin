// Round34 admin tod-phod: safeHref length caps mirror.
import assert from 'node:assert';
import { safeHref } from './safeHref.js';
let pass = 0;
assert.equal(safeHref(`https://example.com/${'a'.repeat(5000)}`), '#');
assert.equal(safeHref(`tel:+${'9'.repeat(500)}`), '#');
assert.equal(safeHref(`mailto:${'a'.repeat(300)}@example.com`), '#');
assert.equal(safeHref('https://www.linkedin.com/in/abc'), 'https://www.linkedin.com/in/abc');
assert.equal(safeHref('tel:+91-99999-88888'), 'tel:+91-99999-88888');
assert.equal(safeHref('mailto:candidate@example.com'), 'mailto:candidate@example.com');
pass++; console.log('ok safeHref length caps');
console.log(`\nRound34 admin: ${pass}/${pass} = 100% (referent: Round34 admin checks)`);
