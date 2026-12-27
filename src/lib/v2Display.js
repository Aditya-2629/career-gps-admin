/* V2 dossier display helpers (pure, defensive).
 *
 * The V2 backend contract is being built in parallel, so every helper here
 * tolerates missing / null / differently-shaped fields and NEVER invents a
 * number: an unassessed score stays "Not assessed", a missing count stays
 * null (rendered as —), and a LinkedIn score of null is reported as
 * "could not access / not assessed" rather than a fabricated value.
 */

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function toFiniteNumber(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'object') {
    if (Array.isArray(v)) return null;
    for (const k of ['value','score','pct','percent','percentage','points','count','total','marketMatchPct','matchPercent','atsMatchPct']) {
      const n = toFiniteNumber(v[k]);
      if (n !== null) return n;
    }
    return null;
  }
  const n = Number(String(v).replace(/%$/, '').trim());
  return Number.isFinite(n) ? n : null;
}

export function displayNumber(v) { return toFiniteNumber(v); }

export function humanizeKey(key) {
  return String(key || '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/* First non-empty text from a string, or from known text fields of an object. */
export function textOf(val, fields = []) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return val.map((v) => textOf(v, fields)).filter(Boolean).join('\n');
  }
  if (isObj(val)) {
    const keys = [
      ...fields,
      'name',
      'shortName',
      'label',
      'title',
      'headline',
      'phase',
      'bottleneckPhase',
      'bottleneck',
      'stage',
      'text',
      'message',
      'summary',
      'description',
      'detail',
      'value',
    ];
    for (const k of keys) {
      const t = textOf(val[k], fields);
      if (t) return t;
    }
  }
  return '';
}

/* Any backend shape -> safe React child text. Objects like
 * {id,shortName,name,stage,source} or {phase:{...}} must NEVER reach JSX
 * as a child (React error #31 blank/crash). */
export function displayText(val, fields = []) {
  return textOf(val, fields);
}

export function bottleneckText(...sources) {
  for (const src of sources) {
    if (src === null || src === undefined || src === '') continue;
    const t = textOf(src, ['name','shortName','label','title','phase','bottleneckPhase','bottleneck','primaryBottleneck','headline','stage']);
    if (t) return t;
  }
  return '';
}

/* Clamp a 0-100 score/pct (chief-critic fix 28 Dec: atsMatchPct(150)
 * rendered "150%", atsMatchPct(-5) "-5%", LinkedIn "150/100").
 * Ratio shapes are handled by normalizePct below, not here. */
export function clampScore100(v) {
  const n = toFiniteNumber(v);
  if (n === null) return null;
  return Math.min(100, Math.max(0, n));
}
/* Pct value -> 0-100 integer. A value strictly between 0 and 1 is a
 * ratio (0.72 -> 72), never 1%. Exactly 1 stays 1 in a pct-shaped
 * field; a rate-shaped field (matchRate) passes ratioField=true so
 * 1 -> 100 there. Out-of-range clamps to 0-100. */
function normalizePct(n, ratioField = false) {
  if (n === null) return null;
  const pct = (n > 0 && n < 1) || (ratioField && n === 1) ? n * 100 : n;
  return Math.round(Math.min(100, Math.max(0, pct)));
}

/* ATS / keyword match % from any shape: number, "72%", {value:72},
 * keyword_alignment object, or computed proven/(proven+missing).
 * Null stays null -> UI shows honest "Not recorded", never invented. */
export function atsMatchPct(...sources) {
  for (const src of sources) {
    if (src === null || src === undefined || src === '') continue;
    const direct = toFiniteNumber(src);
    if (direct !== null) return normalizePct(direct);
    if (isObj(src)) {
      const ka = isObj(src.keyword_alignment) ? src.keyword_alignment
        : isObj(src.keywordAlignment) ? src.keywordAlignment : src;
      const pctField = ka.marketMatchPct ?? ka.matchPercent ?? ka.atsMatchPct ?? ka.coveragePct ?? ka.pct ?? null;
      const pct = toFiniteNumber(pctField);
      if (pct !== null) return normalizePct(pct);
      const rate = toFiniteNumber(ka.matchRate ?? null);
      if (rate !== null) return normalizePct(rate, true);
      const proven = skillNames(ka.matchedInExperience || ka.provenInExperience || ka.proven || ka.matchedKeywords || ka.matchedSkills || ka.matched);
      const missing = skillNames(ka.missingFromResume || ka.missingKeywords || ka.missingHardSkills || ka.missing);
      if (proven.length + missing.length > 0) return Math.round((proven.length / (proven.length + missing.length)) * 100);
    }
  }
  return null;
}

