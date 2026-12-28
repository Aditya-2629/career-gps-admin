// Round29 admin tod-phod: Settings custom-logo private-host guard.
// Round28 claim public https tha, code sirf https: dekhta tha.
import assert from 'node:assert'
import fs from 'node:fs'
import { isPublicHttpsImageUrl } from './publicHttpsImageUrl.js'

let pass = 0
const check = (name, fn) => { fn(); pass++; console.log('ok', name) }
const src = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')

check('admin image guard: private/localhost/userinfo band, public https pass', () => {
  for (const bad of [
    'https://169.254.169.254/logo.png', 'https://localhost./logo.png',
    'https://foo.localhost/logo.png', 'https://192.168.0.1/logo.png',
    'http://example.com/logo.png', 'https://user:pass@example.com/logo.png',
  ]) assert.equal(isPublicHttpsImageUrl(bad), false, bad)
  assert.equal(isPublicHttpsImageUrl('https://cdn.example.com/logo.png'), true)
})

check('SettingsPage guard wired, sirf-https regex gaya', () => {
  const s = src('../pages/SettingsPage.jsx')
  assert.ok(s.includes("typeof logoUrl === 'string'") && s.includes('isPublicHttpsImageUrl(logoUrl.trim())')) // Round58 string-only sakht
  assert.ok(!s.includes('/^https:\\/\\//i.test(String(logoUrl)'))
})

console.log(`\nRound29 admin: ${pass}/${pass} = 100% (referent: Round29 admin checks)`)
