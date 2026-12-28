import { isAllowedApiBaseUrl as isAllowedApiBaseUrlPure } from './apiBaseGuard'; // Round28 token sirf apne host ko

const TOKEN_KEY = 'cgps_admin_token';
const BASE_URL_KEY = 'cgps_api_base_url';

export const PRESET_BACKENDS = [
  { label: 'Localhost (:5000)', url: 'http://localhost:5000' },
  { label: 'Render Production', url: 'https://carrer-gps-asess.onrender.com' },
];

export const DEFAULT_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

export function isAllowedApiBaseUrl(url) {
  return isAllowedApiBaseUrlPure(url, DEFAULT_API_BASE_URL);
}

export function getApiBaseUrl() {
  // Same-origin proxy (27 Dec CORS permanent fix): on the production admin
  // domain, /api is rewritten by Vercel to the backend (vercel.json), so
  // there is no cross-origin request and no CORS — even while the backend
  // restarts during a deploy. Ignore any old absolute URL saved earlier.
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.crafture.me')) {
    return '';
  }
  const stored = localStorage.getItem(BASE_URL_KEY);
  // Round28: purana poisoned/evil stored URL ignore — default par wapas.
  const chosen = stored && isAllowedApiBaseUrl(stored) ? stored : DEFAULT_API_BASE_URL;
  return String(chosen || '').replace(/\/+$/, '');
}

export function setApiBaseUrl(url) {
  // Round55: array URL String() se stored ho jaata tha.
  if (typeof url !== 'string' || !url.trim()) {
    localStorage.removeItem(BASE_URL_KEY);
    return true;
  }
  const clean = url.trim().replace(/\/+$/, '');
  if (!isAllowedApiBaseUrl(clean)) return false; // Round28 evil host par token nahi
  localStorage.setItem(BASE_URL_KEY, clean);
  return true;
}

export function getAuthToken() {
  const token = localStorage.getItem(TOKEN_KEY) || '';
  if (!token) return '';
  // Validate HMAC token expiry client-side if formatted as base64url(payload).sig
  try {
    const [body] = token.split('.');
    if (body) {
      const padded = body.replace(/-/g, '+').replace(/_/g, '/');
      const json = JSON.parse(atob(padded));
      if (json?.exp && json.exp < Date.now()) {
        localStorage.removeItem(TOKEN_KEY);
        return '';
      }
    }
  } catch {
    // Non-standard token format; let backend verify
  }
  return token;
}

export function setAuthToken(token) {
  // Round55: array/object token localStorage mein String() ban jaata tha.
  if (typeof token === 'string' && token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function clearAuthToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function safeDecodeFilename(raw) {
  // Round44: filename mein akela '%' (resume-100%-final.docx) par
  // decodeURIComponent URIError phenkta tha — blob aa gaya, download
  // crash. Garbage encoding par asal naam hi fallback hai.
  // Round51: filename object/true passthrough, ['a%20b'] asal naam fake.
  if (typeof raw !== 'string' || !raw) return null;
  try { return decodeURIComponent(raw); } catch { return raw; }
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    // Round44: object/array/NaN query mein '[object Object]'/'NaN' ban ke
    // backend filter kharab karta tha — sirf asal scalar jaaye.
    if (typeof v === 'string' && v !== '') search.set(k, v);
    else if (typeof v === 'number' && Number.isFinite(v)) search.set(k, String(v));
    else if (typeof v === 'boolean') search.set(k, String(v));
  });
  const str = search.toString();
  return str ? `?${str}` : '';
}

function emitApiError(detail) {
  window.dispatchEvent(new CustomEvent('cgps:api-error', { detail }));
}

