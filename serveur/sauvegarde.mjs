// Reçoit les sauvegardes de l'appli Sport et en garde plusieurs versions. Node 22 ou plus, aucune dépendance.
//   node sauvegarde.mjs code [dossier]   crée un code d'accès (affiché une seule fois) ; l'ancien ne marche plus
//   node sauvegarde.mjs [dossier]        lance le service
// Reçoit aussi le nombre de pas du jour, envoyé par un raccourci de l'iPhone avec un code à part qui ne permet que ça.
// N'écoute que sur 127.0.0.1 : c'est le serveur web devant (Caddy, par exemple) qui apporte le HTTPS.
import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, readdirSync, renameSync, unlinkSync, existsSync, openSync, fsyncSync, closeSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAX = 5e6, FAILS = 10, FAIL_MS = 9e5, RATE = 120, RATE_MS = 6e4;
const NAME = /^\d{8}T\d{9}Z-[0-9a-f]{8}$/, ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // sans I, L, O ni U, trop faciles à confondre
const hash = s => createHash('sha256').update(s).digest('hex');
const isMap = x => !!x && typeof x === 'object' && !Array.isArray(x);
const settings = dir => JSON.parse(readFileSync(join(dir, 'reglages.json'), 'utf8'));
const make = () => [...randomBytes(24)].map(b => ABC[b & 31]).join(''), pretty = c => c.match(/.{4}/g).join('-');
const day = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Écrit à côté puis remplace : une coupure de courant ne laisse jamais de fichier à moitié écrit
function safe(f, text) { const tmp = f + '.tmp', fd = openSync(tmp, 'w'); try { writeFileSync(fd, text); fsyncSync(fd); } finally { closeSync(fd); } renameSync(tmp, f); }

export function newCode(dir) {
  mkdirSync(dir, { recursive: true });
  const code = make(), f = join(dir, 'reglages.json');
  const old = existsSync(f) ? settings(dir) : { port: 8787, origines: ['https://3v1l0u.github.io'] };
  safe(f, JSON.stringify({ ...old, cle: hash(code) }, null, 2)); // le code lui-même n'est écrit nulle part
  return pretty(code);
}

// Même contrôle que dans l'appli : on ne range que ce qu'elle saura relire
function check(j) {
  if (!isMap(j) || j.app !== 'sport' || !isMap(j.data) || !/^\d{4}-\d\d-\d\d$/.test(j.date) || !/^[0-9a-f]{8}$/.test(j.dev)) return false;
  const d = j.data;
  return ['log', 'body', 'own', 'recipes', 'foods'].every(k => !(k in d) || Array.isArray(d[k])) && ['w', 'water', 'food', 'fgoal', 'steps'].every(k => !(k in d) || isMap(d[k]));
}

// Par appareil : les 10 dernières, puis la dernière de chaque jour (60 jours), puis la dernière de chaque mois (3 ans)
export function keep(names, now = Date.now()) {
  const out = new Set(), devs = {};
  for (const n of [...names].sort().reverse()) (devs[n.slice(-8)] ||= []).push(n);
  for (const l of Object.values(devs)) {
    const seen = new Set();
    l.forEach((n, i) => {
      const age = (now - Date.UTC(+n.slice(0, 4), n.slice(4, 6) - 1, +n.slice(6, 8))) / 864e5, d = n.slice(0, 8), m = n.slice(0, 6);
      if (i < 10 || (age <= 60 && !seen.has(d)) || (age <= 1100 && !seen.has(m))) out.add(n);
      seen.add(d); seen.add(m);
    });
  }
  return out;
}

