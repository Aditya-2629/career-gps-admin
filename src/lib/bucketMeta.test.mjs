// Run: node --test src/lib/bucketMeta.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  specializationOf,
  relevantJdCount,
  totalJdCount,
  gateState,
  poolViewMeta,
  RELEVANT_JD_GATE,
} from './bucketMeta.js';

test('specialization from bucket key role::spec::band', () => {
  const b = { bucketKey: 'data-analyst::healthcare::3-5' };
  assert.deepEqual(specializationOf(b), { slug: 'healthcare', label: 'Healthcare' });
  assert.equal(specializationOf({ bucketKey: 'data-analyst::supply-chain::3-5' }).label, 'Supply Chain');
  assert.equal(specializationOf({ bucketKey: 'business-system-analyst::fintech::8+' }).label, 'FinTech');
});

test('general bucket gets no fake tag and no gate', () => {
  const b = { bucketKey: 'data-analyst::3-5', jobCount: 100 };
  assert.equal(specializationOf(b), null);
  assert.equal(gateState(b), null);
  assert.equal(specializationOf({ bucketKey: 'data-analyst::general::3-5' }), null);
  assert.equal(specializationOf(null), null);
  assert.equal(specializationOf({}), null);
});

test('explicit specialization field wins (future pool shape)', () => {
  assert.equal(
    specializationOf({ bucketKey: 'data-analyst::3-5', specialization: 'healthcare' }).label,
    'Healthcare'
  );
  assert.equal(specializationOf({ domainSlug: 'ai-genai' }).label, 'AI / GenAI');
});

test('relevant = pure + flagged-accepted from purity', () => {
  const b = {
    bucketKey: 'data-analyst::healthcare::3-5',
    jobCount: 35,
    purity: { evaluatedJds: 35, pureJds: 22, flaggedAcceptedJds: 5 },
  };
  assert.equal(relevantJdCount(b), 27);
  assert.equal(gateState(b), 'ready');
});

test('thin specialization below 25 gate', () => {
  const b = {
    bucketKey: 'data-analyst::supply-chain::3-5',
    jobCount: 49,
    purity: { evaluatedJds: 49, pureJds: 6, flaggedAcceptedJds: 2 },
  };
  assert.equal(relevantJdCount(b), 8);
  assert.equal(gateState(b), 'thin');
});

test('zero relevant is honest zero, not unknown', () => {
  const b = {
    bucketKey: 'data-analyst::healthcare::6-8',
    jobCount: 1,
    purity: { evaluatedJds: 1, pureJds: 0, flaggedAcceptedJds: 0 },
  };
  assert.equal(relevantJdCount(b), 0);
  assert.equal(gateState(b), 'thin');
  // Empty bucket: 0 even without purity.
  assert.equal(relevantJdCount({ bucketKey: 'x::healthcare::3-5', jobCount: 0 }), 0);
});

test('missing purity on non-empty bucket is unknown, never fake', () => {
  const b = { bucketKey: 'data-analyst::healthcare::3-5', jobCount: 35 };
  assert.equal(relevantJdCount(b), null);
  assert.equal(gateState(b), 'unknown');
  // Purity present but nothing evaluated (no version doc) is also unknown.
  const c = { ...b, purity: { evaluatedJds: 0, pureJds: 0, flaggedAcceptedJds: 0 } };
  assert.equal(relevantJdCount(c), null);
});

test('large counts and direct relevant field', () => {
  const b = {
    bucketKey: 'software-engineer::fintech::6-8',
    jobCount: 5000,
    purity: { evaluatedJds: 5000, pureJds: 4200, flaggedAcceptedJds: 300 },
  };
  assert.equal(relevantJdCount(b), 4500);
  assert.equal(gateState(b), 'ready');
  assert.equal(relevantJdCount({ relevantJdCount: 31, jobCount: 40 }), 31);
});

test('pool view: specialization is a connected subset, general is all JDs', () => {
  const sub = poolViewMeta({ bucketKey: 'data-analyst::healthcare::3-5', poolTotal: 412 });
  assert.equal(sub.kind, 'subset');
  assert.equal(sub.note, 'Subset of general pool · 412 JDs in pool');
  // No pool number from API yet: relationship stated, number not invented.
  assert.equal(poolViewMeta({ bucketKey: 'data-analyst::healthcare::3-5' }).note, 'Subset of general pool');
  const gen = poolViewMeta({ bucketKey: 'data-analyst::3-5', jobCount: 412 });
  assert.equal(gen.kind, 'general');
  assert.equal(gen.note, 'General pool · all JDs');
});

