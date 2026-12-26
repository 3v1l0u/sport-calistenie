// Tourne à part de l'appli, pour ne pas la figer. L'appli le ferme après chaque photo, ce qui rend toute la mémoire.
import * as ort from './ort.wasm.min.mjs';
import { Lecteur, etiquette } from './lecteur.mjs?3';
const FILES = { 'ort-wasm-simd-threaded.wasm': 14848852, 'det.onnx': 4826518, 'rec.onnx': 8042023 }, TOTAL = 27717393;
let got = 0;
async function load(name) {
  const r = await fetch(new URL(name, import.meta.url)); if (!r.ok) throw new Error('réseau');
  const out = new Uint8Array(FILES[name]), s = r.body.getReader(); let at = 0;
  for (;;) { const { done, value } = await s.read(); if (done) break; if (at + value.length > out.length) throw new Error('réseau'); out.set(value, at); at += value.length; got += value.length; postMessage({ part: got / TOTAL }); }
  if (at !== out.length) throw new Error('réseau');
  return out;
}
onmessage = async ev => {
  try {
    const [wasm, det, rec, dict] = await Promise.all([load('ort-wasm-simd-threaded.wasm'), load('det.onnx'), load('rec.onnx'), fetch(new URL('dict.json', import.meta.url)).then(r => { if (!r.ok) throw new Error('réseau'); return r.json(); })]);
    postMessage({ lit: 1 });
    ort.env.logLevel = 'error'; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm; ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
    const o = { logSeverityLevel: 3, enableCpuMemArena: false }, sd = await ort.InferenceSession.create(det, o), sr = await ort.InferenceSession.create(rec, o);
    const run = async (s, x, dims) => (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, dims) }))[s.outputNames[0]];
    const L = Lecteur(async (x, h, w) => (await run(sd, x, [1, 3, h, w])).data, (x, n, w) => run(sr, x, [n, 3, 48, w]), dict);
    postMessage({ fini: 1, v: await etiquette(L, ev.data) });
  } catch (e) { postMessage({ rate: String(e && e.message) }); }
};
