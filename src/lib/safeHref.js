// Round28: candidate-controlled URLs (LinkedIn profile, reportUrl,
// PostHog project URL from API) seedha admin href mein jaate the —
// javascript:/data: link admin origin par click-XSS ban sakta tha
// (admin token localStorage mein hai). Assessment web Round12 / PDF
// Round26 par guard tha, admin bacha tha. Sirf http(s)/mailto/tel
// chalega; bare domain ko https bana do, baaki sab '#' (link dead,
// page safe). Assessment src/lib/safeHref.js ka exact mirror.
export function safeHref(raw) {
  if (!raw || typeof raw !== 'string') return '#';
  const s = raw.trim().replace(/[\u0000-\u0020]/g, '');
  // Round34: unbounded href (5000-char link / 500-digit tel node se proven)
  // DOM/report payload bloat class — asal link 2048 ke andar hota hai.
  if (s.length > 2048) return '#';
  // Round31: userinfo wala link (https://crafture.me@evil.example/)
  // asal host chhupata hai — phishing click class; mailto mein
  // ?bcc=/?cc= header injection admin/candidate ke mail client tak
  // jaata tha; khaali mailto:/tel: aur bina-slash https:evil bhi band.
  // http/private click-class Aditya verdict par khada rakha (Round30).
  if (/^https?:\/\//i.test(s)) {
    try { const u = new URL(s); return u.username || u.password ? '#' : s; } catch { return '#'; }
  }
  if (/^mailto:/i.test(s)) {
    const addr = s.slice(7)
    return addr.length <= 254 && /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(addr) ? s : '#';
  }
  if (/^tel:/i.test(s)) return s.length <= 32 && /^tel:\+?[0-9][0-9\-.()]*$/i.test(s) ? s : '#';
  // Round32: bare domain ke saath ?query/#fragment/:port wala asal
  // portfolio link dead (#) ho jaata tha. Query/fragment/port allow,
  // par @/backslash/quote ab bhi band (userinfo-phishing class).
  if (/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d{1,5})?(?:[/?#][^\s@\\"'<>]*)?$/i.test(s)) {
    try { const u = new URL(`https://${s}`); return !u.username && (!u.port || Number(u.port) <= 65535) ? `https://${s}` : '#'; } catch { return '#'; }
  }
  return '#';
}
export default safeHref;
