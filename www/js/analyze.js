// analyze.js — looks at a rendered page and works out what kind of activity it is.
// Everything is computed on-device from the page picture + text (no server, no paid AI).
import { isTamil } from './core.js';

const AW = 480; // analysis width

function smallCanvas(canvas) {
  const w = AW, h = Math.round((AW * canvas.height) / canvas.width);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.drawImage(canvas, 0, 0, w, h);
  return { c, g, w, h, data: g.getImageData(0, 0, w, h).data };
}

function dilate(mask, w, h, r) {
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let run = 0;
    for (let x = 0; x < w + r; x++) {
      if (x < w && mask[y * w + x]) run = 2 * r + 1;
      if (run > 0) { const xx = x - r; if (xx >= 0 && xx < w) tmp[y * w + xx] = 1; run--; }
    }
  }
  for (let x = 0; x < w; x++) {
    let run = 0;
    for (let y = 0; y < h + r; y++) {
      if (y < h && tmp[y * w + x]) run = 2 * r + 1;
      if (run > 0) { const yy = y - r; if (yy >= 0 && yy < h) out[yy * w + x] = 1; run--; }
    }
  }
  return out;
}

// label 4-connected components of `mask`; returns Int32Array labels (0 = none) and count
function label(mask, w, h) {
  const lab = new Int32Array(w * h); let n = 0; const st = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || lab[i]) continue;
    n++; let sp = 0; st[sp++] = i; lab[i] = n;
    while (sp) {
      const p = st[--sp], x = p % w, y = (p / w) | 0;
      if (x > 0 && mask[p - 1] && !lab[p - 1]) { lab[p - 1] = n; st[sp++] = p - 1; }
      if (x < w - 1 && mask[p + 1] && !lab[p + 1]) { lab[p + 1] = n; st[sp++] = p + 1; }
      if (y > 0 && mask[p - w] && !lab[p - w]) { lab[p - w] = n; st[sp++] = p - w; }
      if (y < h - 1 && mask[p + w] && !lab[p + w]) { lab[p + w] = n; st[sp++] = p + w; }
    }
  }
  return { lab, n };
}

export function thumbDiff(a, b) {
  let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}
export function silIoU(a, b) {
  let i = 0, u = 0; for (let k = 0; k < a.length; k++) { const x = a[k], y = b[k]; if (x & y) i++; if (x | y) u++; }
  return u ? i / u : 0;
}

