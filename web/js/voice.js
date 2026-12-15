// voice.js — kid voiceover. Order: pre-recorded child-style neural clip (offline) -> online voice -> device voice.
// Girl: English 'Ana' (cartoon child voice) + Tamil neural voice pitched up. Boy: male neural voices pitched up.
import { settings, isTamil } from './core.js';

const synth = window.speechSynthesis;
let voices = [];
if (synth) { voices = synth.getVoices(); synth.onvoiceschanged = () => (voices = synth.getVoices()); }
const native = () => window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.TextToSpeech;

const manifests = {}; // girl / boy -> { 'lang|text': file }
const loadManifest = (who) => (manifests[who] ||= fetch(`voice/${who}/manifest.json`).then((r) => r.json()).catch(() => { delete manifests[who]; return {}; }));   // a failed load is retried next time, never cached
loadManifest('girl'); loadManifest('boy');

// browsers only allow sound after a touch: unlock it on the very first one
addEventListener('pointerdown', () => { try { const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='); a.play().catch(() => {}); } catch {} }, { once: true });

let token = 0, current = null;
const playingNow = new Set();   // every clip that is playing: there is only ever ONE voice at a time
const hushAll = () => { for (const o of playingNow) { try { o.pause(); } catch {} } playingNow.clear(); };

function playUrl(url, my) {
  return new Promise((resolve, reject) => {
    if (my !== token) return resolve(true);
    hushAll(); const a = new Audio(url); current = a; playingNow.add(a); if (fxRate !== 1) { a.preservesPitch = false; a.mozPreservesPitch = false; a.webkitPreservesPitch = false; a.playbackRate = fxRate; }
    let fin = false; const done = (ok) => { if (!fin) { fin = true; playingNow.delete(a); clearTimeout(guard); ok ? resolve(true) : reject(new Error('audio')); } };
    let guard = setTimeout(() => done(true), 12000);            // never get stuck waiting for a clip
    a.onloadedmetadata = () => { clearTimeout(guard); guard = setTimeout(() => done(true), ((a.duration || 5) / a.playbackRate) * 1000 + 1500); };
    a.onended = () => done(true);
    a.onerror = () => done(false);
    a.play().catch(() => done(false));
  });
}

const FEMALE = /female|woman|zira|susan|hazel|heera|aria|jenny|samantha|ana\b|priya|pallavi|swara|neerja|kalpana|sangeeta|veena|google.*(female)|natasha|sonia|libby/i;
const MALE = /\bmale\b|\bman\b|david|mark|ravi|hemant|prabhat|valluvar|guy|ryan|james|george|richard|christopher|rishi|sam\b|google.*(male)/i;
let voiceOver = null, fxRate = 1;
export const setStoryVoice = (who) => { voiceOver = who || null; };   // stories/rhymes can use their own voice (girl, boy, granny) and tone
export const setStoryRate = (r) => { fxRate = r || 1; };
const voiceNow = () => voiceOver || (settings.voice === 'boy' ? 'boy' : 'girl');
function pickDeviceVoice(lang, boy) {
  const list = voices.filter((v) => v.lang.toLowerCase().startsWith(lang));
  const gender = list.filter((v) => (boy ? MALE : FEMALE).test(v.name) && !(boy ? FEMALE : MALE).test(v.name));
  return gender[0] || null;                      // never guess the other gender: no match -> default voice with a pitch that suits the choice
}
function deviceSpeak(text, lang, my) {
  const boy = voiceNow() === 'boy', granny = voiceNow() === 'granny';
  const n = native();
  if (my !== token) return Promise.resolve();
  if (n) return n.speak({ text, lang: lang === 'ta' ? 'ta-IN' : 'en-IN', rate: 0.9, pitch: boy ? 0.75 : granny ? 0.9 : 1.5, volume: 1, category: 'ambient' }).catch(() => {});
  if (!synth) return Promise.resolve();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    const v = pickDeviceVoice(lang, boy); if (v) { u.voice = v; u.lang = v.lang; } else if (boy) return resolve();   // no male voice on this device: stay silent rather than speak in a woman's voice
    else u.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
    u.pitch = boy ? 0.7 : granny ? 0.9 : 1.5; u.rate = 0.9 * fxRate;
    u.onend = u.onerror = () => resolve();
    synth.speak(u);
  });
}


/* ---- new sentences (rhyme lines, Claude's lessons) in the same child voice: fetched ahead of time so singing never waits ---- */
const speechCache = new Map();
const ttsBase = () => (localStorage.getItem('hp.updurl') || '').replace(/\/$/, '') || (location.port === '5190' ? '' : 'https://happy-pages-emyq.onrender.com');
export async function preloadSpeech(items, maxMs = 25000) {
  const who = voiceNow(), man = await loadManifest(who).catch(() => ({})), todo = items.filter((i) => !speechCache.has(who + '|' + i.lang + '|' + i.text) && !man[i.lang + '|' + i.text]);   // lines already recorded in voice/<who>/ are never asked of the server
  const run = async () => { let k = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (k < todo.length) { const i = todo[k++]; try { const r = await fetch(`${ttsBase()}/api/tts?v=${who}&l=${i.lang}&q=${encodeURIComponent(i.text)}`); if (r.ok) speechCache.set(who + '|' + i.lang + '|' + i.text, URL.createObjectURL(await r.blob())); } catch {} } })); };
  await Promise.race([run(), new Promise((r) => setTimeout(r, maxMs))]);
}
/* ---- a rhyme line SUNG by the child voice (every word on a note of a tune), made by the server; falls back to speaking ---- */
const singCache = new Map();
const singKey = (who, lang, tune, text) => `${who}|${lang}|${tune}|${text}`;
export async function preloadSing(items, maxMs = 30000) {
  const who = voiceNow(), todo = items.filter((i) => !singCache.has(singKey(who, i.lang, i.tune, i.text)));
  const run = async () => { let k = 0; await Promise.all(Array.from({ length: 3 }, async () => { while (k < todo.length) { const i = todo[k++]; try { const r = await fetch(`${ttsBase()}/api/sing?n=6&v=${who}&l=${i.lang}&t=${i.tune}&q=${encodeURIComponent(i.text)}`); if (r.ok) singCache.set(singKey(who, i.lang, i.tune, i.text), URL.createObjectURL(await r.blob())); } catch {} } })); };
  await Promise.race([run(), new Promise((r) => setTimeout(r, maxMs))]);
}
/** sing one line; resolves true when the sung clip played, false when it had to fall back to plain speaking */
export async function singLine(text, lang, tune) {
  if (!settings.sound) return false;
  stopSpeaking(); const my = token, who = voiceNow(), k = singKey(who, lang, tune, text);
  let url = singCache.get(k);
  for (let a = 0; a < 2 && !url && navigator.onLine !== false; a++) { try { const r = await fetch(`${ttsBase()}/api/sing?n=6&v=${who}&l=${lang}&t=${tune}&q=${encodeURIComponent(text)}`); if (r.ok) { url = URL.createObjectURL(await r.blob()); singCache.set(k, url); } } catch {} }
  if (url) { try { await playUrl(url, my); return true; } catch {} }
  await say(text, lang, my); return false;
}
/* ---- a Tamil-style backing for the sung lines: tanpura-like drone, a thavil/dholak-like beat and veena-like plucks on the Mohanam scale. startBeat() returns a stop function ---- */
let beatOff = null;
export function stopBeat() { if (beatOff) { const f = beatOff; beatOff = null; f(); } }
export function startBeat(bpm = 60) {
  if (!settings.sound) return () => {};
  stopBeat();
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();
    const ac = actx, master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
    const beat = 60 / bpm, step = beat / 2; let next = ac.currentTime + 0.05, n = 0, dead = false; const nodes = [];
    const drone = (f) => { const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 520; g.gain.value = 0.035; o.connect(lp); lp.connect(g); g.connect(master); o.start(); nodes.push(o); };
    drone(146.8); drone(220); drone(293.7);                              // D, A, D: sa-pa-sa
    const thump = (t, f, vol) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f * 2, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.25); };
    const tick = (t, vol) => { const len = ac.sampleRate * 0.05, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len); const s = ac.createBufferSource(), hp = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; hp.type = 'highpass'; hp.frequency.value = 3200; g.gain.value = vol; s.connect(hp); hp.connect(g); g.connect(master); s.start(t); };
    const pluck = (t, midi, dur) => { const f = 440 * Math.pow(2, (midi - 69) / 12), o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2.01; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.08, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); o2.connect(g); g.connect(master); o.start(t); o2.start(t); o.stop(t + dur); o2.stop(t + dur); };
    const SC = [62, 64, 66, 69, 71, 74, 71, 69, 66, 64, 66, 69];          // D major pentatonic (Mohanam): a lilting phrase
    const BEAT = [1, 0, 0.55, 0, 0.9, 0, 0.55, 0.4], PL = [1, 0, 1, 1, 0, 1, 1, 0];
    const timer = setInterval(() => {
      if (dead) return;
      while (next < ac.currentTime + 0.4) { const k = n % 8;
        if (BEAT[k] > 0.8) thump(next, 95, 0.55); else if (BEAT[k] > 0.5) thump(next, 150, 0.22); if (k % 2 === 1 || k === 4) tick(next, 0.07);
        if (PL[k]) pluck(next, SC[(n >> 1) % SC.length] + (k === 7 ? 12 : 0), step * 1.8);
        next += step; n++; }
    }, 120);
    return (beatOff = () => { dead = true; clearInterval(timer); try { master.gain.setTargetAtTime(0, ac.currentTime, 0.08); } catch {} setTimeout(() => nodes.forEach((o) => { try { o.stop(); } catch {} }), 400); });
  } catch { return () => {}; }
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

