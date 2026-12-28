// Round27: avatar/custom-logo URL candidate/admin-controlled ho sakta hai;
// pehle http:// aur private/localhost host bhi candidate ke browser se
// fetch hota tha (intranet probe class) aur poora URL console mein jaata
// tha (signed URL leak). Ab sirf public https host; baaki graceful skip
// (PDF bina logo/photo ke banta hai, jaise pehle CORS-fail par banta tha).
export function isPublicHttpsImageUrl(url) {
  try {
    if (typeof url !== 'string' || url.length > 2048) return false // Round33: unbounded URL payload class
    const u = new URL(url)
    if (u.protocol !== 'https:') return false
    if (u.port && u.port !== '443') return false // Round33: non-443 port probe (avatar-proxy Round32 jaisa hi, image guard mein bacha tha)
    if (u.username || u.password) return false // Round29: URL mein credentials host ko nahi jayenge
    const host = u.hostname.toLowerCase().replace(/\.+$/, '')
    // Round29: 'localhost.' (trailing dot) aur 'foo.localhost' purane
    // guard se nikal jaate the — browser dono ko loopback resolve karta hai.
    // Round30: .lan/.home.arpa/.corp/.intranet/.home bhi ghar/office
    // router ke intranet naam hain — browser candidate ke LAN par
    // resolve karta hai, public logo host kabhi nahi hote.
    // Round31: reserved TLD (.test/.example/.invalid/.onion/.alt/.arpa/
    // .localdomain) public logo host kabhi nahi — pehle guard se nikal
    // jaate the (node se proven true, ab false). example.com salamat hai,
    // sirf .example TLD band hai.
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')
      || host.endsWith('.lan') || host.endsWith('.home.arpa') || host.endsWith('.corp')
      || host.endsWith('.intranet') || host.endsWith('.home') || host.endsWith('.localdomain')
      || host.endsWith('.test') || host.endsWith('.example') || host.endsWith('.invalid')
      || host.endsWith('.onion') || host.endsWith('.alt') || host.endsWith('.arpa')) return false
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      const [a, b, c] = host.split('.').map(Number)
      // Round30: 100.64/10 CGNAT (ISP/router), 198.18/15 benchmark,
      // 192.0.0/24 protocol-assignment bhi non-public hain — pehle
      // guard se nikal jaate the (node se proven true, ab false).
      if (a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31)
        || (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224
        || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19))
        || (a === 192 && b === 0 && c === 0)
        // Round31: TEST-NET documentation ranges (192.0.2/24,
        // 198.51.100/24, 203.0.113/24) + deprecated 6to4 relay
        // 192.88.99/24 bhi non-public the, guard se nikal jaate the.
        || (a === 192 && b === 0 && c === 2) || (a === 198 && b === 51 && c === 100)
        || (a === 203 && b === 0 && c === 113) || (a === 192 && b === 88 && c === 99)) return false
      return true // Round32: public IPv4 label-check se pehle pass
    }
    if (host.includes(':')) return false // IPv6 literal — logo/avatar host kabhi nahi hota
    // Round32: invalid hostname labels (.example.com, a..b.com,
    // exa_mple.com, -evil.com, 64-char label) guard pass karte the —
    // browser fetch fail/graceful tha par guard ka public-host daawa
    // jhootha tha. Har label 1-63, alnum/hyphen, kinare hyphen nahi,
    // kul host <=253, TLD sirf number nahi.
    if (!host.includes('.') || host.length > 253) return false
    const labels = host.split('.')
    if (/^\d+$/.test(labels[labels.length - 1])) return false
    return labels.every((l) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))
  } catch {
    return false
  }
}

