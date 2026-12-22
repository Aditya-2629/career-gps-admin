import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReportUrl, normalizeReportUrl } from '../src/lib/reportUrl.js';

const BASE = 'https://careergps.crafture.me';
const ID = '0123456789abcdef01234567';

test('buildReportUrl uses path format', () => {
  assert.equal(buildReportUrl(BASE, ID), `${BASE}/report/${ID}`);
  assert.equal(buildReportUrl(`${BASE}/`, ID), `${BASE}/report/${ID}`);
  assert.equal(buildReportUrl(BASE, ''), `${BASE}/report`);
});

test('normalizeReportUrl converts old query format', () => {
  assert.equal(
    normalizeReportUrl(`${BASE}/report?userId=${ID}`, BASE),
    `${BASE}/report/${ID}`,
  );
  assert.equal(
    normalizeReportUrl(`${BASE}/report/?userId=${ID}`, BASE),
    `${BASE}/report/${ID}`,
  );
});

test('normalizeReportUrl preserves other query params', () => {
  assert.equal(
    normalizeReportUrl(`${BASE}/report?userId=${ID}&coupon=ABC123`, BASE),
    `${BASE}/report/${ID}?coupon=ABC123`,
  );
});

test('normalizeReportUrl leaves correct and unrelated URLs untouched', () => {
  assert.equal(normalizeReportUrl(`${BASE}/report/${ID}`, BASE), `${BASE}/report/${ID}`);
  assert.equal(
    normalizeReportUrl(`${BASE}/assessment?userId=${ID}`, BASE),
    `${BASE}/assessment?userId=${ID}`,
  );
});

test('normalizeReportUrl falls back to building from id', () => {
  assert.equal(normalizeReportUrl('', BASE, ID), `${BASE}/report/${ID}`);
  assert.equal(normalizeReportUrl(null, BASE, ID), `${BASE}/report/${ID}`);
});

test('normalizeReportUrl rebuilds broken stored links from fallback id', () => {
  assert.equal(normalizeReportUrl(`${BASE}/report?userId=`, BASE, ID), `${BASE}/report/${ID}`);
  assert.equal(normalizeReportUrl(`${BASE}/report?userId`, BASE, ID), `${BASE}/report/${ID}`);
  assert.equal(normalizeReportUrl(`${BASE}/report`, BASE, ID), `${BASE}/report/${ID}`);
  assert.equal(normalizeReportUrl('   ', BASE, ID), `${BASE}/report/${ID}`);
});

test('normalizeReportUrl absolutizes relative report links', () => {
  assert.equal(normalizeReportUrl(`/report/${ID}`, BASE), `${BASE}/report/${ID}`);
  assert.equal(normalizeReportUrl(`/report?userId=${ID}`, BASE), `${BASE}/report/${ID}`);
});
