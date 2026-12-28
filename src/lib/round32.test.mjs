// Round32 admin tod-phod: image-guard labels + safeHref bare-domain.
import assert from 'node:assert';
import { isPublicHttpsImageUrl } from './publicHttpsImageUrl.js';
import { safeHref } from './safeHref.js';

let pass = 0;
for (const bad of ['https://.example.com/x.png', 'https://a..b.com/x.png',
  'https://exa_mple.com/x.png', 'https://-evil.com/x.png', 'https://192.0.2.1/x.png']) {
  assert.equal(isPublicHttpsImageUrl(bad), false, bad);
}
assert.equal(isPublicHttpsImageUrl('https://media.licdn.com/a.jpg'), true);
pass++; console.log('ok image guard labels');

assert.equal(safeHref('example.com?ref=x'), 'https://example.com?ref=x');
assert.equal(safeHref('example.com:8080/p'), 'https://example.com:8080/p');
assert.equal(safeHref('evil.com@good.com'), '#');
assert.equal(safeHref('javascript:alert(1)'), '#');
pass++; console.log('ok safeHref bare-domain');

console.log(`\nRound32 admin: ${pass}/${pass} = 100% (referent: Round32 admin checks)`);
