// listen.js — lets the child speak: Android speech recogniser in the APK, Web Speech in Chrome/Edge.
import { settings } from './core.js';

const cap = () => window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.SpeechRecognition;
const WebSR = window.SpeechRecognition || window.webkitSpeechRecognition;

export async function canListen() {
  const n = cap();
  if (n) { try { return !!(await n.available()).available; } catch { return false; } }
  return !!WebSR;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let activeRec = null;
export let lastListenError = '';
function killRec() { if (activeRec) { const r = activeRec; activeRec = null; try { r.onresult = r.onerror = r.onend = null; r.abort(); } catch {} } }
/** resolves with an array of possible transcripts (may be empty). isMatch(transcripts) lets it stop the moment the right word is heard. */
export async function listenOnce(lang, isMatch) {
  const code = lang === 'ta' ? 'ta-IN' : 'en-IN'; lastListenError = '';
  const n = cap();
  if (n) {
    try {
      const perm = await n.requestPermissions(); if (perm.speechRecognition && perm.speechRecognition !== 'granted') { lastListenError = 'not-allowed'; return []; }
      try { await n.stop(); } catch {}
      const r = await n.start({ language: code, maxResults: 5, prompt: '', partialResults: false, popup: false });
      try { n.stop(); } catch {}
      return (r && r.matches) || [];
    } catch (e) { console.warn('listen', e); return []; }
  }
  if (!WebSR) return [];
  // the browser allows ONE recogniser at a time: a previous try that is still winding down made every later try fail ("I could not hear you") even when the child spoke correctly
  killRec(); await wait(300);
  for (let attempt = 0; attempt < 3; attempt++) {
    const out = await new Promise((resolve) => {
      const r = new WebSR(); activeRec = r; r.lang = code; r.maxAlternatives = 5; r.interimResults = true; r.continuous = false;
      let done = false, last = []; let tm;
      const fin = (v, err) => { if (done) return; done = true; clearTimeout(tm); try { r.onresult = r.onerror = r.onend = null; r.abort(); } catch {} if (activeRec === r) activeRec = null; resolve({ v, err }); };
      r.onresult = (e) => { const res = e.results[e.results.length - 1]; last = [...res].map((x) => x.transcript); if (isMatch && isMatch(last)) return fin(last); if (res.isFinal) fin(last); };
      r.onerror = (e) => fin(last, e.error); r.onend = () => fin(last);
      tm = setTimeout(() => fin(last), 9000);
      try { r.start(); } catch { fin([], 'start'); }
    });
    lastListenError = out.err || '';
    if (out.v.length || !['aborted', 'start', 'network', 'audio-capture'].includes(out.err)) return out.v;   // busy / not ready yet: wait a moment and try again, the child is not told "try again" for our own mistake
    await wait(600);
  }
  return [];
}

const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
const norm = (s) => (s || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}]/gu, '');
/** is any transcript close enough to the word? (kind to little voices) */
export function matchesWord(transcripts, word) {
  const w = norm(word); if (!w) return false;
  return transcripts.some((t) => {
    const x = norm(t); if (!x) return false;
    if (x.includes(w) || (x.length >= Math.ceil(w.length * 0.6) && w.includes(x))) return true;   // 'a' or 's' is not 'star'
    const sim = 1 - lev(x, w) / Math.max(x.length, w.length);
    return sim >= (w.length <= 5 ? 0.8 : 0.7);   // close enough for a little voice, but a different word (stir / ter for star) does not pass
  });
}

/* ---- did the child sing? Voice-activity check on the microphone (no words needed, any language, free, nothing is recorded or sent) ---- */
let mic = null;
export async function micOpen() {
  if (mic) return true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true } });
    const ctx = new (window.AudioContext || window.webkitAudioContext)(), src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
    an.fftSize = 1024; src.connect(an); mic = { stream, ctx, an, buf: new Float32Array(an.fftSize) };
    return true;
  } catch { return false; }
}
export function micClose() { if (!mic) return; try { mic.stream.getTracks().forEach((t) => t.stop()); mic.ctx.close(); } catch {} mic = null; }
const level = () => { mic.an.getFloatTimeDomainData(mic.buf); let s = 0; for (const v of mic.buf) s += v * v; return Math.sqrt(s / mic.buf.length); };
/** listens for `ms` milliseconds; resolves { heard, ms } where heard = the child made enough voice-like sound. cancel() ends it early. */
export function listenForSinging(ms, onLevel) {
  let stop = false; const cancel = () => { stop = true; };
  const p = (async () => {
    if (!mic) return { heard: false, ms: 0, noMic: true };
    if (mic.ctx.state === 'suspended') try { await mic.ctx.resume(); } catch {}
    const base = []; const t0 = performance.now(); let voiced = 0, frames = 0, run = 0, best = 0;
    while (!stop && performance.now() - t0 < ms) {
      await new Promise((r) => setTimeout(r, 50));
      if (!mic) break;   // the page was left and the microphone closed
      const v = level(), t = performance.now() - t0;
      if (t < 350) { base.push(v); continue; }
      const nb = base.length ? base.slice().sort((a, b) => a - b)[Math.floor(base.length / 2)] : 0.005, thr = Math.max(0.02, nb * 3);
      frames++; if (v > thr) { voiced++; run++; best = Math.max(best, run); } else run = 0;
      if (onLevel) onLevel(Math.min(1, v / (thr * 3)));
    }
    return { heard: voiced * 50 >= 500 && best * 50 >= 250 && voiced >= frames * 0.2, ms: voiced * 50 };
  })();
  p.cancel = cancel; return p;
}