/* ---------------- Ship gate ---------------- */

export function shipGateReasonText(reason) {
  if (typeof reason === 'string') return reason.trim();
  if (isObj(reason)) {
    const main = textOf(reason, ['reason', 'message', 'detail', 'description']);
    const code = typeof reason.code === 'string' ? reason.code.trim() : '';
    if (main && code && !main.includes(code)) return `${main} (${code})`;
    return main || code;
  }
  return '';
}

/* Accepts a shipGate object, a v2 object, or a candidate/lead row. */
export function normalizeShipGate(source) {
  let gate = null;
  if (isObj(source)) {
    if (isObj(source.shipGate)) gate = source.shipGate;
    else if (isObj(source.v2?.shipGate)) gate = source.v2.shipGate;
    else if ('blocked' in source || 'reasons' in source) gate = source;
  }
  if (gate) {
    const reasons = (Array.isArray(gate.reasons) ? gate.reasons : [])
      .map(shipGateReasonText)
      .filter(Boolean);
    return { present: true, blocked: gate.blocked === true, reasons };
  }
  /* List rows may carry only the boolean flag, without reasons. */
  if (isObj(source) && typeof source.shipGateBlocked === 'boolean') {
    return { present: true, blocked: source.shipGateBlocked, reasons: [] };
  }
  if (isObj(source?.v2) && typeof source.v2.shipGateBlocked === 'boolean') {
    return { present: true, blocked: source.v2.shipGateBlocked, reasons: [] };
  }
  return { present: false, blocked: false, reasons: [] };
}

/* Ship gate carried by a failed deliver call (HTTP 409 body), if any. */
export function shipGateFromError(err) {
  const body = err?.data || err?.response?.data || null;
  const gate = body?.shipGate || body?.data?.shipGate || err?.shipGate || null;
  if (isObj(gate)) return normalizeShipGate(gate);
  if (err?.status === 409 && body) {
    return {
      present: true,
      blocked: true,
      reasons: [textOf(body, ['message', 'error'])].filter(Boolean),
    };
  }
  return { present: false, blocked: false, reasons: [] };
}

/* ---------------- List / kanban badges ---------------- */

const PREP_STATUS_LABELS = {
  pending_admin_send: 'Prep pending send',
  pending: 'Prep pending',
  blocked: 'Prep blocked',
  not_generated: 'Prep not generated',
  generated: 'Prep ready',
  ready: 'Prep ready',
  sent: 'Prep sent',
  delivered: 'Prep sent',
};

export function prepStatusLabel(status) {
  if (!status || typeof status !== 'string') return '';
  return PREP_STATUS_LABELS[status] || `Prep: ${humanizeKey(status)}`;
}

/* Badges for a CRM list/kanban row — only where the data is actually present. */
export function listRowV2Badges(row) {
  if (!isObj(row)) return [];
  const badges = [];
  const gate = normalizeShipGate(row);
  if (gate.present && gate.blocked) {
    badges.push({
      key: 'ship-gate',
      label: 'Needs review — delivery allowed',
      tone: 'amber',
      title: gate.reasons.length
        ? gate.reasons.join('\n')
        : 'Needs review — delivery allowed. Open the dossier for the quality-flag reasons.',
    });
  }
  const needsReview =
    row.needsAdminReview === true || row.v2?.needsAdminReview === true;
  if (needsReview) {
    badges.push({
      key: 'needs-review',
      label: 'Needs review',
      tone: 'amber',
      title: 'V2 pipeline flagged this candidate for admin review.',
    });
  }
  const prepStatus =
    (typeof row.prepStatus === 'string' && row.prepStatus) ||
    (typeof row.v2?.prep?.status === 'string' && row.v2.prep.status) ||
    '';
  if (prepStatus === 'pending_admin_send' || prepStatus === 'pending') {
    badges.push({
      key: 'prep-pending',
      label: prepStatusLabel(prepStatus),
      tone: 'sky',
      title: 'Prep doc is ready for the admin to send after booking.',
    });
  } else if (prepStatus === 'blocked') {
    badges.push({
      key: 'prep-blocked',
      label: prepStatusLabel(prepStatus),
      tone: 'rose',
      title: 'Prep doc generation is blocked — open the dossier for detail.',
    });
  }
  return badges;
}