export function analyzeVisual(canvas, textItems = []) {
  const { c, g, w, h, data } = smallCanvas(canvas);
  const N = w * h;
  const lum = new Uint8Array(N), chroma = new Uint8Array(N), ink = new Uint8Array(N);
  let colourful = 0;
  for (let i = 0; i < N; i++) {
    const r = data[i * 4], gg = data[i * 4 + 1], b = data[i * 4 + 2];
    const l = (r * 0.299 + gg * 0.587 + b * 0.114) | 0, ch = Math.max(r, gg, b) - Math.min(r, gg, b);
    lum[i] = l; chroma[i] = ch;
    if (l < 225 || ch > 35) ink[i] = 1;
    if (ch > 45) colourful++;
  }
  const colourFrac = colourful / N;

  /* ----- fillable white regions (for colouring progress) ----- */
  const white = new Uint8Array(N);
  for (let i = 0; i < N; i++) white[i] = lum[i] >= 170 ? 1 : 0;
  const { lab: regionMap, n: rn } = label(white, w, h);
  const area = new Int32Array(rn + 1);
  for (let i = 0; i < N; i++) if (regionMap[i]) area[regionMap[i]]++;
  const rb = Array.from({ length: rn + 1 }, () => ({ x0: w, y0: h, x1: -1, y1: -1 }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const id = regionMap[y * w + x]; if (!id) continue; const o = rb[id]; if (x < o.x0) o.x0 = x; if (x > o.x1) o.x1 = x; if (y < o.y0) o.y0 = y; if (y > o.y1) o.y1 = y; }
  const regions = [];
  for (let id = 1; id <= rn; id++) { const f = area[id] / N; if (f >= 0.0025 && f <= 0.55) regions.push({ id, frac: f, bb: rb[id] }); }
  // a region that sits entirely inside a bigger region's box is a "hole" (the inside of a D, A, O, 8 ...): the letter itself is what gets coloured
  for (const r of regions) r.inside = regions.some((o) => o !== r && o.frac > r.frac * 1.2 && o.bb.x0 <= r.bb.x0 + 1 && o.bb.y0 <= r.bb.y0 + 1 && o.bb.x1 >= r.bb.x1 - 1 && o.bb.y1 >= r.bb.y1 - 1);

  /* ----- picture objects ----- */
  const grown = dilate(ink, w, h, 2);
  const { lab, n } = label(grown, w, h);
  const bb = [];
  for (let i = 1; i <= n; i++) bb.push({ x0: w, y0: h, x1: 0, y1: 0, cnt: 0, ch: 0, lu: 0, inkCnt: 0 });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, l = lab[p]; if (!l) continue; const o = bb[l - 1];
    if (x < o.x0) o.x0 = x; if (x > o.x1) o.x1 = x; if (y < o.y0) o.y0 = y; if (y > o.y1) o.y1 = y;
    o.cnt++;
    if (ink[p]) { o.inkCnt++; o.ch += chroma[p]; o.lu += lum[p]; }
  }
  const textBoxes = textItems.map((t) => ({ x0: t.x * w, y0: t.y * h, x1: (t.x + t.w) * w, y1: (t.y + t.h) * h }));
  const objects = [];
  for (const o of bb) {
    const bw = o.x1 - o.x0 + 1, bh = o.y1 - o.y0 + 1;
    if (Math.min(bw, bh) < 0.03 * w || o.cnt < 0.0012 * N) continue;
    if (bw > 0.75 * w || bh > 0.55 * h) continue;
    if (bw / bh > 5 || bh / bw > 5) continue;
    // mostly text? skip
    let cover = 0;
    for (const tb of textBoxes) {
      const ix = Math.max(0, Math.min(o.x1, tb.x1) - Math.max(o.x0, tb.x0)), iy = Math.max(0, Math.min(o.y1, tb.y1) - Math.max(o.y0, tb.y0));
      cover += ix * iy;
    }
    if (cover > 0.55 * bw * bh) continue;
    const fill = o.inkCnt / (bw * bh);
    objects.push({ x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y1, bw, bh, fill, chroma: o.ch / Math.max(1, o.inkCnt), lum: o.lu / Math.max(1, o.inkCnt) });
  }
  // features: colour thumbnail + silhouette
  const th = document.createElement('canvas'); th.width = 24; th.height = 24; const tg = th.getContext('2d', { willReadFrequently: true });
  for (const o of objects) {
    tg.fillStyle = '#fff'; tg.fillRect(0, 0, 24, 24);
    tg.drawImage(c, o.x0, o.y0, o.bw, o.bh, 0, 0, 24, 24);
    const d = tg.getImageData(0, 0, 24, 24).data; const t = new Uint8Array(24 * 24 * 3);
    for (let i = 0, k = 0; i < d.length; i += 4) { t[k++] = d[i]; t[k++] = d[i + 1]; t[k++] = d[i + 2]; }
    o.thumb = t;
    const sil = new Uint8Array(32 * 32);
    for (let sy = 0; sy < 32; sy++) for (let sx = 0; sx < 32; sx++) {
      const px = Math.min(w - 1, o.x0 + Math.floor(((sx + 0.5) / 32) * o.bw)), py = Math.min(h - 1, o.y0 + Math.floor(((sy + 0.5) / 32) * o.bh));
      sil[sy * 32 + sx] = ink[py * w + px];
    }
    o.sil = sil;
    o.x = o.x0 / w; o.y = o.y0 / h; o.w = o.bw / w; o.h = o.bh / h; o.cx = o.x + o.w / 2; o.cy = o.y + o.h / 2;
  }
  objects.sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  objects.forEach((o, i) => (o.id = i));

  // rows
  const rows = [];
  const avgH = objects.length ? objects.reduce((s, o) => s + o.h, 0) / objects.length : 0.1;
  for (const o of [...objects].sort((a, b) => a.cy - b.cy)) {
    const r = rows.find((r) => Math.abs(r.cy - o.cy) < avgH * 0.6);
    if (r) { r.items.push(o); r.cy = r.items.reduce((s, q) => s + q.cy, 0) / r.items.length; } else rows.push({ cy: o.cy, items: [o] });
  }
  rows.forEach((r) => r.items.sort((a, b) => a.cx - b.cx));
  rows.forEach((r, i) => r.items.forEach((o) => (o.row = i)));

  return { w, h, colourFrac, regionMap, regW: w, regH: h, regions, objects, rows };
}

