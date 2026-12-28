// Bucket specialization + relevant-JD derivation for the admin Market Engine.
//
// Data source: GET /api/admin/market-library already returns, per bucket,
//   purity: { evaluatedJds, pureJds, flaggedAcceptedJds, ambiguousJds,
//             mismatchJds, purityPct, ... }
// computed server-side by computeBucketPurity() (ingest-gate scoring of the
// serving JDs). "Relevant JDs" = gate-accepted serving JDs
// (pureJds + flaggedAcceptedJds). Nothing is invented here: when the API
// gives no evaluated JDs for a non-empty bucket, the count is null and the
// UI shows an honest unknown state instead of a fake number.
//
// Specialization comes from an explicit API field when present
// (specialization / domainSlug / domain — the future general-pool shape),
// otherwise from the bucket key: role::specialization::band.
// role::band keys are general buckets and get NO specialization tag.

// Domain-percentage gate: a specialization needs at least this many
// relevant JDs before domain percentages may be shown to candidates.
export const RELEVANT_JD_GATE = 25;

const SPECIALIZATION_LABELS = {
  healthcare: 'Healthcare',
  'supply-chain': 'Supply Chain',
  fintech: 'FinTech',
  'ai-genai': 'AI / GenAI',
  'e-commerce': 'E-commerce',
  'real-estate': 'Real Estate',
  'aerospace-defense': 'Aerospace & Defense',
};

function titleCaseSlug(slug) {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * A count the API actually reported: a finite, non-negative number
 * (numeric strings accepted), floored to a whole JD (conservative for the 25+ gate: 24.9 stays thin). Anything else —
 * missing, '', false, NaN, negative — is null (unknown), never a fake 0.
 * Note Number('') and Number(false) are both 0, so they must be
 * rejected before conversion.
 */
function validCount(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.floor(value);
  }
  // Round53: '0x10'/'1e3' Number() se 16/1000 fake JD count.
  if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim())) {
    const n = Number(value.trim());
    if (Number.isFinite(n) && n >= 0) return Math.floor(n);
  }
  return null;
}

function normalizeSlug(value) {
  if (typeof value !== 'string') return '';
  const slug = value.trim().toLowerCase().replace(/[\s_]+/g, '-');
  return /^[a-z0-9][a-z0-9-]*$/.test(slug) ? slug : '';
}

export function bucketKeyOf(bucket) {
  // Round49: object/array/true key passthrough — React key/identity
  // "[object Object]" banta tha. Sirf asal string key hai.
  for (const v of [bucket?.bucketKey, bucket?.key, bucket?._id]) {
    if (typeof v === 'string' && v) return v;
  }
  return '';
}

/**
 * Returns { slug, label } for a specialization bucket/subset, or null for
 * a general bucket (never a fake tag).
 */
export function specializationOf(bucket) {
  if (!bucket) return null;
  // Explicit field wins, but only a real slug string counts — an object
  // or number from a future API shape must never become a fake tag
  // (e.g. "[object Object]"); fall back to the bucket key instead.
  let slug =
    normalizeSlug(bucket.specialization) ||
    normalizeSlug(bucket.domainSlug) ||
    normalizeSlug(bucket.domain);
  if (!slug) {
    const parts = String(bucketKeyOf(bucket)).split('::').filter(Boolean);
    // role::specialization::band — middle part is the specialization.
    // A 2-part key (role::band, e.g. analytics-healthcare::6-8) is a
    // general bucket: no tag, even if the role name mentions a domain.
    if (parts.length >= 3) slug = normalizeSlug(parts[1]);
  }
  if (!slug || slug === 'general') return null;
  // Round53: slug 'constructor' inherited function label deta tha.
  const label = Object.prototype.hasOwnProperty.call(SPECIALIZATION_LABELS, slug)
    ? SPECIALIZATION_LABELS[slug] : titleCaseSlug(slug);
  return { slug, label };
}

export function totalJdCount(bucket) {
  if (!bucket) return null;
  for (const value of [bucket.jobCount, bucket.jdCount, bucket.totalJds]) {
    const n = validCount(value);
    if (n !== null) return n;
  }
  return null;
}

/**
 * Relevant (gate-accepted) JD count, or null when the API does not tell us.
 * An empty bucket honestly reports 0; a non-empty bucket with no purity
 * evaluation reports null (unknown), never 0.
 */
export function relevantJdCount(bucket) {
  if (!bucket) return null;
  const direct = validCount(bucket.relevantJdCount ?? bucket.relevantCount);
  if (direct !== null) {
    // Round53: relevant > total par gate 'ready' fake tha.
    const total = totalJdCount(bucket);
    return total !== null ? Math.min(direct, total) : direct;
  }
  const purity = bucket.purity;
  const evaluated = validCount(purity?.evaluatedJds);
  if (purity && evaluated !== null && evaluated > 0) {
    const pure = validCount(purity.pureJds);
    const flagged = validCount(purity.flaggedAcceptedJds);
    // Both gate fields must be reported; a missing field is unknown,
    // not an assumed 0.
    if (pure !== null && flagged !== null) return Math.min(pure + flagged, evaluated);
  }
  if (totalJdCount(bucket) === 0) return 0;
  return null;
}

/**
 * Gate health for a specialization subset:
 *   'ready'   >= RELEVANT_JD_GATE relevant JDs (domain % may be shown)
 *   'thin'    known count below the gate (no domain %)
 *   'unknown' count not available from the API
 *   null      general bucket — the domain gate does not apply
 */
/**
 * Pool-view relationship (23 Dec 2026): specialization rows are
 * shadow/filtered subsets of the ONE general role pool, connected
 * to it — shown separately in admin UI only. General row count =
 * all JDs in the pool; specialization count = its tagged relevant
 * subset. `poolTotal` comes from the API when the pool shape is
 * live; until then the note states the relationship without
 * inventing a pool number.
 */
export function poolViewMeta(bucket) {
  const spec = specializationOf(bucket);
  const poolTotal =
    validCount(bucket?.poolTotal) ?? validCount(bucket?.generalPoolTotal);
  if (spec) {
    return {
      kind: 'subset',
      poolTotal,
      note: poolTotal !== null
        ? `Subset of general pool · ${poolTotal.toLocaleString('en-IN')} JDs in pool`
        : 'Subset of general pool',
    };
  }
  return { kind: 'general', poolTotal, note: 'General pool · all JDs' };
}

export function gateState(bucket) {
  if (!specializationOf(bucket)) return null;
  const relevant = relevantJdCount(bucket);
  if (relevant === null) return 'unknown';
  return relevant >= RELEVANT_JD_GATE ? 'ready' : 'thin';
}