/* ---------------- Score breakdown (honest) ---------------- */

/* Rows: { label, score|null, max|null, assessed, display }.
 * A null / missing / "not_assessed" score is NEVER rendered as 0. */
export function scoreBreakdownRows(breakdown) {
  const entries = [];
  if (Array.isArray(breakdown)) {
    breakdown.forEach((item, i) => {
      if (isObj(item)) {
        entries.push([
          textOf(item, ['label','name','key','phase','shortName','title']) || `Area ${i + 1}`,
          item,
        ]);
      } else if (item !== null && item !== undefined) {
        entries.push([`Area ${i + 1}`, item]);
      }
    });
  } else if (isObj(breakdown)) {
    Object.entries(breakdown).forEach(([key, value]) => {
      entries.push([humanizeKey(key), value]);
    });
  }

  return entries.map(([label, value]) => {
    let score = null;
    let max = null;
    let note = '';
    if (isObj(value)) {
      const rawScore = value.score ?? value.value ?? value.points ?? null;
      const notAssessed =
        rawScore === null ||
        rawScore === undefined ||
        value.assessed === false ||
        value.status === 'not_assessed' ||
        rawScore === 'not_assessed';
      score = notAssessed ? null : toFiniteNumber(rawScore);
      max = toFiniteNumber(value.max ?? value.maxScore ?? value.outOf ?? null);
      note = textOf(value.note || value.reason || value.detail || '');
    } else {
      score =
        value === 'not_assessed' ? null : toFiniteNumber(value);
    }
    const assessed = score !== null;
    return {
      label: textOf(label) || 'Area',
      score,
      max,
      assessed,
      note,
      display: assessed
        ? max !== null
          ? `${score}/${max}`
          : String(score)
        : 'Not assessed',
    };
  });
}

/* ---------------- Keyword alignment ---------------- */

function skillNames(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) =>
      typeof item === 'string'
        ? item.trim()
        : textOf(item, ['skill', 'keyword', 'name', 'label'])
    )
    .filter(Boolean);
}

export function keywordAlignmentDisplay(alignment) {
  const a = isObj(alignment) ? alignment : {};
  const proven = skillNames(a.matchedInExperience || a.provenInExperience || a.proven || a.matchedKeywords || a.matchedSkills || a.matched);
  const missing = skillNames(a.missingFromResume || a.missingKeywords || a.missingHardSkills || a.missing);
  return {
    present: isObj(alignment),
    proven,
    skillsOnly: skillNames(a.skillsOnlyUnverified || a.skillsOnly),
    missing,
    skillsWallCount: toFiniteNumber(a.skillsWallCount),
    marketMatchPct: atsMatchPct(a),
  };
}

/* ---------------- LinkedIn (ONE score, never invented) ---------------- */

export function linkedinDisplay(linkedin) {
  const li = isObj(linkedin) ? linkedin : {};
  const rawScore = clampScore100(li.score ?? null);
  const score = rawScore === null ? null : Math.round(rawScore);
  const dataAvailable =
    typeof li.dataAvailable === 'boolean' ? li.dataAvailable : null;
  const headline = textOf(li.recommendedHeadline || '');
  const headlineHasOpenToWork =
    typeof li.headlineHasOpenToWork === 'boolean'
      ? li.headlineHasOpenToWork
      : headline
        ? /open\s+to\s+work/i.test(headline)
        : null;
  return {
    present: isObj(linkedin),
    score,
    assessed: score !== null,
    dataAvailable,
    scoreDisplay:
      score !== null ? `${score}/100` : 'Could not access / not assessed',
    truthIssues: truthIssueRows(li.truthIssues),
    recommendedHeadline: headline,
    headlineHasOpenToWork,
  };
}

