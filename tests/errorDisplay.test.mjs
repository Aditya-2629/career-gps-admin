import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeErrorList,
  normalizeErrorDetail,
  summarizeErrors,
  filterErrors,
  stepsPresent,
  statusLabel,
  isTodayIst,
} from '../src/lib/errorDisplay.js';

const SAMPLE = {
  errors: [
    {
      id: 'err_1',
      step: 'linkedin',
      code: 'LI_SCRAPE_TIMEOUT',
      summary: 'LinkedIn profile load nahi ho paya',
      count: 12,
      firstSeenAt: '2026-12-24T04:30:00.000Z',
      lastSeenAt: '2026-12-25T10:12:00.000Z',
      status: 'open',
      affectedCandidates: 4,
    },
    {
      id: 'err_2',
      step: 'pdf',
      code: 'PDF_RENDER_FAIL',
      summary: 'Report PDF nahi bana',
      count: 3,
      firstSeenAt: '2026-12-20T04:30:00.000Z',
      lastSeenAt: '2026-12-21T04:30:00.000Z',
      status: 'resolved',
      affectedCandidates: 2,
    },
  ],
};

test('list: contract shape normalised, open first', () => {
  const list = normalizeErrorList(SAMPLE);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'err_1');
  assert.equal(list[0].stepLabel, 'LinkedIn');
  assert.equal(list[0].count, 12);
  assert.equal(list[0].affectedCandidates, 4);
  assert.equal(statusLabel(list[0].status), 'Abhi chal raha hai');
  assert.equal(statusLabel(list[1].status), 'Theek ho gaya');
});

test('list: defensive shapes, never fake rows', () => {
  assert.deepEqual(normalizeErrorList(null), []);
  assert.deepEqual(normalizeErrorList({}), []);
  assert.deepEqual(normalizeErrorList({ errors: 'nope' }), []);
  assert.deepEqual(normalizeErrorList({ errors: [] }), []);
  assert.equal(normalizeErrorList(SAMPLE.errors).length, 2);
  assert.equal(normalizeErrorList({ data: SAMPLE }).length, 2);
  assert.equal(normalizeErrorList({ data: SAMPLE.errors }).length, 2);
});

test('list: missing fields stay honest (null count, plain fallback summary)', () => {
  const [e] = normalizeErrorList({ errors: [{ step: 'db', status: 'weird' }] });
  assert.equal(e.step, 'database');
  assert.equal(e.stepLabel, 'Database');
  assert.equal(e.summary, 'Database step par error aaya');
  assert.equal(e.count, null);
  assert.equal(e.affectedCandidates, null);
  assert.equal(e.id, null);
  assert.equal(e.status, 'open');
  assert.equal(e.lastSeenAt, null);
});

test('step aliases map to the nine plain steps', () => {
  const list = normalizeErrorList({
    errors: [
      { id: 'a', step: 'delivery' },
      { id: 'b', step: 'access-code' },
      { id: 'c', step: 'jd_scrape' },
      { id: 'd', step: 'something_new' },
    ],
  });
  const byId = Object.fromEntries(list.map((e) => [e.id, e]));
  assert.equal(byId.a.stepLabel, 'Deliver');
  assert.equal(byId.b.stepLabel, 'Coupon');
  assert.equal(byId.c.stepLabel, 'Scrape');
  assert.equal(byId.d.stepLabel, 'Something New');
});

test('summary: today (IST), open count, top step by open occurrences', () => {
  // 25 Dec 2026, 17:00 IST
  const now = new Date('2026-12-25T11:30:00.000Z');
  const s = summarizeErrors(normalizeErrorList(SAMPLE), now);
  assert.equal(s.todayCount, 1);
  assert.equal(s.openCount, 1);
  assert.equal(s.resolvedCount, 1);
  assert.equal(s.topStep.label, 'LinkedIn');
  assert.equal(s.topStep.total, 12);
  assert.deepEqual(summarizeErrors([], now), {
    total: 0,
    todayCount: 0,
    openCount: 0,
    resolvedCount: 0,
    topStep: null,
  });
});

test('isTodayIst uses IST day boundary, not UTC', () => {
  const now = new Date('2026-12-25T11:30:00.000Z'); // 25 Dec IST
  assert.equal(isTodayIst('2026-12-24T19:00:00.000Z', now), true); // 25 Dec 00:30 IST
  assert.equal(isTodayIst('2026-12-24T18:00:00.000Z', now), false); // 24 Dec 23:30 IST
  assert.equal(isTodayIst('not-a-date', now), false);
  assert.equal(isTodayIst(null, now), false);
});

