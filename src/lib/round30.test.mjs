// Round30 admin tod-phod: image guard CGNAT/benchmark/LAN-name mirror.
import assert from 'node:assert'
import { isPublicHttpsImageUrl } from './publicHttpsImageUrl.js'

let pass = 0
const check = (name, fn) => { fn(); pass++; console.log('ok', name) }

check('admin guard Round30: CGNAT/benchmark/LAN band, public pass', () => {
  for (const bad of [
    'https://100.64.1.1/logo.png', 'https://198.18.0.1/logo.png',
    'https://192.0.0.1/logo.png', 'https://foo.lan/logo.png',
    'https://foo.home.arpa/logo.png', 'https://foo.corp/logo.png',
  ]) assert.equal(isPublicHttpsImageUrl(bad), false, bad)
  assert.equal(isPublicHttpsImageUrl('https://cdn.example.com/logo.png'), true)
  assert.equal(isPublicHttpsImageUrl('https://100.128.1.1/logo.png'), true)
})

console.log(`\nRound30 admin: ${pass}/${pass} = 100% (referent: Round30 admin checks)`)
