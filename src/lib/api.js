const TOKEN_KEY = 'cgps_admin_token';
const BASE_URL_KEY = 'cgps_api_base_url';

export const PRESET_BACKENDS = [
  { label: 'Localhost (:5000)', url: 'http://localhost:5000' },
  { label: 'Production (careergps.api.crafture.me)', url: 'https://careergps.api.crafture.me' },
];

const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1');

const envApiUrl =
  import.meta.env.VITE_API_BASE_URL &&
  !import.meta.env.VITE_API_BASE_URL.includes('onrender.com')
    ? import.meta.env.VITE_API_BASE_URL
    : '';

export const DEFAULT_API_BASE_URL =
  envApiUrl ||
  (isLocalHost ? 'http://localhost:5000' : 'https://careergps.api.crafture.me');

export function getCandidateAppBaseUrl() {
  const envAppUrl =
    import.meta.env.VITE_CANDIDATE_APP_URL &&
    !import.meta.env.VITE_CANDIDATE_APP_URL.includes('onrender.com')
      ? import.meta.env.VITE_CANDIDATE_APP_URL
      : '';
  return (
    envAppUrl ||
    (isLocalHost ? 'http://localhost:5173' : 'https://careergps.crafture.me')
  ).replace(/\/+$/, '');
}

export function getApiBaseUrl() {
  // Same-origin proxy (27 Dec CORS permanent fix): on the production admin
  // domain, /api is rewritten by Vercel to the backend (vercel.json), so
  // there is no cross-origin request and no CORS, even while the backend
  // restarts during a deploy. Ignore any old absolute URL saved earlier.
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.crafture.me')) {
    return '';
  }
  const saved = localStorage.getItem(BASE_URL_KEY);
  if (saved && saved.includes('onrender.com')) {
    localStorage.removeItem(BASE_URL_KEY);
    return DEFAULT_API_BASE_URL.replace(/\/+$/, '');
  }
  return (saved || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
}

export function setApiBaseUrl(url) {
  if (!url) {
    localStorage.removeItem(BASE_URL_KEY);
  } else {
    localStorage.setItem(BASE_URL_KEY, url.trim().replace(/\/+$/, ''));
  }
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
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function clearAuthToken() {
  localStorage.removeItem(TOKEN_KEY);
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      search.set(k, String(v));
    }
  });
  const str = search.toString();
  return str ? `?${str}` : '';
}

function emitApiError(detail) {
  window.dispatchEvent(new CustomEvent('cgps:api-error', { detail }));
}

/* Pages that show their own plain-language error state (e.g. Errors page)
 * pass suppressGlobalError so the shell banner does not duplicate it. */
function maybeEmitApiError(options, detail) {
  if (!options?.suppressGlobalError) emitApiError(detail);
}

export function clearGlobalApiError() {
  window.dispatchEvent(new CustomEvent('cgps:api-clear'));
}

