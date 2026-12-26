// Fausse vidéo d'appareil photo : un vrai paquet penché, un peu flou, avec du grain.
import { writeFileSync } from 'node:fs';
import { modules, rng } from './scan.mjs';
export function cameraFile(path, code) {
  const W = 1280, H = 720, m = modules(code), rnd = rng(7), px = 6, tilt = 0.07, frames = [];
  const x0 = (W - m.length * px) / 2;
  for (let f = 0; f < 3; f++) {
    const Y = new Float32Array(W * H).fill(120);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x - x0 + (y - H / 2) * tilt) / px, v = y - (x - W / 2) * tilt, box = v > 200 && v < 520 && u > -11 && u < m.length + 11;
      if (box) Y[y * W + x] = u >= 0 && u < m.length && v > 220 && v < 480 && m[Math.floor(u)] ? 40 : 200;
    }
    const B = Buffer.alloc(W * H * 1.5, 128);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0; for (let k = -2; k <= 2; k++) s += Y[y * W + Math.min(W - 1, Math.max(0, x + k))];
      B[y * W + x] = Math.max(16, Math.min(235, s / 5 + (rnd() - 0.5) * 24));
    }
    frames.push(Buffer.from('FRAME\n'), B);
  }
  writeFileSync(path, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`), ...frames]));
}
