// Round33 admin tod-phod: image-guard port/length + apiBase exact host.
import assert from 'node:assert';
import { isPublicHttpsImageUrl } from './publicHttpsImageUrl.js';
import { isAllowedApiBaseUrl } from './apiBaseGuard.js';

let pass = 0;
assert.equal(isPublicHttpsImageUrl('https://media.licdn.com:8443/x.jpg'), false);
assert.equal(isPublicHttpsImageUrl(`https://example.com/${'a'.repeat(5000)}.png`), false);
assert.equal(isPublicHttpsImageUrl('https://media.licdn.com/a.jpg'), true);
assert.equal(isPublicHttpsImageUrl('https://media.licdn.com:443/a.jpg'), true);
pass++; console.log('ok image guard port/length');

const def = 'http://localhost:5000';
for (const bad of [
  'https://evil-tenant.onrender.com',
  'https://anything.crafture.me',
  'https://crafture.me',
  'https://carrer-gps-asess.onrender.com:8443',
  'https://carrer-gps-asess.onrender.com/evil',
  'https://carrer-gps-asess.onrender.com?x=1',
  'https://careergps.api.crafture.me#frag',
]) assert.equal(isAllowedApiBaseUrl(bad, def), false, bad);
for (const good of [
  '',
  'https://carrer-gps-asess.onrender.com',
  'https://careergps.api.crafture.me',
  'http://localhost:5000',
  'http://127.0.0.1:5000',
]) assert.equal(isAllowedApiBaseUrl(good, def), true, good);
// custom staging sirf build-time default exact se
assert.equal(isAllowedApiBaseUrl('https://staging.example.internal', 'https://staging.example.internal'), true);
pass++; console.log('ok apiBase exact host');

console.log(`\nRound33 admin: ${pass}/${pass} = 100% (referent: Round33 admin checks)`);