// --- Edge cases added 23 Dec 2026 (admin-UI tester pass) ---

test('gate boundary: 24 relevant is thin, 25 is percentage-ready', () => {
  assert.equal(RELEVANT_JD_GATE, 25);
  const at = (n) => ({
    bucketKey: 'data-analyst::healthcare::3-5',
    jobCount: 40,
    purity: { evaluatedJds: 40, pureJds: n, flaggedAcceptedJds: 0 },
  });
  assert.equal(relevantJdCount(at(24)), 24);
  assert.equal(gateState(at(24)), 'thin');
  assert.equal(relevantJdCount(at(25)), 25);
  assert.equal(gateState(at(25)), 'ready');
  // Fractional counts floor conservatively: 24.9 never crosses the gate.
  const frac = { bucketKey: 'data-analyst::healthcare::3-5', relevantJdCount: 24.9 };
  assert.equal(relevantJdCount(frac), 24);
  assert.equal(gateState(frac), 'thin');
});

test('2-part key is general even if the role name mentions a domain', () => {
  const b = { bucketKey: 'analytics-healthcare::6-8', jobCount: 40 };
  assert.equal(specializationOf(b), null);
  assert.equal(gateState(b), null);
  assert.equal(poolViewMeta(b).kind, 'general');
  assert.equal(poolViewMeta(b).note, 'General pool · all JDs');
  // Empty segments do not invent a specialization either.
  assert.equal(specializationOf({ bucketKey: 'data-analyst::::3-5' }), null);
  assert.equal(specializationOf({ bucketKey: '' }), null);
  assert.equal(specializationOf({ bucketKey: 'healthcare' }), null);
});

test('explicit specialization variants (future pool shape)', () => {
  // domain alias, case/space/underscore normalization.
  assert.equal(specializationOf({ domain: 'Healthcare' }).label, 'Healthcare');
  assert.equal(specializationOf({ specialization: ' supply_chain ' }).label, 'Supply Chain');
  assert.equal(specializationOf({ specialization: 'Supply Chain' }).slug, 'supply-chain');
  // Explicit field wins over a conflicting bucket key.
  assert.equal(
    specializationOf({ bucketKey: 'data-analyst::fintech::3-5', specialization: 'healthcare' }).label,
    'Healthcare'
  );
  // Explicit general suppresses the tag; empty explicit falls back to key.
  assert.equal(
    specializationOf({ bucketKey: 'data-analyst::healthcare::3-5', specialization: 'general' }),
    null
  );
  assert.equal(
    specializationOf({ bucketKey: 'data-analyst::healthcare::3-5', specialization: '  ' }).label,
    'Healthcare'
  );
  // Non-string explicit values never become a fake tag; key still applies.
  assert.equal(specializationOf({ bucketKey: 'data-analyst::3-5', specialization: { slug: 'healthcare' } }), null);
  assert.equal(specializationOf({ bucketKey: 'data-analyst::3-5', specialization: 123 }), null);
  assert.equal(
    specializationOf({ bucketKey: 'data-analyst::healthcare::3-5', specialization: {} }).label,
    'Healthcare'
  );
  // Unknown specialization slug is title-cased, not dropped.
  assert.equal(specializationOf({ bucketKey: 'data-analyst::logistics::3-5' }).label, 'Logistics');
});

test('missing/invalid counts are unknown, never fake zero', () => {
  const spec = 'data-analyst::healthcare::3-5';
  // No total and no purity at all.
  assert.equal(relevantJdCount({ bucketKey: spec }), null);
  assert.equal(gateState({ bucketKey: spec }), 'unknown');
  assert.equal(totalJdCount({ bucketKey: spec }), null);
  // '' / false / non-numeric totals are missing, not 0 (Number('') === 0 trap).
  for (const jobCount of ['', false, 'abc', null, -5, NaN]) {
    assert.equal(totalJdCount({ bucketKey: spec, jobCount }), null, `jobCount=${String(jobCount)}`);
    assert.equal(relevantJdCount({ bucketKey: spec, jobCount }), null, `jobCount=${String(jobCount)}`);
  }
  // Same for a direct relevant field; invalid direct falls back to purity.
  for (const relevantJdCountField of ['', false, -3, 'abc']) {
    assert.equal(
      relevantJdCount({ bucketKey: spec, jobCount: 35, relevantJdCount: relevantJdCountField }),
      null,
      `relevantJdCount=${String(relevantJdCountField)}`
    );
  }
  assert.equal(
    relevantJdCount({
      bucketKey: spec,
      jobCount: 35,
      relevantJdCount: '',
      purity: { evaluatedJds: 35, pureJds: 22, flaggedAcceptedJds: 5 },
    }),
    27
  );
  // Numeric strings from the API are real counts.
  assert.equal(relevantJdCount({ bucketKey: spec, relevantJdCount: '27' }), 27);
  assert.equal(totalJdCount({ bucketKey: spec, jobCount: '35' }), 35);
  assert.equal(relevantJdCount(null), null);
  assert.equal(totalJdCount(null), null);
});

