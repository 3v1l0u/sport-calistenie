// Banc d'essai du lecteur de codes-barres : codes tirés au hasard, dessinés puis abîmés (flou, grain, reflet, biais).
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../accueil.html', import.meta.url), 'utf8');
const js = src.slice(src.indexOf('  var EAN = ['), src.indexOf('  var cam = null'));
export const { eanLine, eanKey, EAN, PAR } = new Function(js + ';return { eanLine: eanLine, eanKey: eanKey, EAN: EAN, PAR: PAR }')();

export function modules(code) {
  const bits = [], put = (w, first) => w.forEach((n, i) => { for (let k = 0; k < n; k++) bits.push((i + first) % 2); });
  const half = code.length === 13 ? 6 : 4, c = [...code].map(Number), par = half === 6 ? PAR[c.shift()] : 'LLLL';
  put([1, 1, 1], 1);
  for (let i = 0; i < half; i++) put(par[i] === 'G' ? [...EAN[c[i]]].reverse() : EAN[c[i]], 0);
  put([1, 1, 1, 1, 1], 0);
  for (let i = half; i < half * 2; i++) put(EAN[c[i]], 1);
  put([1, 1, 1], 1);
  return bits;
}
export function randomCode(n, rnd) {
  let s = ''; for (let i = 0; i < n - 1; i++) s += Math.floor(rnd() * 10);
  for (let k = 0; k < 10; k++) if (eanKey(s + k)) return s + k;
}
export function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

export function bench() {
  const rnd = rng(42), levels = [['net', 6, 0.6, 3, 0], ['moyen', 4, 1.6, 7, 0.3], ['difficile', 3, 1.5, 10, 0.5]], out = [];
  let wrong = 0;
  for (const [name, px, blur, noise, shade] of levels) {
    let ok = 0; const N = 400;
    for (let t = 0; t < N; t++) {
      const code = randomCode(t % 5 ? 13 : 8, rnd), m = [...Array(12).fill(0), ...modules(code), ...Array(12).fill(0)], W = Math.round(m.length * px), ideal = new Float32Array(W);
      const curve = (rnd() - 0.5) * 0.12, S = 8;
      for (let i = 0; i < W; i++) { let v = 0; for (let k = 0; k < S; k++) { const u = (i + k / S) / W, q = u + curve * u * (1 - u); v += m[Math.min(m.length - 1, Math.max(0, Math.floor(q * m.length)))] ? 45 : 205; } ideal[i] = v / S; }
      const r = Math.ceil(blur * 3), g = []; let sum = 0;
      for (let k = -r; k <= r; k++) { const w = Math.exp(-k * k / (2 * blur * blur)); g.push(w); sum += w; }
      const line = new Float32Array(W);
      for (let i = 0; i < W; i++) {
        let v = 0; for (let k = -r; k <= r; k++) v += ideal[Math.min(W - 1, Math.max(0, i + k))] * g[k + r] / sum;
        line[i] = v * (1 - shade * i / W) + (rnd() + rnd() + rnd() - 1.5) * noise * 1.15;
      }
      if (t % 2) line.reverse();
      const got = eanLine(line);
      if (got === code) ok++; else if (got) wrong++;
    }
    out.push([name, Math.round(ok / N * 100)]);
  }
  // Du grain et des rayures : il ne doit rien inventer
  let ghosts = 0;
  for (let t = 0; t < 4000; t++) { const a = new Float32Array(900); let v = 200; for (let i = 0; i < 900; i++) { if (rnd() < 0.2) v = rnd() < 0.5 ? 40 : 210; a[i] = v; } if (eanLine(a)) ghosts++; }
  return { out, wrong, ghosts };
}
if (process.argv[1] && process.argv[1].endsWith('scan.mjs')) console.log(bench());