export function truthIssueRows(issues) {
  if (!Array.isArray(issues)) return [];
  return issues
    .map((issue) => {
      if (typeof issue === 'string') {
        return { title: issue.trim(), detail: '', evidence: '', fix: '' };
      }
      if (!isObj(issue)) return null;
      const title =
        textOf(issue, ['issue', 'title', 'field', 'claim', 'type']) ||
        'Truth issue';
      const detail = textOf(issue.detail || issue.description || issue.message || '');
      const evidence = textOf(
        issue.evidence || issue.proof || issue.source || ''
      );
      const fix = textOf(issue.fix || issue.recommendation || issue.action || '');
      return {
        title,
        detail: detail && detail !== title ? detail : '',
        evidence,
        fix,
      };
    })
    .filter((row) => row && row.title);
}

/* ---------------- Prep ---------------- */

function countOf(value) {
  const n = toFiniteNumber(value);
  if (n !== null) return n;
  if (Array.isArray(value)) return value.length;
  if (isObj(value)) {
    const inner = toFiniteNumber(value.count ?? value.total ?? null);
    if (inner !== null) return inner;
    if (Array.isArray(value.items)) return value.items.length;
  }
  return null;
}

function designItemLabels(value, limit = 6) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) =>
      typeof item === 'string'
        ? item.trim()
        : textOf(item, ['metric', 'claim', 'label', 'name', 'title', 'text'])
    )
    .filter(Boolean)
    .slice(0, limit);
}

export function prepDisplay(prep) {
  const p = isObj(prep) ? prep : {};
  const design = isObj(p.prepDesign) ? p.prepDesign : null;
  return {
    present: isObj(prep),
    status: typeof p.status === 'string' ? p.status : '',
    statusLabel: prepStatusLabel(p.status) || 'Not returned',
    suggestedMetricCount: toFiniteNumber(p.suggestedMetricCount),
    prepCardCount: toFiniteNumber(p.prepCardCount),
    designMetricsCount: design ? countOf(design.metrics) : null,
    designClaimsCount: design ? countOf(design.claims) : null,
    designMetricLabels: design ? designItemLabels(design.metrics) : [],
    designClaimLabels: design ? designItemLabels(design.claims) : [],
    hasDesign: Boolean(design),
    candidateDownloadAllowed:
      typeof p.candidateDownloadAllowed === 'boolean'
        ? p.candidateDownloadAllowed
        : null,
  };
}

/* "Design vs fallback" label for prep-doc buttons — only when the API
 * actually labels the source; otherwise null (show no label, guess nothing). */
export function prepDocSourceLabel(...sources) {
  for (const source of sources) {
    if (!isObj(source)) continue;
    const prep = isObj(source.prep) ? source.prep : source;
    const raw = String(
      prep.source || prep.prepSource || prep.generatedFrom || prep.kind || ''
    ).toLowerCase();
    if (raw.includes('fallback')) return 'Fallback prep doc';
    if (raw.includes('design')) return 'Prep design (V2)';
    if (prep.isFallback === true || prep.fallback === true) {
      return 'Fallback prep doc';
    }
    if (isObj(prep.prepDesign)) return 'Prep design (V2)';
  }
  return null;
}

/* ---------------- Diagnosis / triage / comments / actions ---------------- */

export function diagnosisDisplay(diagnosis) {
  if (typeof diagnosis === 'string') {
    return { present: Boolean(diagnosis.trim()), bottleneck: diagnosis.trim(), summary: '' };
  }
  if (!isObj(diagnosis)) return { present: false, bottleneck: '', summary: '' };
  const bottleneck = bottleneckText(
    diagnosis.bottleneck,
    diagnosis.primaryBottleneck,
    diagnosis.bottleneckPhase,
    diagnosis.mainBottleneck,
    diagnosis.phase,
    diagnosis
  );
  const summary = textOf(
    diagnosis.summary || diagnosis.diagnosis || diagnosis.detail || ''
  );
  return {
    present: Boolean(bottleneck || summary),
    bottleneck,
    summary: summary && summary !== bottleneck ? summary : '',
  };
}

