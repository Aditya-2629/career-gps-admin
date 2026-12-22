// Candidate report links must use the path format: /report/<userId>
// The candidate app does not read ?userId=, so query-format links land on
// "No Assessment Found" even when the report exists.

export function buildReportUrl(candidateAppBase, userId) {
  const base = String(candidateAppBase || '').replace(/\/+$/, '');
  if (!userId) return `${base}/report`;
  return `${base}/report/${encodeURIComponent(userId)}`;
}

// Normalise a report URL that may have been stored/sent in the old
// /report?userId=<id> format into /report/<id>. Any other query params
// (e.g. share tokens) are preserved. Broken/empty stored links fall back
// to building from the known userId. Non-report URLs pass through untouched.
export function normalizeReportUrl(url, candidateAppBase, fallbackUserId) {
  const trimmed = typeof url === 'string' ? url.trim() : url;
  if (!trimmed) return buildReportUrl(candidateAppBase, fallbackUserId);
  try {
    const parsed = new URL(trimmed, candidateAppBase || undefined);
    if (/\/report\/?$/.test(parsed.pathname)) {
      const userId = parsed.searchParams.get('userId') || fallbackUserId;
      if (!userId) return buildReportUrl(candidateAppBase, fallbackUserId);
      parsed.pathname = `${parsed.pathname.replace(/\/+$/, '')}/${encodeURIComponent(userId)}`;
      parsed.searchParams.delete('userId');
      return parsed.toString();
    }
    if (/\/report\/[^/]+\/?$/.test(parsed.pathname)) {
      // Already path format — return absolute so copy/WhatsApp/email
      // messages never carry a dead relative link.
      return parsed.toString();
    }
    return trimmed;
  } catch {
    return buildReportUrl(candidateAppBase, fallbackUserId);
  }
}
