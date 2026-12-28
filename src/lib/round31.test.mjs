// Round31 admin tod-phod: image guard reserved mirror + safeHref mirror.
import assert from 'node:assert'
import { isPublicHttpsImageUrl } from './publicHttpsImageUrl.js'
import { safeHref } from './safeHref.js'

let pass = 0
const check = (name, fn) => { fn(); pass++; console.log('ok', name) }

check('admin guard Round31: TEST-NET/reserved-TLD band, public pass', () => {
  for (const bad of [
    'https://192.0.2.1/logo.png', 'https://198.51.100.1/logo.png',
    'https://203.0.113.1/logo.png', 'https://foo.test/logo.png',
    'https://foo.onion/logo.png', 'https://foo.arpa/logo.png',
  ]) assert.equal(isPublicHttpsImageUrl(bad), false, bad)
  assert.equal(isPublicHttpsImageUrl('https://cdn.example.com/logo.png'), true)
})

check('admin safeHref Round31: userinfo/mailto-injection band', () => {
  assert.equal(safeHref('https://crafture.me@evil.example/'), '#')
  assert.equal(safeHref('mailto:a@b.com?bcc=evil@x.com'), '#')
  assert.equal(safeHref('https://www.linkedin.com/in/abc'), 'https://www.linkedin.com/in/abc')
  assert.equal(safeHref('mailto:candidate@example.com'), 'mailto:candidate@example.com')
})

console.log(`\nRound31 admin: ${pass}/${pass} = 100% (referent: Round31 admin checks)`)