async function say(text, lang, my, fresh) {
  const who = voiceNow(), live = () => my === token;       // one voice for the whole sentence, and nothing ever plays after it was stopped
  const id = fresh ? null : (await loadManifest(who))[lang + '|' + text];   // fresh = a live sentence made just now: never a stored clip
  if (!live()) return;
  if (id) { try { return await playUrl(`voice/${who}/${id}`, my); } catch { if (!live()) return; } }
  const cached = fresh ? null : speechCache.get(who + '|' + lang + '|' + text);
  if (cached) { try { return await playUrl(cached, my); } catch { if (!live()) return; } }
  if (navigator.onLine !== false && text.length < 400) { // new sentences (Claude's lessons, rhyme lines, reactions): the same child voice, made by the Happy Pages server
    const base = ttsBase();
    for (let a = 0; a < 3; a++) {
      if (!live()) return;
      try { return await playUrl(`${base}/api/tts?v=${who}&l=${lang}&q=${encodeURIComponent(text)}`, my); } catch { if (!live()) return; await new Promise((r) => setTimeout(r, 700)); }
    }
  }
  if (!live()) return;
  return deviceSpeak(text, lang, my);                       // (the old Google fallback was always a woman's voice, even for the boy: removed)
}

export function stopSpeaking() {
  token++; try { stopMelody(); } catch {}
  try { synth && synth.cancel(); } catch {}
  hushAll(); if (current) { try { current.pause(); } catch {} current = null; }
  const n = native(); if (n) try { Promise.resolve(n.stop()).catch(() => {}); } catch {}
}

