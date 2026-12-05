// listen.js — lets the child speak: Android speech recogniser in the APK, Web Speech in Chrome/Edge.
import { settings } from './core.js';

const cap = () => window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.SpeechRecognition;
const WebSR = window.SpeechRecognition || window.webkitSpeechRecognition;

export async function canListen() {
  const n = cap();
  if (n) { try { return !!(await n.available()).available; } catch { return false; } }
  return !!WebSR;
}

/** resolves with an array of possible transcripts (may be empty) */
export async function listenOnce(lang) {
  const code = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const n = cap();
  if (n) {
    try {
      const perm = await n.requestPermissions(); if (perm.speechRecognition && perm.speechRecognition !== 'granted') return [];
      const r = await n.start({ language: code, maxResults: 5, prompt: '', partialResults: false, popup: false });
      try { n.stop(); } catch {}
      return (r && r.matches) || [];
    } catch (e) { console.warn('listen', e); return []; }
  }
  if (!WebSR) return [];
  return new Promise((resolve) => {
    const r = new WebSR(); r.lang = code; r.maxAlternatives = 5; r.interimResults = false; r.continuous = false;
    let done = false; const fin = (v) => { if (!done) { done = true; try { r.stop(); } catch {} resolve(v); } };
    r.onresult = (e) => fin([...e.results[0]].map((x) => x.transcript));
    r.onerror = () => fin([]); r.onend = () => fin([]);
    setTimeout(() => fin([]), 8000);
    try { r.start(); } catch { fin([]); }
  });
}

const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
const norm = (s) => (s || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}]/gu, '');
/** is any transcript close enough to the word? (kind to little voices) */
export function matchesWord(transcripts, word) {
  const w = norm(word); if (!w) return false;
  return transcripts.some((t) => {
    const x = norm(t); if (!x) return false;
    if (x.includes(w) || w.includes(x)) return true;
    const sim = 1 - lev(x, w) / Math.max(x.length, w.length);
    return sim >= (w.length <= 4 ? 0.6 : 0.62);
  });
}
