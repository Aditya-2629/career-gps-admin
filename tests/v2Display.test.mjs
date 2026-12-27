import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeShipGate,
  shipGateFromError,
  listRowV2Badges,
  scoreBreakdownRows,
  keywordAlignmentDisplay,
  linkedinDisplay,
  prepDisplay,
  prepDocSourceLabel,
  diagnosisDisplay,
  priorityActionRows,
} from '../src/lib/v2Display.js';

test('ship gate: blocked with string and object reasons', () => {
  const gate = normalizeShipGate({
    shipGate: {
      blocked: true,
      reasons: ['X placeholder left', { code: 'PREP_MISSING', message: 'Prep not ready' }],
    },
  });
  assert.equal(gate.present, true);
  assert.equal(gate.blocked, true);
  assert.deepEqual(gate.reasons, ['X placeholder left', 'Prep not ready (PREP_MISSING)']);
});

test('ship gate: clear, absent, and list-row boolean flag', () => {
  assert.deepEqual(normalizeShipGate({ v2: { shipGate: { blocked: false, reasons: [] } } }), {
    present: true,
    blocked: false,
    reasons: [],
  });
  assert.equal(normalizeShipGate({}).present, false);
  assert.equal(normalizeShipGate(null).blocked, false);
  const row = normalizeShipGate({ shipGateBlocked: true });
  assert.equal(row.present, true);
  assert.equal(row.blocked, true);
  assert.deepEqual(row.reasons, []);
});

test('ship gate from 409 deliver error body', () => {
  const err = {
    status: 409,
    data: { success: false, shipGate: { blocked: true, reasons: ['Truth issue unresolved'] } },
  };
  const gate = shipGateFromError(err);
  assert.equal(gate.blocked, true);
  assert.deepEqual(gate.reasons, ['Truth issue unresolved']);
  assert.equal(shipGateFromError({ status: 500, data: {} }).present, false);
});

test('list badges only where data is present', () => {
  assert.deepEqual(listRowV2Badges({ name: 'A' }), []);
  const badges = listRowV2Badges({
    shipGateBlocked: true,
    needsAdminReview: true,
    prepStatus: 'pending_admin_send',
  });
  assert.deepEqual(
    badges.map((b) => b.key),
    ['ship-gate', 'needs-review', 'prep-pending']
  );
  assert.equal(listRowV2Badges({ prepStatus: 'blocked' })[0].label, 'Prep blocked');
  assert.deepEqual(listRowV2Badges({ prepStatus: 'sent' }), []);
});

test('score breakdown: null is not assessed, never 0', () => {
  const rows = scoreBreakdownRows({
    resume: { score: 42, max: 50 },
    linkedin: { score: null, max: 20 },
    marketFit: null,
    bullets: 'not_assessed',
  });
  const byLabel = Object.fromEntries(rows.map((r) => [r.label, r]));
  assert.equal(byLabel.Resume.display, '42/50');
  assert.equal(byLabel.Linkedin.display, 'Not assessed');
  assert.equal(byLabel.Linkedin.score, null);
  assert.equal(byLabel['Market Fit'].display, 'Not assessed');
  assert.equal(byLabel.Bullets.display, 'Not assessed');
  assert.ok(!rows.some((r) => r.display.startsWith('0/')));
});

test('score breakdown: array shape and real zero stays zero', () => {
  const rows = scoreBreakdownRows([
    { label: 'ATS', score: 0, max: 70 },
    { label: 'LinkedIn', assessed: false, score: 0, max: 30 },
  ]);
  assert.equal(rows[0].display, '0/70');
  assert.equal(rows[1].display, 'Not assessed');
  assert.deepEqual(scoreBreakdownRows(undefined), []);
});

test('keyword alignment groups and counts', () => {
  const k = keywordAlignmentDisplay({
    matchedInExperience: ['SQL', { skill: 'Python' }],
    skillsOnlyUnverified: ['Tableau'],
    missingFromResume: [{ keyword: 'dbt' }],
    skillsWallCount: 24,
    marketMatchPct: 68,
  });
  assert.deepEqual(k.proven, ['SQL', 'Python']);
  assert.deepEqual(k.skillsOnly, ['Tableau']);
  assert.deepEqual(k.missing, ['dbt']);
  assert.equal(k.skillsWallCount, 24);
  assert.equal(k.marketMatchPct, 68);
  const empty = keywordAlignmentDisplay(null);
  assert.equal(empty.present, false);
  assert.equal(empty.skillsWallCount, null);
});

test('linkedin: null score is could-not-access, never invented', () => {
  const li = linkedinDisplay({
    score: null,
    dataAvailable: false,
    truthIssues: [],
    recommendedHeadline: 'Data Analyst | Open to Work',
    headlineHasOpenToWork: true,
  });
  assert.equal(li.assessed, false);
  assert.equal(li.scoreDisplay, 'Could not access / not assessed');
  assert.equal(li.headlineHasOpenToWork, true);
});

test('linkedin: one score, truth issues with evidence, headline flag derived', () => {
  const li = linkedinDisplay({
    score: 71,
    dataAvailable: true,
    truthIssues: [
      {
        field: 'Current role',
        issue: 'Claims current job not on resume',
        evidence: 'LinkedIn: Acme 2024–present; resume ends 2023',
        fix: 'Correct the end date',
      },
      'Headline title mismatch',
    ],
    recommendedHeadline: 'Healthcare Data Analyst | SQL, Python',
  });
  assert.equal(li.scoreDisplay, '71/100');
  assert.equal(li.headlineHasOpenToWork, false);
  assert.equal(li.truthIssues.length, 2);
  assert.match(li.truthIssues[0].evidence, /Acme/);
  assert.equal(li.truthIssues[1].title, 'Headline title mismatch');
});

