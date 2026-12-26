// Lancer : node tests/serveur.mjs   (le service de sauvegarde, seul, avec de fausses données)
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { create, newCode, keep } from '../serveur/sauvegarde.mjs';

const dir = mkdtempSync(join(tmpdir(), 'sport-serveur-')), ok = [], ORIGIN = 'https://3v1l0u.github.io';
const code = newCode(dir), plain = code.replace(/-/g, ''), srv = create(dir); await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}/v1/`, dev = 'aaaaaaaa';
const pack = (n, d = dev) => JSON.stringify({ app: 'sport', v: 1, date: '2026-12-26', dev: d, from: 'iPhone', data: { log: Array.from({ length: n }, (_, i) => ({ d: '2026-12-26', i })), food: { '2026-12-26': [] }, body: [] } });
const ask = (path, { c = plain, ip = '1.1.1.1', ...o } = {}) => fetch(base + path, { ...o, headers: { authorization: 'Bearer ' + c, 'x-forwarded-for': ip, origin: ORIGIN } });
const put = (body, o) => ask('sauvegarde', { method: 'PUT', body, ...o });
const t = async (n, f) => { try { await f(); ok.push(1); console.log('✓', n); } catch (e) { ok.push(0); console.log('✗', n, '\n    ', String(e.message).slice(0, 600)); } };

await t('le code n\'est écrit nulle part, seulement son empreinte', () => { const s = readFileSync(join(dir, 'reglages.json'), 'utf8'); assert.match(code, /^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/); assert.ok(!s.includes(plain) && !s.includes(code)); });
await t('n\'écoute que sur la machine elle-même', () => assert.equal(srv.address().address, '127.0.0.1'));
await t('sans bon code : refusé partout, rien n\'est écrit', async () => {
  for (const c of ['', 'x', plain.slice(1), plain + '0', plain.toLowerCase() + ' ']) assert.equal((await put(pack(1), { c, ip: '2.' + c.length })).status, 401);
  assert.equal((await ask('sauvegardes', { c: 'x', ip: '3' })).status, 401); assert.equal(readdirSync(join(dir, 'versions')).length, 0);
});
await t('10 mauvais codes bloquent cette adresse, pas les autres', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await ask('sauvegardes', { c: 'x', ip: '9.9.9.9' })).status, 401);
  assert.equal((await ask('sauvegardes', { ip: '9.9.9.9' })).status, 429); assert.equal((await ask('sauvegardes')).status, 200);
});
let first;
await t('enregistre, liste et rend exactement la même chose', async () => {
  const r = await put(pack(3)); assert.equal(r.status, 200); first = (await r.json()).id;
  const l = await (await ask('sauvegardes')).json(); assert.equal(l.length, 1); assert.equal(l[0].seances, 3); assert.equal(l[0].jours, 1); assert.equal(l[0].de, 'iPhone'); assert.ok(Math.abs(l[0].le - Date.now()) < 5000); assert.ok(!('sum' in l[0]));
  assert.equal(await (await ask('sauvegarde/' + first)).text(), pack(3));
});
await t('la même sauvegarde deux fois ne fait pas de doublon', async () => { assert.equal((await (await put(pack(3))).json()).id, first); assert.equal((await (await ask('sauvegardes')).json()).length, 1); });
await t('15 envois d\'un coup : tous gardés dans l\'ordre, puis triés', async () => {
  await Promise.all(Array.from({ length: 15 }, (_, i) => put(pack(10 + i)))); const l = await (await ask('sauvegardes')).json();
  assert.equal(l.length, 10); assert.equal(new Set(l.map(x => x.id)).size, 10); assert.deepEqual(readdirSync(join(dir, 'versions')).filter(f => f.endsWith('.tmp')), []);
});
await t('un autre appareil n\'efface pas les versions du premier', async () => { for (let i = 0; i < 12; i++) await put(pack(50 + i, 'bbbbbbbb')); const l = await (await ask('sauvegardes')).json(); assert.equal(l.filter(x => x.id.endsWith(dev)).length, 10); });
await t('contenu illisible, faux ou trop gros : refusé', async () => {
  for (const b of ['', '{', 'null', '[]', '{"app":"autre"}', pack(1).replace('"log":[', '"log":7,"z":['), pack(1).replace(dev, '../../x')]) assert.equal((await put(b)).status, 400, b.slice(0, 40));
  const big = await put('x'.repeat(5e6 + 10)).then(r => r.status, () => 413); assert.equal(big, 413);
  const chunked = await new Promise(r => { const q = request(base + 'sauvegarde', { method: 'PUT', headers: { authorization: 'Bearer ' + plain, 'transfer-encoding': 'chunked' } }, x => { x.resume(); r(x.statusCode); }); q.on('error', () => r(413)); for (let i = 0; i < 60; i++) q.write('x'.repeat(1e5)); q.end(); }); assert.equal(chunked, 413);
});
await t('impossible de sortir du dossier', async () => { for (const p of ['..%2F..%2Freglages', '..%5Creglages', 'reglages', first + '.json', '%00']) assert.equal((await ask('sauvegarde/' + p)).status, 404); });
await t('seule l\'appli peut lire depuis un navigateur', async () => {
  const pre = o => fetch(base + 'sauvegarde', { method: 'OPTIONS', headers: { origin: o } }); assert.equal((await pre(ORIGIN)).headers.get('access-control-allow-origin'), ORIGIN); assert.equal((await pre('https://autre.example')).headers.get('access-control-allow-origin'), null);
  assert.equal((await ask('sauvegardes', { c: 'x', ip: '4' })).headers.get('access-control-allow-origin'), ORIGIN);
});
await t('un fichier abîmé ne bloque pas les autres', async () => { writeFileSync(join(dir, 'versions', '20260101T000000000Z-cccccccc.json'), '{abc'); const r = await ask('sauvegardes'); assert.equal(r.status, 200); assert.ok((await r.json()).length > 5); });
await t('plus de 120 demandes par minute : ralenti', async () => { let n = 0; for (let i = 0; i < 125; i++) if ((await ask('sauvegardes', { ip: '7' })).status === 429) n++; assert.equal(n, 5); });
await t('tri : 10 dernières, une par jour sur 60 jours, une par mois ensuite', () => {
  const now = Date.UTC(2026, 11, 26, 20), n = []; for (let d = 0; d < 500; d++) for (const h of [8, 13, 19]) n.push(new Date(Date.UTC(2026, 11, 26 - d, h)).toISOString().replace(/[-:.]/g, '') + '-' + dev);
  const k = [...keep(n, now)].sort().reverse(), days = new Set(k.map(x => x.slice(0, 8))), months = new Set(n.map(x => x.slice(0, 6)));
  assert.deepEqual(k.slice(0, 10), n.sort().reverse().slice(0, 10)); for (let d = 0; d < 60; d++) assert.ok(days.has(new Date(Date.UTC(2026, 11, 26 - d)).toISOString().slice(0, 10).replace(/-/g, '')));
  assert.deepEqual(new Set(k.map(x => x.slice(0, 6))), months); assert.ok(k.length < 90, String(k.length));
});
await t('pas : un code à part, qui ne permet que d\'envoyer des pas', async () => {
  const send = (body, c, ip = '20', o = {}) => ask('pas', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), c, ip, ...o }), jour = x => { const d = new Date(Date.now() - x * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  assert.equal((await send({ pas: 5 }, '')).status, 401); assert.equal((await send({ pas: 5 }, plain)).status, 401); assert.equal((await ask('pas/code', { method: 'PUT', body: '{}', c: 'x', ip: '21' })).status, 401);
  const c = (await (await ask('pas/code', { method: 'PUT', body: '{}', ip: '22' })).json()).code; assert.match(c, /^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/); assert.ok(!readFileSync(join(dir, 'reglages.json'), 'utf8').includes(c.replace(/-/g, '')));
  for (const [path, o] of [['sauvegardes', {}], ['pas', {}], ['sauvegarde', { method: 'PUT', body: pack(1) }], ['pas/code', { method: 'PUT', body: '{}' }]]) for (const k of [c, c.replace(/-/g, '')]) assert.equal((await ask(path, { ...o, c: k, ip: '23' })).status, 401, path);
  assert.deepEqual(await (await send({ pas: 4512.6 }, c)).json(), { jour: jour(0), pas: 4513 }); assert.equal((await send({ pas: '6\u202f100,4' }, c.toLowerCase())).status, 200); assert.equal((await send({ pas: 0 }, c)).status, 200); assert.equal((await send({ pas: 9000, jour: jour(1) }, c)).status, 200);
  for (const b of ['', '{', 'null', '[]', {}, { pas: -1 }, { pas: 'abc' }, { pas: 3e5 }, { pas: [7] }, { pas: 1, jour: '2020-01-01' }, { pas: 1, jour: '__proto__' }]) assert.equal((await send(b, c, '24')).status, 400, JSON.stringify(b));
  assert.equal(await send('x'.repeat(3000), c, '25').then(r => r.status, () => 413), 413);
  const j = await (await ask('pas', { ip: '26' })).json(); assert.deepEqual(j.jours, { [jour(0)]: 6100, [jour(1)]: 9000 }); assert.ok(Math.abs(j.le - Date.now()) < 5000);
  for (let i = 0; i < 11; i++) await send({ pas: 1 }, 'x', '27'); assert.equal((await send({ pas: 1 }, c, '27')).status, 429); assert.equal((await ask('sauvegardes', { ip: '27' })).status, 200);
  const d = (await (await ask('pas/code', { method: 'PUT', body: '{}', ip: '28' })).json()).code; assert.equal((await send({ pas: 5 }, c, '29')).status, 401); assert.equal((await send({ pas: 6200 }, d, '29')).status, 200); assert.equal((await ask('sauvegardes', { ip: '29' })).status, 200);
});
await t('un nouveau code remplace l\'ancien sans redémarrer', async () => { const c = newCode(dir).replace(/-/g, ''); assert.equal((await ask('sauvegardes', { ip: '8' })).status, 401); assert.equal((await ask('sauvegardes', { c, ip: '8' })).status, 200); });
srv.close(); srv.closeAllConnections(); rmSync(dir, { recursive: true, force: true });
console.log(ok.every(Boolean) ? '\nTout passe' : `\n${ok.filter(x => !x).length} échec(s)`); process.exitCode = ok.every(Boolean) ? 0 : 1;
