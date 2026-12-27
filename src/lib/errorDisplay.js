/* Error-tracking display helpers (pure, defensive).
 *
 * Backend contract (25 Dec fix round mein ek shape par lock):
 *   GET  /api/admin/errors?status=all&limit=200
 *        -> { errors: [{ id, step, code, summary, count, firstSeenAt,
 *           lastSeenAt, status: 'open'|'resolved', reopenedCount,
 *           resolvedAt, affectedCandidateCount }] }
 *   GET  /api/admin/errors/:id
 *        -> { error: { ..., message, meta, lastUserId, lastReportRef,
 *           reportRefs: [...], affectedUserIds: [...] } }
 *   POST /api/admin/errors/:id/resolve
 *
 * Every helper tolerates missing / null / differently-shaped fields and
 * NEVER invents data: a missing count stays null (rendered as —), an
 * unknown step is shown as-is, and no sample errors are ever fabricated.
 */

export const ERROR_STEPS = [
  { id: 'diagnosis', label: 'Diagnosis' },
  { id: 'resume', label: 'Resume' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'prep', label: 'Prep' },
  { id: 'deliver', label: 'Deliver' },
  { id: 'coupon', label: 'Coupon' },
  { id: 'scrape', label: 'Scrape' },
  { id: 'pdf', label: 'PDF' },
  { id: 'database', label: 'Database' },
  { id: 'security', label: 'Security (Login)' },
  { id: 'llm', label: 'AI Model' },
  { id: 'other', label: 'Other' },
];

const STEP_ALIASES = {
  diagnosis: 'diagnosis',
  diagnose: 'diagnosis',
  resume: 'resume',
  linkedin: 'linkedin',
  prep: 'prep',
  preparation: 'prep',
  deliver: 'deliver',
  delivery: 'deliver',
  coupon: 'coupon',
  access_code: 'coupon',
  'access-code': 'coupon',
  accesscode: 'coupon',
  scrape: 'scrape',
  scraping: 'scrape',
  jd_scrape: 'scrape',
  jd: 'scrape',
  pdf: 'pdf',
  database: 'database',
  db: 'database',
  mongo: 'database',
  mongodb: 'database',
};

const STEP_LABELS = Object.fromEntries(ERROR_STEPS.map((s) => [s.id, s.label]));

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function toCount(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

function toText(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return '';
}

function toTimeMs(v) {
  if (!v) return null;
  const ms = new Date(v).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/* Canonical step id; unknown steps keep their own (lowercased) id so the
 * filter still works, they are just not in the known-step list. */
export function normalizeStep(rawStep) {
  const raw = toText(rawStep).toLowerCase();
  if (!raw) return 'other';
  return STEP_ALIASES[raw] || raw;
}

export function stepLabel(stepId) {
  if (STEP_LABELS[stepId]) return STEP_LABELS[stepId];
  if (!stepId || stepId === 'other') return 'Other';
  return stepId
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function normalizeStatus(rawStatus) {
  const raw = toText(rawStatus).toLowerCase();
  return raw === 'resolved' || raw === 'closed' || raw === 'fixed'
    ? 'resolved'
    : 'open';
}

export function statusLabel(status) {
  return status === 'resolved' ? 'Theek ho gaya' : 'Abhi chal raha hai';
}

/* One error group, normalised. `id` is null when the backend sent none —
 * detail/resolve are then disabled in the UI rather than guessed. */
export function normalizeError(raw, index = 0) {
  const r = isObj(raw) ? raw : {};
  const id = toText(r.id ?? r._id) || null;
  const step = normalizeStep(r.step ?? r.stage ?? r.phase);
  const code = toText(r.code ?? r.errorCode);
  const summary =
    toText(r.summary) ||
    toText(r.title) ||
    `${stepLabel(step)} step par error aaya`;
  const firstSeenAt = r.firstSeenAt ?? r.firstSeen ?? r.createdAt ?? null;
  const lastSeenAt = r.lastSeenAt ?? r.lastSeen ?? r.updatedAt ?? firstSeenAt;
  return {
    key: id || `${step}|${code}|${summary}|${index}`,
    id,
    step,
    stepLabel: stepLabel(step),
    code,
    summary,
    count: toCount(r.count ?? r.occurrences),
    affectedCandidates: toCount(
      r.affectedCandidates ?? r.affectedCandidateCount ?? r.affected
    ),
    firstSeenAt: toTimeMs(firstSeenAt) ? firstSeenAt : null,
    lastSeenAt: toTimeMs(lastSeenAt) ? lastSeenAt : null,
    status: normalizeStatus(r.status),
    reopenedCount: toCount(r.reopenedCount) ?? 0,
    resolvedAt: toTimeMs(r.resolvedAt) ? r.resolvedAt : null,
  };
}

/* Accepts { errors: [...] }, { data: { errors } }, { data: [...] } or a
 * bare array. Anything else -> [] (empty state, never fake rows).
 * Sorted: open first, then most recently seen. */
export function normalizeErrorList(payload) {
  const list =
    (Array.isArray(payload) && payload) ||
    (Array.isArray(payload?.errors) && payload.errors) ||
    (Array.isArray(payload?.data?.errors) && payload.data.errors) ||
    (Array.isArray(payload?.data) && payload.data) ||
    [];
  return list
    .filter((e) => isObj(e))
    .map((e, i) => normalizeError(e, i))
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
      return (toTimeMs(b.lastSeenAt) ?? 0) - (toTimeMs(a.lastSeenAt) ?? 0);
    });
}

/* Detail payload (backend asal shape): { error: { ..., message, meta,
 * lastUserId, lastReportRef, reportRefs, affectedUserIds } }.
 * reportRefs/affectedUserIds ids only — object ref id tak ghata diya
 * jata hai, private fields gir jate hain. lastReportRef reportRefs
 * mein merge hota hai taaki purana backend bhi chal jaye. */
export function normalizeErrorDetail(payload) {
  const raw =
    (isObj(payload?.error) && payload.error) ||
    (isObj(payload?.data) && payload.data) ||
    (isObj(payload) && payload) ||
    {};
  const base = normalizeError(raw);
  const refs = Array.isArray(raw.reportRefs)
    ? raw.reportRefs
    : Array.isArray(raw.reports)
      ? raw.reports
      : [];
  const reportRefs = [
    ...new Set(
      [
        ...refs.map((ref) =>
          isObj(ref) ? toText(ref.id ?? ref._id ?? ref.reportId) : toText(ref)
        ),
        toText(raw.lastReportRef),
      ].filter(Boolean)
    ),
  ];
  const affectedUserIds = [
    ...new Set(
      (Array.isArray(raw.affectedUserIds) ? raw.affectedUserIds : [])
        .map((id) => (isObj(id) ? toText(id.id ?? id._id) : toText(id)))
        .filter(Boolean)
    ),
  ];
  return {
    ...base,
    message: toText(raw.message ?? raw.errorMessage),
    metaRows: metaRows(raw.meta),
    reportRefs,
    affectedUserIds,
    lastUserId: toText(raw.lastUserId) || null,
    lastReportRef: toText(raw.lastReportRef) || null,
  };
}

/* Flatten meta into label/value rows. Primitives as-is; nested values as
 * compact JSON, truncated so the panel never becomes a log dump. */
export function metaRows(meta) {
  if (!isObj(meta)) return [];
  return Object.entries(meta)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .slice(0, 12)
    .map(([k, v]) => {
      let value;
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        value = String(v);
      } else {
        try {
          value = JSON.stringify(v);
        } catch {
          value = '';
        }
      }
      if (value.length > 160) value = `${value.slice(0, 157)}…`;
      return { label: k, value };
    })
    .filter((row) => row.value !== '');
}

