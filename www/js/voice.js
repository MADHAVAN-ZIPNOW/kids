// voice.js — kid voiceover. Order: pre-recorded child-style neural clip (offline) -> online voice -> device voice.
// Girl: English 'Ana' (cartoon child voice) + Tamil neural voice pitched up. Boy: male neural voices pitched up.
import { settings, isTamil } from './core.js';

const synth = window.speechSynthesis;
let voices = [];
if (synth) { voices = synth.getVoices(); synth.onvoiceschanged = () => (voices = synth.getVoices()); }
const native = () => window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech;

const manifests = {}; // girl / boy -> { 'lang|text': file }
const loadManifest = (who) => (manifests[who] ||= fetch(`voice/${who}/manifest.json`).then((r) => r.json()).catch(() => ({})));
loadManifest('girl'); loadManifest('boy');

// browsers only allow sound after a touch: unlock it on the very first one
addEventListener('pointerdown', () => { try { const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='); a.play().catch(() => {}); } catch {} }, { once: true });

let token = 0, current = null;

function playUrl(url, my) {
  return new Promise((resolve, reject) => {
    if (my !== token) return resolve(true);
    const a = new Audio(url); current = a;
    let fin = false; const done = (ok) => { if (!fin) { fin = true; clearTimeout(guard); ok ? resolve(true) : reject(new Error('audio')); } };
    let guard = setTimeout(() => done(true), 12000);            // never get stuck waiting for a clip
    a.onloadedmetadata = () => { clearTimeout(guard); guard = setTimeout(() => done(true), ((a.duration || 5) / a.playbackRate) * 1000 + 1500); };
    a.onended = () => done(true);
    a.onerror = () => done(false);
    a.play().catch(() => done(false));
  });
}

function deviceSpeak(text, lang, my) {
  const girl = settings.voice === 'girl';
  const n = native();
  if (n) return n.speak({ text, lang: lang === 'ta' ? 'ta-IN' : 'en-IN', rate: 0.9, pitch: girl ? 1.5 : 1.15, volume: 1, category: 'ambient' }).catch(() => {});
  if (!synth) return Promise.resolve();
  return new Promise((resolve) => {
    if (my !== token) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    const list = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
    const v = list[0]; if (v) { u.voice = v; u.lang = v.lang; } else u.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
    u.pitch = girl ? 1.5 : 1.1; u.rate = 0.9;
    u.onend = u.onerror = () => resolve();
    synth.speak(u);
  });
}


/* ---- new sentences (rhyme lines, Claude's lessons) in the same child voice: fetched ahead of time so singing never waits ---- */
const speechCache = new Map();
const ttsBase = () => (localStorage.getItem('hp.updurl') || '').replace(/\/$/, '') || (location.port === '5190' ? '' : 'https://happy-pages-ua36.onrender.com');
export async function preloadSpeech(items, maxMs = 25000) {
  const who = settings.voice === 'boy' ? 'boy' : 'girl', todo = items.filter((i) => !speechCache.has(who + '|' + i.lang + '|' + i.text));
  const run = async () => { let k = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (k < todo.length) { const i = todo[k++]; try { const r = await fetch(`${ttsBase()}/api/tts?v=${who}&l=${i.lang}&q=${encodeURIComponent(i.text)}`); if (r.ok) speechCache.set(who + '|' + i.lang + '|' + i.text, URL.createObjectURL(await r.blob())); } catch {} } })); };
  await Promise.race([run(), new Promise((r) => setTimeout(r, maxMs))]);
}
/* ---- a little music-box tune under a rhyme line: notes = [[midiNote, beats], ...] ---- */
let actx = null, playing = [];
export function stopMelody() { playing.forEach((o) => { try { o.stop(); } catch {} }); playing = []; }
export function playMelody(notes, beat = 0.42) {
  return new Promise((res) => {
    if (!settings.sound) return res();
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();
      let t = actx.currentTime + 0.05;
      for (const [m, b] of notes) {
        const f = 440 * Math.pow(2, (m - 69) / 12), g = actx.createGain(), o = actx.createOscillator(), o2 = actx.createOscillator();
        o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + b * beat * 0.97);
        o.connect(g); o2.connect(g); g.connect(actx.destination); o.start(t); o2.start(t); o.stop(t + b * beat); o2.stop(t + b * beat); playing.push(o, o2); t += b * beat;
      }
      setTimeout(res, Math.max(0, (t - actx.currentTime) * 1000));
    } catch { res(); }
  });
}

async function say(text, lang, my) {
  const who = settings.voice === 'boy' ? 'boy' : 'girl';
  const id = (await loadManifest(who))[lang + '|' + text];
  if (id) { try { return await playUrl(`voice/${who}/${id}`, my); } catch {} }
  const cached = speechCache.get(who + '|' + lang + '|' + text);
  if (cached) { try { return await playUrl(cached, my); } catch {} }
  if (navigator.onLine !== false && text.length < 400) { // new sentences (Claude's lessons, rhyme lines): the same child voice, made by the Happy Pages server
    const base = (localStorage.getItem('hp.updurl') || '').replace(/\/$/, '') || (location.port === '5190' ? '' : 'https://happy-pages-ua36.onrender.com');
    try { return await playUrl(`${base}/api/tts?v=${who}&l=${lang}&q=${encodeURIComponent(text)}`, my); } catch {}
  }
  if (navigator.onLine !== false && text.length < 190) {
    try { return await playUrl(`https://translate.google.com/translate_tts?ie=UTF-8&tl=${lang}&client=tw-ob&q=${encodeURIComponent(text)}`, my); } catch {}
  }
  return deviceSpeak(text, lang, my);
}

export function stopSpeaking() {
  token++; try { stopMelody(); } catch {}
  try { synth && synth.cancel(); } catch {}
  if (current) { try { current.pause(); } catch {} current = null; }
  const n = native(); if (n) try { Promise.resolve(n.stop()).catch(() => {}); } catch {}
}

/** parts: array of strings or {text, lang}; spoken one after another */
export async function speakSeq(parts, defLang) {
  if (!settings.sound) return;
  stopSpeaking(); const my = token;
  for (const p of parts) {
    if (my !== token) return;
    const text = ((p.text ?? p) + '').replace(/\s+/g, ' ').trim(); if (!text) continue;
    const lang = p.lang || defLang || (isTamil(text) ? 'ta' : 'en');
    await say(text, lang, my);
    if (my === token && parts.length > 1) await new Promise((r) => setTimeout(r, 120));
  }
}
export const speak = (text, lang) => speakSeq([{ text, lang }]);
export const hasVoice = () => true;

/** speak the same message in the chosen teaching language(s). build(lang) -> parts */
export function langsFor(primary) { return settings.teach === 'both' ? [primary, primary === 'ta' ? 'en' : 'ta'] : [primary]; }
