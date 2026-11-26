const TEMPLATES_KEY = 'cgps_message_templates';

export const DEFAULT_TEMPLATES = {
  unlocked_delivery: {
    label: 'Unlocked Report & Resume Delivery',
    body: 'Hi {{name}}, your Crafture Career GPS Full Assessment Report and ATS-Optimized Resume (.docx) for {{role}} (Score: {{score}}/100) are now unlocked!\n\nView your full report: {{reportUrl}}\n\nLet us know if you would like to schedule a 1:1 strategy walkthrough.',
  },
  ghost_nudge: {
    label: 'Ghost Lead Nudge',
    body: 'Hi {{name}}, noticed you started your Crafture Career GPS assessment for {{role}}! Finish your last step to get your personalized ATS score and resume audit: {{reportUrl}}',
  },
  call_reminder: {
    label: 'Strategy Call Reminder',
    body: 'Hi {{name}}, quick reminder about your Crafture Career GPS strategy session for {{role}} (Current Score: {{score}}/100). We will walk through your report live: {{reportUrl}}',
  },
  post_call_followup: {
    label: 'Post-Call Follow-Up',
    body: 'Hi {{name}}, great speaking with you today about your {{role}} transition! Here is your unlocked Career GPS report ({{score}}/100) & action plan: {{reportUrl}}',
  },
};

export function loadMessageTemplates() {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_TEMPLATES, ...parsed };
    }
  } catch {
    // ignore
  }
  return DEFAULT_TEMPLATES;
}

export function saveMessageTemplates(templates) {
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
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