test('prep display: status, counts, design, download lock', () => {
  const prep = prepDisplay({
    status: 'pending_admin_send',
    suggestedMetricCount: 9,
    prepCardCount: 14,
    prepDesign: { metrics: ['a', 'b', 'c'], claims: 5 },
    candidateDownloadAllowed: false,
  });
  assert.equal(prep.statusLabel, 'Prep pending send');
  assert.equal(prep.suggestedMetricCount, 9);
  assert.equal(prep.prepCardCount, 14);
  assert.equal(prep.designMetricsCount, 3);
  assert.equal(prep.designClaimsCount, 5);
  assert.equal(prep.candidateDownloadAllowed, false);
  assert.equal(prepDisplay({ status: 'blocked' }).statusLabel, 'Prep blocked');
  assert.equal(prepDisplay(null).present, false);
});

test('prep doc source label only when API labels it', () => {
  assert.equal(prepDocSourceLabel({ source: 'prep_design' }), 'Prep design (V2)');
  assert.equal(prepDocSourceLabel({ source: 'fallback' }), 'Fallback prep doc');
  assert.equal(
    prepDocSourceLabel(null, { prep: { prepDesign: { metrics: [], claims: [] } } }),
    'Prep design (V2)'
  );
  assert.equal(prepDocSourceLabel({ status: 'generated' }), null);
  assert.equal(prepDocSourceLabel(null, undefined), null);
});

test('diagnosis bottleneck from string and object', () => {
  assert.equal(diagnosisDisplay('ATS screening').bottleneck, 'ATS screening');
  const d = diagnosisDisplay({ bottleneck: 'Recruiter screen', summary: 'No metrics' });
  assert.equal(d.bottleneck, 'Recruiter screen');
  assert.equal(d.summary, 'No metrics');
  assert.equal(diagnosisDisplay(null).present, false);
});

test('priority actions capped at 3', () => {
  const rows = priorityActionRows([
    'Fix headline',
    { action: 'Verify Tableau', why: 'Skills-only' },
    { title: 'Send prep' },
    { title: 'Fourth must not show' },
  ]);
  assert.equal(rows.length, 3);
  assert.equal(rows[1].title, 'Verify Tableau');
  assert.equal(rows[1].detail, 'Skills-only');
  assert.deepEqual(priorityActionRows('nope'), []);
});

import {
  formatIstTimestamp,
  attemptRows,
  latestAttemptDisplay,
} from '../src/lib/v2Display.js';

test('IST timestamp format is exact Asia/Kolkata', () => {
  // 10:12 UTC = 15:42 IST
  assert.equal(
    formatIstTimestamp('2026-12-25T10:12:00.000Z'),
    '25 Dec 2026, 3:42 PM IST'
  );
  // IST midnight edge: 18:30 UTC = 00:00 IST next day
  assert.equal(
    formatIstTimestamp('2026-12-25T18:30:00.000Z'),
    '26 Dec 2026, 12:00 AM IST'
  );
  assert.equal(formatIstTimestamp(null), '');
  assert.equal(formatIstTimestamp('not-a-date'), '');
});

test('attempt rows are chronological with attempt + report times', () => {
  const rows = attemptRows([
    {
      attemptedAt: '2026-12-25T10:12:00.000Z',
      reportGeneratedAt: '2026-12-25T10:15:00.000Z',
      status: 'report_generated',
    },
    {
      attemptedAt: '2026-12-24T04:30:00.000Z',
      reportGeneratedAt: null,
      status: 'abandoned',
    },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].n, 1);
  assert.equal(rows[0].attemptedAt, '24 Dec 2026, 10:00 AM IST');
  assert.equal(rows[0].reportGeneratedAt, '');
  assert.equal(rows[0].status, 'Abandoned');
  assert.equal(rows[1].attemptedAt, '25 Dec 2026, 3:42 PM IST');
  assert.equal(rows[1].reportGeneratedAt, '25 Dec 2026, 3:45 PM IST');
  assert.deepEqual(attemptRows(undefined), []);
});

test('latest attempt display, with labelled createdAt fallback', () => {
  const withAttempts = latestAttemptDisplay({
    attempts: [
      { attemptedAt: '2026-12-24T04:30:00.000Z', status: 'abandoned' },
      {
        attemptedAt: '2026-12-25T10:12:00.000Z',
        reportGeneratedAt: '2026-12-25T10:15:00.000Z',
        status: 'report_generated',
      },
    ],
    createdAt: '2026-12-20T00:00:00.000Z',
  });
  assert.equal(withAttempts.isFallback, false);
  assert.equal(withAttempts.count, 2);
  assert.equal(withAttempts.attemptedAt, '25 Dec 2026, 3:42 PM IST');
  assert.equal(withAttempts.reportGeneratedAt, '25 Dec 2026, 3:45 PM IST');

  const fallback = latestAttemptDisplay({
    createdAt: '2026-12-25T10:12:00.000Z',
    updatedAt: '2026-12-25T11:12:00.000Z',
  });
  assert.equal(fallback.isFallback, true);
  assert.equal(fallback.attemptedAt, '25 Dec 2026, 3:42 PM IST');
  assert.equal(fallback.reportGeneratedAt, '25 Dec 2026, 4:42 PM IST');
  assert.equal(latestAttemptDisplay({}), null);
});