async function requestRaw(path, options = {}) {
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
    maybeEmitApiError(options, {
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
      maybeEmitApiError(options, {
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
    return { blob, filename: match ? decodeURIComponent(match[1]) : null };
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
    /* V2 ship-gate refusal (409): the delivery modal shows the reasons and
       offers an explicit override inline, so no global error banner. */
    const shipGate = data?.shipGate || data?.data?.shipGate || null;
    if (res.status === 409 && shipGate) {
      err.shipGate = shipGate;
    } else {
      maybeEmitApiError(options, {
        status: res.status,
        url: fullUrl,
        endpoint: `${method} ${path}`,
        message,
      });
    }
    throw err;
  }

  return data;
}

export function triggerBlobDownload(blob, fallbackName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* PERF (27 Dec 2026): shell + overview + CRM asked the same heavy GETs
 * at the same time (overview/balance/settings/leads), each paying a
 * ~330ms Mongo round-trip on a far-away DB. In-flight dedupe for every
 * GET + a 10s cache for the heavy read-only admin endpoints. Any
 * mutation or the manual refresh button clears the cache, so unlock /
 * stage changes never show stale data. */
const _inflightGets = new Map();
const _getCache = new Map();
const CACHEABLE_GET = [
  '/api/admin/analytics/overview',
  '/api/admin/telemetry/openrouter-balance',
  '/api/admin/settings',
  '/api/admin/leads?',
  '/api/admin/leads/stats',
  '/api/admin/stats',
];
if (typeof window !== 'undefined') {
  window.addEventListener('cgps:refresh', () => _getCache.clear());
}
async function request(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET' || options.responseType === 'blob') {
    _getCache.clear();
    return requestRaw(path, options);
  }
  const cacheable = CACHEABLE_GET.some((prefix) => path.startsWith(prefix));
  if (cacheable) {
    const hit = _getCache.get(path);
    if (hit && Date.now() - hit.at < 10000) return hit.data;
  }
  if (_inflightGets.has(path)) return _inflightGets.get(path);
  const promise = requestRaw(path, options)
    .then((data) => {
      if (cacheable) _getCache.set(path, { at: Date.now(), data });
      return data;
    })
    .finally(() => _inflightGets.delete(path));
  _inflightGets.set(path, promise);
  return promise;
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

  // Overview & Live Traffic (exact route: /api/admin/analytics/overview)
  getAnalyticsOverview: () => request('/api/admin/analytics/overview'),
  getPosthogAnalytics: () => request('/api/admin/analytics/posthog'),
  deleteGhostLead: (sessionId) =>
    request(`/api/admin/analytics/ghosts/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),
  exportGhostLeadsCsv: async () => {
    const { blob, filename } = await request(
      '/api/admin/analytics/ghosts/export.csv',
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

  // System Storage & Maintenance
  getSystemStorage: () => request('/api/admin/system/storage'),
  cleanupOldSessions: () =>
    request('/api/admin/system/cleanup-sessions', { method: 'POST' }),

  // Candidates, Leads & Dual DOCX
  getLeads: (params) => request(`/api/admin/leads${buildQuery(params)}`),
  getLeadsStats: () => request('/api/admin/leads/stats'),

  // Access Codes / Coupons
  listAccessCodes: (params) =>
    request(`/api/admin/access-codes${buildQuery(params)}`),
  bulkGenerateAccessCodes: ({ count, batchLabel, expiresAt }) =>
    request('/api/admin/access-codes/bulk-generate', {
      method: 'POST',
      body: JSON.stringify({
        count,
        batchLabel,
        ...(expiresAt ? { expiresAt } : {}),
      }),
    }),
  revokeAccessCode: (id) =>
    request(`/api/admin/access-codes/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
    }),
  exportLeadsCsv: async (params) => {
    const { blob, filename } = await request(
      `/api/admin/leads/export.csv${buildQuery(params)}`,
      { responseType: 'blob' }
    );
    triggerBlobDownload(blob, filename || 'crafture-leads.csv');
  },
  getLeadDossier: (id) => request(`/api/admin/leads/${id}/dossier`),
  updateLead: (id, payload) =>
    request(`/api/admin/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  overrideBullet: (id, payload) =>
    request(`/api/admin/leads/${id}/override-bullet`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  unlockLead: (id) =>
    request(`/api/admin/leads/${id}/unlock`, { method: 'POST' }),
  deleteLead: (id) =>
    request(`/api/admin/users/${id}`, { method: 'DELETE' }),
  deliverLead: (id, payload) =>
    request(`/api/admin/leads/${id}/deliver`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deliverFullReport: (id, payload) =>
    request(`/api/admin/leads/${id}/deliver`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  generateLeadPrepDoc: (leadId, force = false) =>
    request(`/api/admin/leads/${leadId}/prep-doc/generate`, {
      method: 'POST',
      body: JSON.stringify({ force: Boolean(force) }),
    }),
  getLeadPrepDocPdfUrl: (leadId) =>
    `${getApiBaseUrl()}/api/admin/leads/${leadId}/prep-doc/pdf`,
  fetchLeadPrepDocPdfBlob: async (leadId) => {
    const token = getAuthToken();
    const res = await fetch(
      `${getApiBaseUrl()}/api/admin/leads/${leadId}/prep-doc/pdf`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
              'x-admin-token': token,
            }
          : {},
      }
    );
    if (!res.ok) {
      let msg = `Failed to fetch Prep Doc PDF (${res.status})`;
      try {
        const data = await res.json();
        msg = data?.message || data?.error || msg;
      } catch {}
      throw new Error(msg);
    }
    return res.blob();
  },
  downloadResumeDocx: async (
    userId,
    version = 'updated',
    candidateName = 'candidate'
  ) => {
    const { blob, filename } = await request(
      `/api/admin/users/${userId}/resume?version=${encodeURIComponent(version)}`,
      { responseType: 'blob' }
    );
    const safeName = String(candidateName || 'candidate')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    triggerBlobDownload(
      blob,
      filename || `${safeName}-${version}-resume.docx`
    );
  },
  getUserReport: (userId) => request(`/api/admin/users/${userId}/report`),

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
    request(`/api/admin/knowledge-base/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteKnowledgeEntry: (id) =>
    request(`/api/admin/knowledge-base/${id}`, { method: 'DELETE' }),

  // Error Tracking (Errors page shows its own plain-language error state,
  // so the global shell banner is suppressed for these three calls)
  // status=all zaroori hai: backend default sirf open bhejta hai, to
  // resolved error refresh par gayab ho jata aur "Theek ho gaya"
  // filter hamesha khali rehta. Groups step+code se bounded hain,
  // limit=200 summary ke liye sahi base hai.
  listErrors: () =>
    request('/api/admin/errors?status=all&limit=200', {
      suppressGlobalError: true,
    }),
  getErrorDetail: (id) =>
    request(`/api/admin/errors/${encodeURIComponent(id)}`, {
      suppressGlobalError: true,
    }),
  resolveError: (id) =>
    request(`/api/admin/errors/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
      suppressGlobalError: true,
    }),
};
