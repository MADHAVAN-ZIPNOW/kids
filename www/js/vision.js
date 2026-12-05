// vision.js — names the pictures on a page, fully offline (CLIP model bundled in the app).
let ready, vocab, model, Tensor;

async function init() {
  const tf = await import('../vendor/ort/transformers.min.js');
  const { env, CLIPVisionModelWithProjection } = tf; Tensor = tf.Tensor;
  env.allowRemoteModels = false; env.allowLocalModels = true; env.useBrowserCache = false;
  env.localModelPath = new URL('vendor/models/', document.baseURI).href;
  env.backends.onnx.wasm.wasmPaths = new URL('vendor/ort/', document.baseURI).href;
  env.backends.onnx.wasm.numThreads = 1;
  const j = await (await fetch('ai/vocab.json')).json();
  const bin = atob(j.emb); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  vocab = { words: j.words, dim: j.dim, emb: new Float32Array(u8.buffer) };
  model = await CLIPVisionModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32', { quantized: true });
}
export function loadVision() { if (!ready) ready = init().catch((e) => { console.warn('vision unavailable', e); ready = null; throw e; }); return ready; }

const MEAN = [0.48145466, 0.4578275, 0.40821073], STD = [0.26862954, 0.26130258, 0.27577711];
const work = document.createElement('canvas'); work.width = work.height = 224;
const wg = work.getContext('2d', { willReadFrequently: true });

/** classify one crop (canvas + source rect). returns top matches [{word, p}] */
export async function nameCrop(canvas, sx, sy, sw, sh, top = 3) {
  await loadVision();
  wg.fillStyle = '#fff'; wg.fillRect(0, 0, 224, 224);
  const k = 200 / Math.max(sw, sh), dw = sw * k, dh = sh * k;
  wg.drawImage(canvas, sx, sy, sw, sh, (224 - dw) / 2, (224 - dh) / 2, dw, dh);
  const d = wg.getImageData(0, 0, 224, 224).data, N = 224 * 224, px = new Float32Array(3 * N);
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) px[c * N + i] = (d[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  const { image_embeds } = await model({ pixel_values: new Tensor('float32', px, [1, 3, 224, 224]) });
  const e = image_embeds.data; let n = 0; for (const x of e) n += x * x; n = Math.sqrt(n);
  const W = vocab.words.length, dim = vocab.dim, logits = new Float32Array(W);
  let mx = -1e9;
  for (let w = 0; w < W; w++) { let s = 0; for (let k2 = 0; k2 < dim; k2++) s += e[k2] * vocab.emb[w * dim + k2]; logits[w] = (s / n) * 100; if (logits[w] > mx) mx = logits[w]; }
  let z = 0; for (let w = 0; w < W; w++) { logits[w] = Math.exp(logits[w] - mx); z += logits[w]; }
  const arr = [...logits].map((v, i) => ({ i, word: vocab.words[i], p: v / z })).sort((a, b) => b.p - a.p);
  return arr.slice(0, top);
}

let vocabP;
/** the word list only (light) — used to spot vocabulary words printed on the page */
export function loadVocab() {
  if (!vocabP) vocabP = fetch('ai/vocab.json').then((r) => r.json()).then((j) => j.words).catch(() => []);
  return vocabP;
}