export function create(dir) {
  const box = join(dir, 'versions'), fails = new Map(), hits = new Map();
  mkdirSync(box, { recursive: true });
  const list = () => readdirSync(box).filter(f => f.endsWith('.json') && NAME.test(f.slice(0, -5))).map(f => f.slice(0, -5)).sort().reverse();
  const read = n => JSON.parse(readFileSync(join(box, n + '.json'), 'utf8'));
  const info = new Map(); // résumé de chaque version, calculé une fois
  const about = n => {
    if (!info.has(n)) { let r; try { const j = read(n), d = j.data; r = { id: n, le: Date.parse(n.replace(/^(....)(..)(..)T(..)(..)(..)(...)Z.*/, '$1-$2-$3T$4:$5:$6.$7Z')), de: String(j.from || '').slice(0, 20), seances: (d.log || []).length, jours: Object.keys(d.food || {}).length, pesees: (d.body || []).length, sum: hash(JSON.stringify(d)) }; } catch { r = null; } info.set(n, r); }
    return info.get(n);
  };
  const count = (map, ip, ms) => { const now = Date.now(); if (map.size > 5000) for (const [k, v] of map) if (v.end < now) map.delete(k); let e = map.get(ip); if (!e || e.end < now) map.set(ip, e = { n: 0, end: now + ms }); return e; };

  function store(j) {
    const last = list().find(n => n.endsWith(j.dev)), sum = hash(JSON.stringify(j.data));
    if (last && about(last)?.sum === sum) return last; // rien de neuf : pas de doublon
    let t = Date.now(); if (last) t = Math.max(t, about(last) ? about(last).le + 1 : t);
    const n = new Date(t).toISOString().replace(/[-:.]/g, '') + '-' + j.dev;
    safe(join(box, n + '.json'), JSON.stringify(j));
    const ok = keep(list(), t); for (const x of list()) if (!ok.has(x)) { unlinkSync(join(box, x + '.json')); info.delete(x); }
    return n;
  }

  // Les pas : un total par jour, le dernier reçu fait foi. Un total à 0 est ignoré (Santé illisible, téléphone verrouillé)
  const pasFile = join(dir, 'pas.json'), pas = () => { try { const j = JSON.parse(readFileSync(pasFile, 'utf8')); return isMap(j.jours) ? j : { jours: {}, le: 0 }; } catch { return { jours: {}, le: 0 }; } };
  const since = n => day(new Date(Date.now() - n * 864e5));
  function walk(j) {
    const n = Math.round(typeof j?.pas === 'string' ? parseFloat(j.pas.replace(/\s/g, '').replace(',', '.')) : j?.pas), d = j?.jour === undefined ? day(new Date()) : j.jour;
    if (!['number', 'string'].includes(typeof j?.pas) || !(n >= 0 && n < 2e5) || !/^\d{4}-\d\d-\d\d$/.test(d) || d < since(40) || d > since(-1)) return null;
    if (n) { const p = pas(), old = since(400); p.jours[d] = n; for (const k of Object.keys(p.jours)) if (k < old) delete p.jours[k]; p.le = Date.now(); safe(pasFile, JSON.stringify(p)); }
    return { jour: d, pas: n };
  }

  const server = createServer({ requestTimeout: 3e4, headersTimeout: 1e4, maxHeaderSize: 8192 }, (q, a) => {
    const send = (code, body) => { if (a.headersSent) return; const b = JSON.stringify(body); a.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(b) }); a.end(b); };
    try {
      const cfg = settings(dir), from = q.headers.origin;
      a.setHeader('cache-control', 'no-store'); a.setHeader('x-content-type-options', 'nosniff'); a.setHeader('vary', 'Origin');
      if (from && cfg.origines.includes(from)) { a.setHeader('access-control-allow-origin', from); a.setHeader('access-control-allow-headers', 'authorization, content-type'); a.setHeader('access-control-allow-methods', 'GET, PUT'); a.setHeader('access-control-max-age', '86400'); }
      if (q.method === 'OPTIONS') { a.writeHead(204); a.end(); return; }
      const ip = String(q.headers['x-forwarded-for'] || '').split(',').pop().trim() || q.socket.remoteAddress; // ajouté par le serveur web de devant
      if (++count(hits, ip, RATE_MS).n > RATE) { send(429, { erreur: 'trop de demandes' }); q.resume(); return; }
      const path = q.url.split('?')[0], one = path.match(/^\/v1\/sauvegarde\/([^/]+)$/), walks = q.method === 'POST' && path === '/v1/pas';
      const who = walks ? 'pas ' + ip : ip, bad = count(fails, who, FAIL_MS); // un raccourci mal réglé ne bloque pas les sauvegardes
      if (bad.n >= FAILS) { send(429, { erreur: 'trop d\'essais' }); q.resume(); return; }
      const given = String(q.headers.authorization || '').replace(/^Bearer /, ''), key = Buffer.from(hash(walks ? given.replace(/[\s-]/g, '').toUpperCase() : given)), good = Buffer.from(String((walks ? cfg.clePas : cfg.cle) || ''));
      if (key.length !== good.length || !timingSafeEqual(key, good)) { bad.n++; send(401, { erreur: 'code refusé' }); q.resume(); return; }
      fails.delete(who);

      if (q.method === 'GET' && path === '/v1/sauvegardes') { send(200, list().map(about).filter(Boolean).map(({ sum, ...x }) => x)); return; }
      if (q.method === 'GET' && one) { if (NAME.test(one[1]) && list().includes(one[1])) send(200, read(one[1])); else send(404, { erreur: 'introuvable' }); return; }
      if (q.method === 'GET' && path === '/v1/pas') { const p = pas(), old = since(40); send(200, { jours: Object.fromEntries(Object.entries(p.jours).filter(([k]) => k >= old)), le: p.le }); return; }
      if (q.method === 'PUT' && path === '/v1/pas/code') { q.resume(); const c = make(); safe(join(dir, 'reglages.json'), JSON.stringify({ ...cfg, clePas: hash(c) }, null, 2)); send(200, { code: pretty(c) }); return; }
      if (!walks && (q.method !== 'PUT' || path !== '/v1/sauvegarde')) { send(404, { erreur: 'introuvable' }); q.resume(); return; }
      const max = walks ? 2000 : MAX;
      if (+q.headers['content-length'] > max) { a.setHeader('connection', 'close'); send(413, { erreur: 'trop gros' }); q.resume(); return; }
      let size = 0; const parts = [];
      q.on('error', () => {});
      q.on('data', d => { size += d.length; if (size > max) { parts.length = 0; a.setHeader('connection', 'close'); send(413, { erreur: 'trop gros' }); q.destroy(); } else parts.push(d); });
      q.on('end', () => {
        if (size > max) return;
        let j; try { j = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch {}
        if (walks) {
          let r; try { r = walk(j); } catch (e) { console.error(new Date().toISOString(), 'écriture impossible :', e.code || e.message); send(507, { erreur: 'écriture impossible' }); return; }
          if (r) send(200, r); else send(400, { erreur: 'nombre de pas illisible' }); return;
        }
        if (!check(j)) { send(400, { erreur: 'sauvegarde illisible' }); return; }
        try { send(200, { id: store(j) }); } catch (e) { console.error(new Date().toISOString(), 'écriture impossible :', e.code || e.message); send(507, { erreur: 'écriture impossible' }); }
      });
    } catch (e) { console.error(new Date().toISOString(), 'erreur :', e.code || e.message); if (!a.headersSent) send(500, { erreur: 'erreur interne' }); }
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, arg] = process.argv.slice(2), dir = resolve((cmd === 'code' ? arg : cmd) || fileURLToPath(new URL('donnees', import.meta.url)));
  if (cmd === 'code') console.log('Code à entrer dans l\'appli, à garder en lieu sûr :\n\n  ' + newCode(dir) + '\n');
  else if (!existsSync(join(dir, 'reglages.json'))) { console.error('Crée d\'abord un code : node sauvegarde.mjs code'); process.exit(1); }
  else { const { port } = settings(dir); create(dir).listen(port, '127.0.0.1', () => console.log('Sauvegarde Sport prête sur 127.0.0.1:' + port)); }
}