export function clearGlobalApiError() {
  window.dispatchEvent(new CustomEvent('cgps:api-clear'));
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const baseUrl = getApiBaseUrl();
  const method = (options.method || 'GET').toUpperCase();
  const fullUrl = `${baseUrl}${path}`;

  const headers = {
    ...(options.body && !(options.body instanceof FormData)
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...(token
      ? {
          Authorization: `Bearer ${token}`,
          'x-admin-token': token,
        }
      : {}),
    ...(options.headers || {}),
  };

  let res;
  try {
    res = await fetch(fullUrl, {
      ...options,
      headers,
    });
  } catch (networkErr) {
    const message = `Backend unreachable / CORS blocked on ${baseUrl} (${networkErr?.message || 'NetworkError'})`;
    const err = new Error(message);
    err.status = 0;
    err.url = fullUrl;
    err.endpoint = `${method} ${path}`;
    err.isNetworkError = true;
    emitApiError({
      status: 0,
      url: fullUrl,
      endpoint: `${method} ${path}`,
      message,
      isNetworkError: true,
    });
    throw err;
  }

  if (res.status === 401 || res.status === 403) {
    clearAuthToken();
    const message =
      res.status === 401
        ? 'Session expired or invalid admin credentials (HTTP 401).'
        : 'Admin access forbidden (HTTP 403).';
    if (window.location.pathname !== '/login') {
      window.location.href = '/login?reason=expired';
    }
    const err = new Error(message);
    err.status = res.status;
    err.url = fullUrl;
    err.endpoint = `${method} ${path}`;
    throw err;
  }

  if (options.responseType === 'blob') {
    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      const message = errText || `Download failed (HTTP ${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      err.url = fullUrl;
      err.endpoint = `${method} ${path}`;
      emitApiError({
        status: res.status,
        url: fullUrl,
        endpoint: `${method} ${path}`,
        message,
      });
      throw err;
    }
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(
      /filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i
    );
    return { blob, filename: match ? safeDecodeFilename(match[1]) : null };
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const message =
      data?.message || data?.error || `HTTP ${res.status} on ${method} ${path}`;
    const err = new Error(message);
    err.status = res.status;
    err.url = fullUrl;
    err.endpoint = `${method} ${path}`;
    err.data = data;
    emitApiError({
      status: res.status,
      url: fullUrl,
      endpoint: `${method} ${path}`,
      message,
    });
    throw err;
  }

  return data;
}

export function triggerBlobDownload(blob, fallbackName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  // Round51: download naam object/true '[object Object]'/'true' banta tha.
  a.download = typeof fallbackName === 'string' && fallbackName.trim()
    ? fallbackName : 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Round48: candidateName/version object ho to filename
// "object-object-[object Object]-resume.docx" aur URL mein
// version=%5Bobject%20Object%5D jaata tha — sirf asal string, baaki default.
export function safeResumeDownload(candidateName, version) {
  const safeVersion = typeof version === 'string' && /^[a-z][a-z0-9_-]*$/i.test(version.trim())
    ? version.trim() : 'updated';
  const safeName = (typeof candidateName === 'string' && candidateName.trim()
    ? candidateName : 'candidate')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'candidate';
  return { safeName, safeVersion, filename: `${safeName}-${safeVersion}-resume.docx` };
}

export const api = {
  // Auth
  login: (credentials) =>
    request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),

  // Health
  getHealth: () => request('/api/admin/health'),
  createPreviewLink: (id) => request(`/api/admin/leads/${encodeURIComponent(id)}/preview-link`, { method: 'POST' }),

  // Overview & Live Traffic (exact route: /api/admin/analytics/overview)
  getAnalyticsOverview: () => request('/api/admin/analytics/overview'),
  getPosthogAnalytics: () => request('/api/admin/analytics/posthog'),
  deleteGhostLead: (sessionId) =>
    request(`/api/admin/analytics/ghost-leads/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),
  exportGhostLeadsCsv: async () => {
    const { blob, filename } = await request(
      '/api/admin/analytics/ghost-leads/export.csv',
      { responseType: 'blob' }
    );
    triggerBlobDownload(blob, filename || 'ghost-leads.csv');
  },
  getAnalyticsAttribution: () => request('/api/admin/analytics/attribution'),
  getAnalyticsSkillGaps: (params) =>
    request(`/api/admin/analytics/skill-gaps${buildQuery(params)}`),
  getStats: () => request('/api/admin/stats'),

  // Telemetry
  getOpenRouterBalance: () =>
    request('/api/admin/telemetry/openrouter-balance'),
  getOpenRouterModels: () =>
    request('/api/admin/telemetry/openrouter-models'),
  getLlmCallsAndQuotas: (params) =>
    request(`/api/admin/telemetry/llm-calls-and-quotas${buildQuery(params)}`),
  getFallbacksAndErrors: (params) =>
    request(`/api/admin/telemetry/fallbacks-and-errors${buildQuery(params)}`),
  purgeCooldowns: () =>
    request('/api/admin/telemetry/purge-cooldowns', { method: 'POST' }),
  pingJev: () =>
    request('/api/admin/telemetry/ping-jev', { method: 'POST' }),

  // Settings & Teaser Mode
  getSettings: () => request('/api/admin/settings'),
  updateSettings: (payload) =>
    request('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Coupons (access codes)
  getAccessCodes: (params) => request(`/api/admin/access-codes${buildQuery(params)}`),
  bulkGenerateAccessCodes: (payload) =>
    request('/api/admin/access-codes/bulk-generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  revokeAccessCode: (id) =>
    request(`/api/admin/access-codes/${encodeURIComponent(id)}/revoke`, { method: 'POST' }),

  // System Storage & Maintenance
  getSystemStorage: () => request('/api/admin/system/storage'),
  cleanupOldSessions: () =>
    request('/api/admin/system/cleanup-sessions', { method: 'POST' }),

  // Candidates, Leads & Dual DOCX
  getLeads: (params) => request(`/api/admin/leads${buildQuery(params)}`),
  getLeadsStats: () => request('/api/admin/leads/stats'),
  exportLeadsCsv: async (params) => {
    const { blob, filename } = await request(
      `/api/admin/leads/export.csv${buildQuery(params)}`,
      { responseType: 'blob' }
    );
    triggerBlobDownload(blob, filename || 'crafture-leads.csv');
  },
  getLeadDossier: (id) => request(`/api/admin/leads/${encodeURIComponent(id)}/dossier`),
  updateLead: (id, payload) =>
    request(`/api/admin/leads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  overrideBullet: (id, payload) =>
    request(`/api/admin/leads/${encodeURIComponent(id)}/override-bullet`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  unlockLead: (id) =>
    request(`/api/admin/leads/${encodeURIComponent(id)}/unlock`, { method: 'POST' }),
  deleteLead: (id) =>
    request(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  deliverLead: (id, payload) =>
    request(`/api/admin/leads/${encodeURIComponent(id)}/deliver`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  downloadResumeDocx: async (
    userId,
    version = 'updated',
    candidateName = 'candidate'
  ) => {
    const { safeVersion, filename: fallbackName } = safeResumeDownload(candidateName, version);
    const { blob, filename } = await request(
      `/api/admin/users/${encodeURIComponent(userId)}/resume?version=${encodeURIComponent(safeVersion)}`,
      { responseType: 'blob' }
    );
    triggerBlobDownload(blob, filename || fallbackName);
  },
  getUserReport: (userId) => request(`/api/admin/users/${encodeURIComponent(userId)}/report`),

  // Market Engine & Library
  getEngineConfig: () => request('/api/admin/engine/config'),
  updateEngineConfig: (payload) =>
    request('/api/admin/engine/config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getEngineKeys: () => request('/api/admin/engine/keys'),
  addEngineKey: (payload) =>
    request('/api/admin/engine/keys', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  testEngineKey: (payload) =>
    request('/api/admin/engine/keys/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteEngineKey: (payload) =>
    request('/api/admin/engine/keys', {
      method: 'DELETE',
      body: JSON.stringify(payload),
    }),
  toggleEngineKey: (payload) =>
    request('/api/admin/engine/keys/toggle', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createEngineRole: (payload) =>
    request('/api/admin/engine/roles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  scrapeBucket: (bucketKey) =>
    request(`/api/admin/engine/scrape/${encodeURIComponent(bucketKey)}`, {
      method: 'POST',
    }),
  getMarketLibrary: (subPath = '') =>
    request(`/api/admin/market-library${subPath}`),
  createMarketBucket: (payload) =>
    request('/api/admin/market-library/create-specialized', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteMarketBucket: (bucketKey) =>
    request(`/api/admin/market-library/${encodeURIComponent(bucketKey)}`, {
      method: 'DELETE',
    }),
  getBucketSkills: (bucketKey) =>
    request(`/api/admin/market-library/${encodeURIComponent(bucketKey)}/skills`),
  upsertBucketSkill: (bucketKey, payload) =>
    request(`/api/admin/market-library/${encodeURIComponent(bucketKey)}/skills`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteBucketSkill: (bucketKey, skillName) =>
    request(
      `/api/admin/market-library/${encodeURIComponent(bucketKey)}/skills/${encodeURIComponent(skillName)}`,
      { method: 'DELETE' }
    ),
  deleteBucketJd: (bucketKey, jdId) =>
    request(
      `/api/admin/market-library/${encodeURIComponent(bucketKey)}/jds/${encodeURIComponent(jdId)}`,
      { method: 'DELETE' }
    ),

  // Self-Learning & Knowledge Base
  getLearningInsights: () => request('/api/admin/learning/insights'),
  getKnowledgeBase: (params) =>
    request(`/api/admin/knowledge-base${buildQuery(params)}`),
  createKnowledgeEntry: (payload) =>
    request('/api/admin/knowledge-base', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateKnowledgeEntry: (id, payload) =>
    request(`/api/admin/knowledge-base/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteKnowledgeEntry: (id) =>
    request(`/api/admin/knowledge-base/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