export function triageDisplay(adminTriage) {
  if (typeof adminTriage === 'string') {
    return { present: Boolean(adminTriage.trim()), label: adminTriage.trim(), detail: '' };
  }
  if (!isObj(adminTriage)) return { present: false, label: '', detail: '' };
  const label = textOf(
    adminTriage.level || adminTriage.priority || adminTriage.status || adminTriage.action || ''
  );
  const detail = textOf(
    adminTriage.reason || adminTriage.detail || adminTriage.summary || adminTriage.note || ''
  );
  return {
    present: Boolean(label || detail),
    label: label ? humanizeKey(label) : '',
    detail,
  };
}

export function priorityActionRows(actions, max = 3) {
  if (!Array.isArray(actions)) return [];
  return actions
    .map((action) => {
      if (typeof action === 'string') {
        return { title: action.trim(), detail: '' };
      }
      if (!isObj(action)) return null;
      const title = textOf(action, ['action', 'title', 'label', 'name']);
      const detail = textOf(
        action.detail || action.description || action.why || action.reason || ''
      );
      return title ? { title, detail: detail !== title ? detail : '' } : null;
    })
    .filter(Boolean)
    .slice(0, max);
}

export function commentText(val) {
  return textOf(val, ['comment', 'response', 'text', 'message', 'reply']);
}

export function countDisplay(n) {
  const v = toFiniteNumber(n);
  return v === null ? '—' : String(v);
}

/* ---------------- Attempts & report timestamps (IST) ----------------
 * Backend contract: attempts[] = { attemptedAt, reportGeneratedAt, status }
 * ISO timestamps. Always shown in Asia/Kolkata, e.g. "25 Dec 2026, 3:42 PM IST".
 * When attempts are absent, createdAt/updatedAt are used and LABELLED as
 * fallback — never presented as an attempt time. */

const IST_PARTS = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

export function formatIstTimestamp(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = Object.fromEntries(
    IST_PARTS.formatToParts(date).map((p) => [p.type, p.value])
  );
  const dayPeriod = String(parts.dayPeriod || '').toUpperCase();
  return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute} ${dayPeriod} IST`;
}

function attemptTimeMs(attempt) {
  const raw = attempt?.attemptedAt || attempt?.reportGeneratedAt || null;
  const ms = raw ? new Date(raw).getTime() : NaN;
  return Number.isFinite(ms) ? ms : null;
}

/* Chronological rows for the dossier attempts table. */
export function attemptRows(attempts) {
  if (!Array.isArray(attempts)) return [];
  return attempts
    .filter((a) => a && typeof a === 'object')
    .map((a) => ({
      attemptedAt: formatIstTimestamp(a.attemptedAt),
      reportGeneratedAt: formatIstTimestamp(a.reportGeneratedAt),
      status: a.status ? humanizeKey(textOf(a.status)) : '',
      sortMs: attemptTimeMs(a),
    }))
    .sort((x, y) => (x.sortMs ?? Infinity) - (y.sortMs ?? Infinity))
    .map((row, i) => ({ n: i + 1, ...row }));
}

/* Latest attempt for list/kanban/header. Falls back to createdAt/updatedAt
 * with an explicit fallback label when attempts[] is absent. */
export function latestAttemptDisplay(source) {
  if (!isObj(source)) return null;
  const attempts = Array.isArray(source.attempts)
    ? source.attempts.filter((a) => a && typeof a === 'object')
    : [];
  if (attempts.length > 0) {
    const latest = [...attempts].sort(
      (x, y) => (attemptTimeMs(y) ?? -Infinity) - (attemptTimeMs(x) ?? -Infinity)
    )[0];
    return {
      isFallback: false,
      count: attempts.length,
      attemptedAt: formatIstTimestamp(latest.attemptedAt),
      reportGeneratedAt: formatIstTimestamp(latest.reportGeneratedAt),
      status: latest.status ? humanizeKey(textOf(latest.status)) : '',
    };
  }
  const created = formatIstTimestamp(source.createdAt);
  const updated = formatIstTimestamp(source.updatedAt);
  if (!created && !updated) return null;
  return {
    isFallback: true,
    count: 0,
    attemptedAt: created,
    reportGeneratedAt: updated && updated !== created ? updated : '',
    status: '',
  };
}
