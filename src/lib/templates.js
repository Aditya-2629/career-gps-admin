const TEMPLATES_KEY = 'cgps_message_templates';

export const DEFAULT_TEMPLATES = {
  unlocked_delivery: {
    key: 'unlocked_delivery',
    label: 'Unlocked Report & Resume Delivery',
    channel: 'WhatsApp',
    subject: 'Your Full Career GPS Report & Tailored ATS Resume Are Ready',
    body: 'Hi {{name}}, your Crafture Career GPS Full Assessment Report and ATS-Optimized Resume (.docx) for {{role}} (Score: {{score}}/100) are now unlocked!\n\nView your full report: {{reportUrl}}\n\nLet us know if you would like to schedule a 1:1 strategy walkthrough.',
  },
  ghost_nudge: {
    key: 'ghost_nudge',
    label: 'Ghost Lead Nudge',
    channel: 'WhatsApp',
    subject: 'Complete your Crafture Career GPS Assessment',
    body: 'Hi {{name}}, noticed you started your Crafture Career GPS assessment for {{role}}! Finish your last step to get your personalized ATS score and resume audit: {{reportUrl}}',
  },
  call_reminder: {
    key: 'call_reminder',
    label: 'Strategy Call Reminder',
    channel: 'Email',
    subject: 'Reminder: Your 1:1 Crafture Career GPS Strategy Call',
    body: 'Hi {{name}}, quick reminder about your Crafture Career GPS strategy session for {{role}} (Current Score: {{score}}/100). We will walk through your report live: {{reportUrl}}',
  },
  post_call_followup: {
    key: 'post_call_followup',
    label: 'Post-Call Follow-Up',
    channel: 'Email',
    subject: 'Next Steps & Unlocked Career GPS Action Plan',
    body: 'Hi {{name}}, great speaking with you today about your {{role}} transition! Here is your unlocked Career GPS report ({{score}}/100) & action plan: {{reportUrl}}',
  },
};

export function normalizeTemplates(raw) {
  const result = {};
  const addEntry = (keyHint, val) => {
    if (!val || typeof val !== 'object') return;
    // Round50: key ['custom_x'] array String() se asal key ban jaata tha.
    const k = (typeof val.key === 'string' && val.key ? val.key
      : typeof keyHint === 'string' ? keyHint : '').trim();
    // Ignore numeric array indices like "0", "1", "2", "3"
    // Round40: __proto__/constructor key aur non-string field
    // ([object Object] candidate message mein) band.
    if (!k || /^\d+$/.test(k) || !/^[a-zA-Z0-9_-]+$/.test(k)) return;
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
    const str = (v) => (typeof v === 'string' ? v : '');
    result[k] = {
      key: k,
      label: str(val.label).trim() || k,
      channel: val.channel === 'Email' ? 'Email' : 'WhatsApp',
      subject: str(val.subject),
      body: str(val.body),
    };
  };

  if (Array.isArray(raw)) {
    raw.forEach((item, idx) => addEntry(item?.key || `custom_${idx}`, item));
  } else if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([k, v]) => addEntry(k, v));
  }

  return Object.keys(result).length > 0
    ? result
    : { ...DEFAULT_TEMPLATES };
}

export function loadMessageTemplates() {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Round40: saved set authoritative hai — pehle delete kiya
      // default template har reload par wapas aa jaata tha.
      const saved = normalizeTemplates(parsed);
      if (Object.keys(saved).length > 0) return saved;
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_TEMPLATES };
}

export function saveMessageTemplates(templates) {
  try {
    const clean = normalizeTemplates(templates);
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
}

export function interpolateTemplate(templateBody, varsInput = {}) {
  const vars = varsInput && typeof varsInput === 'object' && !Array.isArray(varsInput) ? varsInput : {}; // Round50 null vars crash
  // Round40: replacement-string $&/$' naam/URL ko mangal karta tha
  // ("A$&B" -> "A{{name}}B"), score true/''/150 fake number banta
  // tha, aur {{phone}} jaisa unknown placeholder candidate ko
  // literal jaata tha. Function replacer + score band + strip.
  const str = (v, fallback) => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
  const scoreNum = typeof vars.score === 'number' && Number.isFinite(vars.score)
    && vars.score >= 0 && vars.score <= 100 ? String(Math.round(vars.score)) : '—';
  // Round46: sequential replace mein naam ke andar "{{score}}" bhi
  // badal jaata tha ("A {{score}} B" -> "A 85 B" candidate message).
  // Single-pass: inserted value dobara scan nahi hoti.
  const values = {
    name: str(vars.name, 'there'),
    role: str(vars.role, 'your target role'),
    score: scoreNum,
    reporturl: str(vars.reportUrl, ''),
  };
  // Round50: body object/true/array candidate message mein [object Object]/true.
  return (typeof templateBody === 'string' ? templateBody : '')
    .replace(/\{\{\s*(name|role|score|reportUrl)\s*\}\}|\{\{[^}]*\}\}/gi,
      (_m, key) => (key ? values[key.toLowerCase()] : ''))
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