const IST_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function isTodayIst(value, now = new Date()) {
  const ms = toTimeMs(value);
  if (ms === null) return false;
  return IST_DAY.format(new Date(ms)) === IST_DAY.format(now);
}

/* Summary strip numbers, all derived from the real list:
 * - todayCount: error groups last seen today (IST). Occurrence counts are
 *   cumulative in the contract, so today's occurrences cannot be derived
 *   honestly — groups are counted and labelled as such in the UI.
 * - openCount: groups still open.
 * - topStep: step with the most occurrences among open groups
 *   (falls back to all groups when nothing is open); null when no data. */
export function summarizeErrors(errors, now = new Date()) {
  const list = Array.isArray(errors) ? errors : [];
  const open = list.filter((e) => e.status === 'open');
  const pool = open.length > 0 ? open : list;
  const byStep = new Map();
  pool.forEach((e) => {
    const prev = byStep.get(e.step) || { step: e.step, label: e.stepLabel, total: 0 };
    prev.total += e.count ?? 1;
    byStep.set(e.step, prev);
  });
  const topStep =
    [...byStep.values()].sort((a, b) => b.total - a.total)[0] || null;
  return {
    total: list.length,
    todayCount: list.filter((e) => isTodayIst(e.lastSeenAt, now)).length,
    openCount: open.length,
    resolvedCount: list.length - open.length,
    topStep: list.length > 0 ? topStep : null,
  };
}

export function filterErrors(errors, { step = 'all', status = 'all' } = {}) {
  return (Array.isArray(errors) ? errors : []).filter((e) => {
    if (step !== 'all' && e.step !== step) return false;
    if (status !== 'all' && e.status !== status) return false;
    return true;
  });
}

/* Steps that actually have errors, in canonical order (unknown steps last),
 * each with its group count — for filter chips without clutter. */
export function stepsPresent(errors) {
  const counts = new Map();
  (Array.isArray(errors) ? errors : []).forEach((e) => {
    counts.set(e.step, (counts.get(e.step) || 0) + 1);
  });
  const known = ERROR_STEPS.filter((s) => counts.has(s.id)).map((s) => ({
    ...s,
    count: counts.get(s.id),
  }));
  const unknown = [...counts.keys()]
    .filter((id) => !STEP_LABELS[id])
    .map((id) => ({ id, label: stepLabel(id), count: counts.get(id) }));
  return [...known, ...unknown];
}
