// Round28: backend URL admin khud type karke localStorage mein rakhta tha
// aur admin token usi host ko jaata tha — galat/evil host paste ho jaye to
// credentials + token wahi chale jaate. Sirf apne host chalenge: same-origin
// proxy (''), crafture.me, Render preset, localhost dev. Build-time
// VITE_API_BASE_URL (defaultUrl) trusted hai, woh exact value allowed hai.
export function isAllowedApiBaseUrl(url, defaultUrl = '') {
  // Round55: ['https://carrer-gps-asess.onrender.com'] String() se
  // asal allowed host fake — sirf asal string, '' same-origin wahi.
  if (typeof url !== 'string') return false;
  const s = url.trim().replace(/\/+$/, '');
  if (!s) return true; // same-origin /api proxy
  if (typeof defaultUrl === 'string' && s !== '' && s === defaultUrl.trim().replace(/\/+$/, '')) return true;
  let u;
  try {
    u = new URL(s);
  } catch {
    return false;
  }
  if (u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  // Round33: base URL mein path/query/hash kabhi legit nahi (request
  // `${base}${path}` banta hai) — poisoned stored value token ko ajeeb
  // path par bhej sakta tha.
  if ((u.pathname && u.pathname !== '/') || u.search || u.hash) return false;
  if (u.protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1')) return true;
  if (u.protocol !== 'https:') return false;
  if (u.port && u.port !== '443') return false;
  // Round33: pehle KOI BHI *.onrender.com tenant / *.crafture.me
  // subdomain pass tha — admin token kisi aur ke Render service ko ja
  // sakta tha. Sirf asal preset host; custom staging build-time
  // defaultUrl (exact) se hi chalega.
  return host === 'careergps.api.crafture.me' || host === 'carrer-gps-asess.onrender.com';
}
export default isAllowedApiBaseUrl;