/** parts: array of strings or {text, lang}; spoken one after another */
let speakingTok = 0;
export const isSpeaking = () => speakingTok !== 0 && speakingTok === token;
export async function speakSeq(parts, defLang, fresh) {
  if (!settings.sound) return;
  stopSpeaking(); const my = token; speakingTok = my;
  try { await runSeq(parts, defLang, my, fresh); } finally { if (speakingTok === my) speakingTok = 0; }
}
/** a short spoken reaction to what the child just did: never cuts off an instruction that is still being spoken */
export function react(parts, defLang) { if (!settings.sound || isSpeaking()) return Promise.resolve(false); return speakSeq(parts, defLang).then(() => true); }
/** speak a sentence that was written live (by Claude, from what the child just did): voiced fresh, never from a stored clip */
export function reactLive(parts, defLang) { if (!settings.sound || isSpeaking()) return Promise.resolve(false); return speakSeq(parts, defLang, true).then(() => true); }
async function runSeq(parts, defLang, my, fresh) {
  for (const p of parts) {
    if (my !== token) return;
    const text = ((p.text ?? p) + '').replace(/\s+/g, ' ').trim(); if (!text) continue;
    const lang = isTamil(text) ? 'ta' : 'en', ui = settings.ui === 'ta' ? 'ta' : 'en';   // the voice follows the text's own script
    if (lang !== ui && !(p && p.keep) && (text.split(' ').length > 1 || text.length > 12)) continue;   // one language for the whole app: a sentence in the other language is never spoken
    await say(text, lang, my, fresh);
    if (my === token && parts.length > 1) await new Promise((r) => setTimeout(r, 120));
  }
}
export const speak = (text, lang) => speakSeq([{ text, lang }]);
export const hasVoice = () => true;

/** speak the same message in the chosen teaching language(s). build(lang) -> parts */
export function langsFor(primary) { return [primary]; }   // one language only (the one chosen in Settings)