/* rows that contain two identical pictures */
export function findPairs(vis) {
  const pairs = [];
  vis.rows.forEach((row, ri) => {
    const it = row.items; if (it.length < 3) return;
    let best = null, second = 1e9;
    for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) {
      const d = thumbDiff(it[i].thumb, it[j].thumb);
      if (!best || d < best.d) { if (best) second = Math.min(second, best.d); best = { a: it[i], b: it[j], d }; } else second = Math.min(second, d);
    }
    if (best && best.d < 34 && best.d < second * 0.8) pairs.push({ row: ri, a: best.a.id, b: best.b.id });
  });
  return pairs;
}

/* match coloured pictures (left) to their shadows (right) */
export function findShadows(vis) {
  const left = vis.objects.filter((o) => o.cx < 0.5), right = vis.objects.filter((o) => o.cx >= 0.5);
  const cand = [];
  for (const l of left) for (const r of right) {
    const asp = Math.min(l.bw / l.bh, r.bw / r.bh) / Math.max(l.bw / l.bh, r.bw / r.bh);
    cand.push({ l, r, s: silIoU(l.sil, r.sil) * (0.5 + 0.5 * asp) });
  }
  cand.sort((a, b) => b.s - a.s);
  const usedL = new Set(), usedR = new Set(), out = [];
  for (const c of cand) { if (usedL.has(c.l.id) || usedR.has(c.r.id) || c.s < 0.25) continue; usedL.add(c.l.id); usedR.add(c.r.id); out.push({ a: c.l.id, b: c.r.id, score: c.s }); }
  return out;
}

export function classify(vis, items, ocrText = '', opts = {}) {
  if (opts.pending) return { mode: 'free', lang: 'en' };
  const text = (items.map((i) => i.str).join(' ') + ' ' + ocrText).toLowerCase();
  const taCount = (text.match(/[஀-௿]/g) || []).length;
  const lang = taCount >= 4 ? 'ta' : 'en';
  let mode;
  if (/odd one out/.test(text)) mode = 'odd';
  else if (/shadow/.test(text)) mode = 'shadow';
  else if (/same pair|find the same|exactly the same/.test(text)) mode = 'pair';
  else if (text.split(/\s+/).filter((w) => w.length > 1).length >= 28 && !/trace|tracing|dotted|write it|write on|colou?r|எழுது|எழுத்து|பயிற்சி/.test(text)) mode = 'read';
  else if (/what is missing|missing/.test(text)) mode = 'missing';
  else if (/colou?r(ing)?\b/.test(text)) mode = 'color';
  else if (/trace|tracing|dotted|write it|write on|எழுது|எழுத்து|பயிற்சி/.test(text)) mode = 'trace';
  else if (vis.objects.length >= 6 && vis.colourFrac > 0.06) mode = 'hunt';
  else if (vis.regions.length >= 1 && vis.colourFrac < 0.03) mode = 'color';
  else if (vis.objects.length >= 3) mode = 'hunt';
  else mode = vis.colourFrac < 0.03 ? 'color' : 'trace';
  return { mode, lang };
}

export { PROMPTS } from './phrases.js';
export const isTa = isTamil;