test('incomplete purity is unknown, not assumed zero', () => {
  const base = { bucketKey: 'data-analyst::healthcare::3-5', jobCount: 10 };
  assert.equal(relevantJdCount({ ...base, purity: { evaluatedJds: 10 } }), null);
  assert.equal(relevantJdCount({ ...base, purity: { evaluatedJds: 10, pureJds: 5 } }), null);
  assert.equal(
    relevantJdCount({ ...base, purity: { evaluatedJds: 10, flaggedAcceptedJds: 5 } }),
    null
  );
  assert.equal(
    relevantJdCount({ ...base, purity: { evaluatedJds: 10, pureJds: -5, flaggedAcceptedJds: 0 } }),
    null
  );
  assert.equal(
    relevantJdCount({ ...base, purity: { evaluatedJds: '', pureJds: 5, flaggedAcceptedJds: 0 } }),
    null
  );
  assert.equal(gateState({ ...base, purity: { evaluatedJds: 10 } }), 'unknown');
  // Relevant can never exceed the evaluated set it was counted from.
  assert.equal(
    relevantJdCount({ ...base, purity: { evaluatedJds: 10, pureJds: 9, flaggedAcceptedJds: 5 } }),
    10
  );
});

test('empty buckets: honest zero, gate still applies to specialization', () => {
  const emptySpec = { bucketKey: 'data-analyst::healthcare::3-5', jobCount: 0 };
  assert.equal(relevantJdCount(emptySpec), 0);
  assert.equal(gateState(emptySpec), 'thin');
  assert.equal(poolViewMeta(emptySpec).kind, 'subset');
  const emptyGeneral = { bucketKey: 'data-analyst::3-5', jobCount: 0 };
  assert.equal(relevantJdCount(emptyGeneral), 0);
  assert.equal(totalJdCount(emptyGeneral), 0);
  assert.equal(gateState(emptyGeneral), null);
  assert.equal(specializationOf(emptyGeneral), null);
});

test('large counts format with grouping in the pool note', () => {
  const b = { bucketKey: 'software-engineer::fintech::6-8', poolTotal: 4500 };
  assert.equal(poolViewMeta(b).note, 'Subset of general pool · 4,500 JDs in pool');
  assert.equal(poolViewMeta(b).poolTotal, 4500);
  // generalPoolTotal alias works the same way.
  assert.equal(
    poolViewMeta({ bucketKey: 'software-engineer::fintech::6-8', generalPoolTotal: 4500 }).note,
    'Subset of general pool · 4,500 JDs in pool'
  );
});

test('subset note with/without a reported pool total', () => {
  const spec = 'data-analyst::healthcare::3-5';
  // Reported zero is honest and shown; invalid values invent nothing.
  assert.equal(poolViewMeta({ bucketKey: spec, poolTotal: 0 }).note, 'Subset of general pool · 0 JDs in pool');
  for (const poolTotal of ['', false, -1, 'abc', null, undefined]) {
    const meta = poolViewMeta({ bucketKey: spec, poolTotal });
    assert.equal(meta.note, 'Subset of general pool', `poolTotal=${String(poolTotal)}`);
    assert.equal(meta.poolTotal, null, `poolTotal=${String(poolTotal)}`);
  }
  // Explicit-specialization subset (future pool shape) gets the same note.
  assert.equal(
    poolViewMeta({ bucketKey: 'data-analyst::3-5', specialization: 'healthcare', poolTotal: 412 }).note,
    'Subset of general pool · 412 JDs in pool'
  );
  // General row keeps its own note even when a pool total is present.
  const gen = poolViewMeta({ bucketKey: 'data-analyst::3-5', jobCount: 412, poolTotal: 412 });
  assert.equal(gen.kind, 'general');
  assert.equal(gen.note, 'General pool · all JDs');
});
