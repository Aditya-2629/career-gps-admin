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
    const k = String(val.key || keyHint || '').trim();
    // Ignore numeric array indices like "0", "1", "2", "3"
    if (!k || /^\d+$/.test(k)) return;
    result[k] = {
      key: k,
      label: val.label || k,
      channel: val.channel || 'WhatsApp',
      subject: val.subject || '',
      body: val.body || '',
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
      return normalizeTemplates({ ...DEFAULT_TEMPLATES, ...normalizeTemplates(parsed) });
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

export function interpolateTemplate(templateBody, vars = {}) {
  return String(templateBody || '')
    .replace(/\{\{\s*name\s*\}\}/gi, vars.name || 'there')
    .replace(/\{\{\s*role\s*\}\}/gi, vars.role || 'your target role')
    .replace(/\{\{\s*score\s*\}\}/gi, vars.score != null ? String(vars.score) : '—')
    .replace(/\{\{\s*reportUrl\s*\}\}/gi, vars.reportUrl || '');
}
