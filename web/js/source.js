// source.js — opens PDFs / pictures, renders pages, extracts text, optional OCR for pages with no text layer
import { store } from './core.js';

const pdfjs = window.pdfjsLib;
if (pdfjs) pdfjs.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js';

export async function openSource(book) {
  if (book.kind === 'img') return openImages(book);
  let data;
  if (book.url) data = await (await fetch(book.url)).arrayBuffer();
  else data = await book.blob.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  const cache = new Map();
  const getPage = async (i) => { if (!cache.has(i)) cache.set(i, pdf.getPage(i + 1)); return cache.get(i); };
  return {
    numPages: pdf.numPages,
    async render(i, targetW = 1000) {
      const page = await getPage(i);
      const v1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: targetW / v1.width });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: vp, background: '#ffffff' }).promise;
      return c;
    },
    async text(i) {
      const page = await getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      return tc.items.filter((it) => it.str && it.str.trim()).map((it) => {
        const m = pdfjs.Util.transform(vp.transform, it.transform);
        const fs = Math.hypot(m[2], m[3]);
        return { str: it.str.trim(), x: m[4] / vp.width, y: (m[5] - fs) / vp.height, w: it.width / vp.width, h: (fs * 1.2) / vp.height, fs: fs / vp.height };
      });
    },
    destroy() { try { pdf.destroy(); } catch {} },
  };
}

async function openImages(book) {
  const blobs = book.blobs;
  const bmps = new Map();
  const get = async (i) => { if (!bmps.has(i)) bmps.set(i, createImageBitmap(blobs[i])); return bmps.get(i); };
  return {
    numPages: blobs.length,
    async render(i, targetW = 1000) {
      const b = await get(i);
      const c = document.createElement('canvas'); c.width = targetW; c.height = Math.round((targetW * b.height) / b.width);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height);
      return c;
    },
    async text() { return []; },
    destroy() {},
  };
}

/* ---------- OCR (Tamil + English) — only for pages with no text layer, runs in the background ---------- */
let ocrWorkerP;
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); }); }
async function getWorker() {
  if (!ocrWorkerP) ocrWorkerP = (async () => {
    if (!window.Tesseract) await loadScript('vendor/ocr/tesseract.min.js');
    const base = new URL('vendor/ocr', document.baseURI).href;
    return window.Tesseract.createWorker('tam+eng', 1, { workerPath: base + '/worker.min.js', corePath: base, langPath: base, gzip: true, workerBlobURL: false });
  })();
  return ocrWorkerP;
}
export async function ocrPage(canvas, key) {
  const cached = key && (await store.get('ocr2:' + key));
  if (cached) return cached;
  try {
    const w = await getWorker();
    const { data } = await w.recognize(canvas);
    const W = canvas.width, H = canvas.height;
    const items = (data.words || [])
      .filter((x) => x.confidence >= 60 && x.text.trim().length >= 2)
      .map((x) => ({ str: x.text.trim(), x: x.bbox.x0 / W, y: x.bbox.y0 / H, w: (x.bbox.x1 - x.bbox.x0) / W, h: (x.bbox.y1 - x.bbox.y0) / H, fs: (x.bbox.y1 - x.bbox.y0) / H, conf: x.confidence }));
    const loose = (data.words || []).filter((x) => x.confidence >= 20 && x.text.trim().length >= 2).map((x) => ({ str: x.text.trim(), x: x.bbox.x0 / W, y: x.bbox.y0 / H, w: (x.bbox.x1 - x.bbox.x0) / W, h: (x.bbox.y1 - x.bbox.y0) / H, fs: (x.bbox.y1 - x.bbox.y0) / H }));
    const res = { text: data.text || '', items, loose };
    if (key) store.set('ocr2:' + key, res);
    return res;
  } catch (e) {
    console.warn('OCR unavailable', e);
    return { text: '', items: [] };
  }
}