test('filters by step and status', () => {
  const list = normalizeErrorList(SAMPLE);
  assert.equal(filterErrors(list, { step: 'pdf' }).length, 1);
  assert.equal(filterErrors(list, { status: 'open' })[0].id, 'err_1');
  assert.equal(filterErrors(list, { step: 'pdf', status: 'open' }).length, 0);
  assert.equal(filterErrors(list).length, 2);
});

test('stepsPresent: only steps with errors, canonical order', () => {
  assert.deepEqual(stepsPresent(normalizeErrorList(SAMPLE)), [
    { id: 'linkedin', label: 'LinkedIn', count: 1 },
    { id: 'pdf', label: 'PDF', count: 1 },
  ]);
  assert.deepEqual(stepsPresent([]), []);
});

test('detail: message, meta rows, report refs reduced to ids only', () => {
  const d = normalizeErrorDetail({
    ...SAMPLE.errors[0],
    message: 'Scrape timed out after 30s',
    meta: { provider: 'apify', retries: 2, nested: { a: 1 }, empty: null },
    reportRefs: ['rep_1', { id: 'rep_2', email: 'private@example.com' }, { nope: 1 }],
  });
  assert.equal(d.message, 'Scrape timed out after 30s');
  assert.deepEqual(d.reportRefs, ['rep_1', 'rep_2']);
  assert.deepEqual(
    d.metaRows.map((r) => r.label),
    ['provider', 'retries', 'nested']
  );
  assert.equal(d.metaRows[2].value, '{"a":1}');
  // wrapped shapes + junk
  assert.equal(normalizeErrorDetail({ error: SAMPLE.errors[0] }).id, 'err_1');
  assert.equal(normalizeErrorDetail(null).message, '');
  assert.deepEqual(normalizeErrorDetail(undefined).reportRefs, []);
});

test('detail: asal backend shape — lastReportRef/affectedUserIds/reopened dikhta hai', () => {
  // Backend detail ka asal payload (25 Dec contract): pehle UI sirf
  // reportRefs padhta tha jo backend bhejta hi nahi tha — khali aata tha.
  const d = normalizeErrorDetail({
    success: true,
    error: {
      id: 'err_9',
      step: 'linkedin',
      code: 'LINKEDIN_SCRAPE_FAILED',
      summary: 'LinkedIn profile nahi khula',
      count: 7,
      status: 'open',
      reopenedCount: 2,
      resolvedAt: '2026-12-24T10:00:00.000Z',
      affectedCandidateCount: 3,
      firstSeenAt: '2026-12-23T04:30:00.000Z',
      lastSeenAt: '2026-12-25T10:12:00.000Z',
      message: 'Apify quota hit',
      meta: { reason: 'empty_or_quota' },
      lastUserId: '507f1f77bcf86cd799439011',
      lastReportRef: 'job_abc123',
      reportRefs: ['job_abc123'],
      affectedUserIds: [
        '507f1f77bcf86cd799439011',
        '507f1f77bcf86cd799439012',
        '507f1f77bcf86cd799439013',
      ],
    },
  });
  assert.deepEqual(d.reportRefs, ['job_abc123']);
  assert.equal(d.affectedUserIds.length, 3);
  assert.equal(d.lastUserId, '507f1f77bcf86cd799439011');
  assert.equal(d.reopenedCount, 2);
  assert.equal(d.resolvedAt, '2026-12-24T10:00:00.000Z');
  assert.equal(d.affectedCandidates, 3);
});

test('detail: purana backend (reportRefs nahi, sirf lastReportRef) bhi chalega', () => {
  const d = normalizeErrorDetail({
    error: { id: 'e1', step: 'pdf', lastReportRef: 'job_old', affectedUserIds: ['u1'] },
  });
  assert.deepEqual(d.reportRefs, ['job_old']);
  assert.deepEqual(d.affectedUserIds, ['u1']);
  assert.equal(d.reopenedCount, 0);
  assert.equal(d.resolvedAt, null);
});

test('list: resolved refresh ke baad bhi rehta hai — Theek ho gaya filter kaam karta hai', () => {
  // status=all&limit=200 wali list: open + resolved dono aate hain,
  // summary sahi base par banta hai.
  const list = normalizeErrorList({
    total: 2,
    errors: [
      { ...SAMPLE.errors[0], reopenedCount: 1 },
      SAMPLE.errors[1],
    ],
  });
  assert.equal(list.length, 2);
  assert.equal(filterErrors(list, { status: 'resolved' }).length, 1);
  assert.equal(filterErrors(list, { status: 'resolved' })[0].id, 'err_2');
  const s = summarizeErrors(list, new Date('2026-12-25T11:30:00.000Z'));
  assert.equal(s.openCount, 1);
  assert.equal(s.resolvedCount, 1);
  assert.equal(list[0].reopenedCount, 1);
});
