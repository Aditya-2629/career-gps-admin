// Round28 tod-phod: admin CSP (vercel + _headers same, rewrites salamat),
// candidate href safeHref, API base allowlist (token evil host ko nahi).
// Run: node --test src/lib/round28.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { safeHref } from './safeHref.js';
import { isAllowedApiBaseUrl } from './apiBaseGuard.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

test('vercel.json: original rewrites salamat + CSP headers', () => {
  const v = JSON.parse(read('../../vercel.json'));
  assert.deepEqual(v.rewrites, [
    { source: '/api/:path*', destination: 'https://careergps.api.crafture.me/api/:path*' },
    { source: '/(.*)', destination: '/index.html' },
  ]);
  const headers = Object.fromEntries(v.headers[0].headers.map((h) => [h.key, h.value]));
  const csp = headers['Content-Security-Policy'];
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("script-src 'self';"), csp); // unsafe-inline/eval script mein kabhi nahi
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(csp.includes("frame-src 'none'"));
  assert.ok(csp.includes("base-uri 'self'"));
  assert.ok(csp.includes("form-action 'self'"));
  // asal runtime origins: fonts, same-origin api proxy, Render preset, localhost dev preset, custom logo https img
  for (const need of [
    'https://fonts.googleapis.com',
    'https://fonts.gstatic.com',
    "connect-src 'self' https://*.crafture.me https://*.onrender.com http://localhost:5000",
    "img-src 'self' data: blob: https:",
    "worker-src 'self' blob:",
  ]) {
    assert.ok(csp.includes(need), need);
  }
  // localhost preset tootega isliye upgrade-insecure-requests nahi hai
  assert.ok(!csp.includes('upgrade-insecure-requests'));
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.equal(headers['Referrer-Policy'], 'no-referrer');
  assert.ok(headers['Permissions-Policy'].includes('camera=()'));
});

test('public/_headers CSP vercel.json ke barabar (drift band)', () => {
  const v = JSON.parse(read('../../vercel.json'));
  const csp = v.headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value;
  const cf = read('../../public/_headers');
  assert.ok(cf.includes(`Content-Security-Policy: ${csp}`), '_headers CSP alag hai');
  assert.ok(cf.includes('X-Frame-Options: DENY'));
});

test('safeHref: javascript/data/file band, asal link salamat', () => {
  assert.equal(safeHref('javascript:alert(1)//linkedin.com/in/x'), '#');
  assert.equal(safeHref('JaVaScRiPt:alert(1)'), '#');
  assert.equal(safeHref('data:text/html,<script>alert(1)</script>'), '#');
  assert.equal(safeHref('file:///etc/passwd'), '#');
  assert.equal(safeHref('vbscript:msgbox(1)'), '#');
  assert.equal(safeHref('https://www.linkedin.com/in/some-one'), 'https://www.linkedin.com/in/some-one');
  assert.equal(safeHref('linkedin.com/in/some-one'), 'https://linkedin.com/in/some-one');
  assert.equal(safeHref('https://wa.me/919999999999?text=hi'), 'https://wa.me/919999999999?text=hi');
  assert.equal(safeHref(''), '#');
  assert.equal(safeHref(null), '#');
  assert.equal(safeHref(undefined), '#');
});

test('api base allowlist: token sirf apne host ko', () => {
  const def = 'http://localhost:5000';
  assert.equal(isAllowedApiBaseUrl('', def), true); // same-origin proxy
  assert.equal(isAllowedApiBaseUrl('https://careergps.api.crafture.me', def), true);
  assert.equal(isAllowedApiBaseUrl('https://carrer-gps-asess.onrender.com', def), true);
  assert.equal(isAllowedApiBaseUrl('http://localhost:5000', def), true);
  assert.equal(isAllowedApiBaseUrl('http://127.0.0.1:5000', def), true);
  assert.equal(isAllowedApiBaseUrl('https://evil.example.com', def), false);
  assert.equal(isAllowedApiBaseUrl('https://evilcrafture.me', def), false);
  assert.equal(isAllowedApiBaseUrl('https://crafture.me.evil.example.com', def), false);
  assert.equal(isAllowedApiBaseUrl('https://onrender.com.evil.example.com', def), false);
  assert.equal(isAllowedApiBaseUrl('http://careergps.api.crafture.me', def), false); // http sirf localhost
  assert.equal(isAllowedApiBaseUrl('https://user:pass@careergps.api.crafture.me', def), false);
  assert.equal(isAllowedApiBaseUrl('javascript:alert(1)', def), false);
  assert.equal(isAllowedApiBaseUrl('not a url', def), false);
  // build-time default exact value trusted hai
  assert.equal(isAllowedApiBaseUrl('https://staging.example.internal', 'https://staging.example.internal'), true);
});

test('sab admin href safeHref se guzarte hain (source scan)', () => {
  const files = [
    '../components/crm/CandidateDossierDrawer.jsx',
    '../components/crm/DeliveryModal.jsx',
    '../components/crm/KanbanBoard.jsx',
    '../components/live/GhostLeadsTable.jsx',
    '../pages/CandidatesCRMPage.jsx',
    '../pages/OverviewPage.jsx',
  ];
  for (const f of files) {
    const src = read(f);
    for (const m of src.matchAll(/href=\{([^}]*)\}/g)) {
      assert.ok(
        m[1].includes('safeHref') || m[1].trim() === 'linkedinHref',
        `${f}: raw href ${m[0]}`
      );
    }
  }
  // linkedinHref khud safeHref se banta hai
  assert.ok(read('../components/crm/CandidateDossierDrawer.jsx').includes("safeHref(s63(rawLinkedin)) !== '#'")); // Round63 string-only, safeHref khada
});
