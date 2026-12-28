// Round40 admin tod-phod: template $& mangling + fake score + unknown placeholder + deleted default resurrect.
import assert from 'node:assert';
globalThis.localStorage = { _: {}, getItem(k) { return this._[k] || null; }, setItem(k, v) { this._[k] = v; } };
const m = await import('./templates.js');
let pass = 0; const ok = (c, msg) => { assert(c, msg); pass++; console.log('ok', msg); };
ok(m.interpolateTemplate('Hi {{name}}', { name: 'A$&B' }) === 'Hi A$&B', 'naam $& mangal nahi (pehle A{{name}}B)');
ok(m.interpolateTemplate('{{score}}/100', { score: true }) === '—/100', 'score true fake nahi');
ok(m.interpolateTemplate('{{score}}/100', { score: 150 }) === '—/100', 'score 150 fake nahi');
ok(m.interpolateTemplate('{{score}}/100', { score: 72 }) === '72/100', 'asal score salamat');
ok(!m.interpolateTemplate('Hi {{name}} {{phone}}', { name: 'Asha' }).includes('{{'), 'unknown placeholder candidate ko literal nahi');
ok(m.interpolateTemplate('Hi {{name}}', { name: { x: 1 } }) === 'Hi there', 'object naam [object Object] nahi');
const norm = m.normalizeTemplates({ __proto__: { key: '__proto__', body: 'y' }, a: { label: { x: 1 }, body: ['hi'], channel: 123 } });
ok(!Object.hasOwn(norm, '__proto__') && norm.a.body === '' && norm.a.channel === 'WhatsApp', 'proto key + non-string field band');
const t = { ...m.DEFAULT_TEMPLATES }; delete t.ghost_nudge; m.saveMessageTemplates(t);
ok(!('ghost_nudge' in m.loadMessageTemplates()), 'delete kiya default reload par wapas nahi');
ok(Object.keys(m.loadMessageTemplates()).length === 3, 'saved set salamat');
console.log(`\nRound40 admin: ${pass}/${pass} = 100% (referent: Round40 admin checks)`);
