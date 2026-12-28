// Pilote Chrome sans rien installer : petit serveur local, un profil vierge par scénario, écran d'iPhone.
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && existsSync(p));
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function launch({ camera } = {}) {
  const net = { down: false };
  const server = createServer(async (q, a) => {
    if (net.down) { q.socket.destroy(); return; }
    const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^[\\/]+/, '') || 'index.html';
    try { const b = await readFile(join(ROOT, p)); a.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); a.end(b); } catch { a.writeHead(404); a.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://localhost:${server.address().port}/`, dir = await mkdtemp(join(tmpdir(), 'sport-test-'));
  const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--disable-extensions', '--hide-scrollbars', '--mute-audio', 'about:blank'];
  if (camera) args.unshift('--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${camera}`);
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((ok, ko) => { let t = ''; proc.stderr.on('data', d => { t += d; const m = t.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); proc.on('exit', () => ko(new Error('Chrome ne démarre pas'))); });
  const sock = new WebSocket(ws); await new Promise(r => sock.onopen = r);
  let id = 0; const wait = new Map(), subs = new Map();
  sock.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w[1](new Error(d.error.message)) : w[0](d.result); } else subs.get(d.sessionId)?.(d); };
  const send = (method, params = {}, sessionId) => new Promise((ok, ko) => { wait.set(++id, [ok, ko]); sock.send(JSON.stringify({ id, method, params, sessionId })); });

  async function page({ w = 375, h = 812, seed = {}, off, path = 'accueil.html', now, calm, init = '' } = {}) {
    if (!now && new Date().getHours() < 5) seed = { sport_night: JSON.stringify(new Date().toLocaleDateString('sv')), ...seed }; // tests lancés la nuit : le jour du calendrier
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId), errors = [], asked = [], loads = [];
    subs.set(sessionId, async d => {
      if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
      if (d.method === 'Page.loadEventFired') loads.splice(0).forEach(f => f());
      if (d.method === 'Fetch.requestPaused') {
        const u = d.params.request.url; asked.push(u);
        const r = off ? off(u) : null;
        if (!r) S('Fetch.failRequest', { requestId: d.params.requestId, errorReason: 'InternetDisconnected' }).catch(() => {});
        else S('Fetch.fulfillRequest', { requestId: d.params.requestId, responseCode: r.status || 200, responseHeaders: [{ name: 'access-control-allow-origin', value: '*' }, { name: 'content-type', value: 'application/json' }], body: Buffer.from(JSON.stringify(r.body)).toString('base64') }).catch(() => {});
      }
    });
    await S('Page.enable'); await S('Runtime.enable');
    await S('Fetch.enable', { patterns: [{ urlPattern: '*openfoodfacts.org/*' }] });
    await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    await S('Emulation.setTouchEmulationEnabled', { enabled: true });
    await S('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (calm) await S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await S('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Paris' });
    const clock = now ? `{const D=Date,z=new D(${JSON.stringify(now)}).getTime()-D.now();window.Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+z)}static now(){return D.now()+z}};}` : '';
    await S('Page.addScriptToEvaluateOnNewDocument', { source: clock + `
      if (!sessionStorage._s) { sessionStorage._s = 1; const d = ${JSON.stringify(seed)}; for (const k in d) localStorage[k] = typeof d[k] === 'string' ? d[k] : JSON.stringify(d[k]); }
      { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(k, o) { return g.call(this, k, k === 'webgl' ? { ...o, preserveDrawingBuffer: true } : o); }; } // pour relire les pixels du câble
      window.$q = s => document.querySelector(s);
      window.tap = s => { const e = typeof s === 'string' ? $q(s) : s; if (!e) throw new Error('introuvable : ' + s); if (e.disabled) throw new Error('désactivé : ' + s); e.click(); };
      window.type = (s, v) => { const e = $q(s); if (!e) throw new Error('champ introuvable : ' + s); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
      window.done = () => document.activeElement && document.activeElement.blur();
      window.txt = s => { const e = $q(s); if (!e) throw new Error('introuvable : ' + s); return e.innerText.replace(/\\s+/g, ' ').trim(); };
      window.data = k => JSON.parse(localStorage['sport_' + k] || 'null');
      ${calm ? "document.addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>*,*::before,*::after{transition:none!important;animation:none!important}</style>'));" : ''}
      window.pause = ms => new Promise(r => setTimeout(r, ms));
      { ${init} }` });
    const go = async u => { const l = new Promise(r => loads.push(r)); await S('Page.navigate', { url: base + u }); await l; await sleep(120); };
    const run = async (f, ...a) => {
      const r = await S('Runtime.evaluate', { expression: typeof f === 'string' ? f : `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const shot = async file => writeFile(file, Buffer.from((await S('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await go(path);
    return { S, run, go, shot, errors, asked, base, close: () => send('Target.disposeBrowserContext', { browserContextId }) };
  }
  return { page, net, close: async () => { try { await send('Browser.close'); } catch {} server.close(); server.closeAllConnections(); await sleep(400); await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}); } };
}
