// activities.js — the Activity Library: real, playable games for LKG / UKG / 1st / 2nd.
// Content lives in data/activities.json (categories, activities, word and letter pools): add or change content there, not here.
// Engines in this file: "mc" (multiple choice, with a question generator per game) and "memory" (flip-card pairs).
import { h, store, settings, saveSettings, sleep, rnd } from './core.js';
import { icon } from './icons.js';
import { piece, avatar, pieceURL } from './art.js';
import { sfx, confetti, chip } from './fx.js';
import { ENGINES, rot } from './games2.js';
import { actIcon, THING3D } from './icons3d.js';
import { speak, speakSeq, stopSpeaking, setStoryVoice, setStoryRate, preloadSpeech } from './voice.js';

let DATA = null;
const loadData = async () => DATA || (DATA = await (await fetch('data/activities.json', { cache: 'no-cache' })).json());
let STORIES = null;
const loadStories = async () => STORIES || (STORIES = (await (await fetch('data/stories.json', { cache: 'no-cache' })).json()).stories);
const ui = () => (settings.ui === 'ta' ? 'ta' : 'en');
const L = (o) => (o && (o[ui()] || o.en)) || '';
const cls = () => settings.cls || 'lkg';
const clsIdx = () => Math.max(0, ['lkg', 'ukg', 'c1', 'c2'].indexOf(cls()));
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const DECKS = new Map();   // the shuffle goes on across rounds, so a new round does not start with the same things again
const deck = (arr) => { const key = JSON.stringify(arr); let st = DECKS.get(key); if (!st) { st = { q: [], last: null }; DECKS.set(key, st); } return () => { if (!st.q.length) { st.q = shuffle(arr); if (arr.length > 1 && JSON.stringify(st.q[st.q.length - 1]) === st.last) st.q.unshift(st.q.pop()); } const x = st.q.pop(); st.last = JSON.stringify(x); return x; }; };   // every item once before any repeats
/* a round never asks the same question twice, and avoids what was asked in the last rounds (remembered on this device) */
const sigOf = (q) => { const s = JSON.stringify([q.show, q.ask && q.ask.en, q.opts.filter((o) => o.ok).map((o) => o.d)]); let x = 5381; for (let i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0; return x.toString(36); };
const keysOf = (q) => { const sh = q.show || {}; const tk = sh.things ? sh.things[0] : sh.paint ? sh.paint[0] : sh.photo ? sh.photo.k : sh.model ? sh.model.file : sh.shape ? sh.shape : sh.seq || sh.clock ? JSON.stringify(sh) : sh.text != null ? sh.text : JSON.stringify(sh); return [JSON.stringify(q.opts.filter((o) => o.ok).map((o) => (o.d && o.d.shape) || o.d)), tk, sh.color || null]; };
function freshRound(id, make, n = 8) {
  const hk = 'hp_seen_' + id; let hist = []; try { hist = JSON.parse(localStorage.getItem(hk) || '[]'); } catch { /* private mode */ }
  const old = new Set(hist), seen = new Set(), cand = [], ans = new Set(), thg = new Set(), cols = new Set(), out = [], used = new Set();
  const take = (s, q) => { if (!used.has(s)) { used.add(s); out.push([s, q]); } };
  for (let t = 0; t < 40 && out.length < n; t++) for (const q of make()) {
    const s = sigOf(q); if (seen.has(s)) continue; seen.add(s); cand.push([s, q]); if (old.has(s)) continue;
    const [ak, tk, ck] = keysOf(q); if (ans.has(ak) || thg.has(tk) || (ck && cols.has(ck))) continue; ans.add(ak); thg.add(tk); if (ck) cols.add(ck); take(s, q); if (out.length >= n) break;   // best: new answer AND new picture, never asked lately
  }
  for (const [s, q] of cand) { if (out.length >= n) break; if (used.has(s)) continue; const [ak, tk, ck] = keysOf(q); if (ans.has(ak) || thg.has(tk) || (ck && cols.has(ck))) continue; ans.add(ak); thg.add(tk); if (ck) cols.add(ck); take(s, q); }   // then: still all different, even if asked a while ago
  for (const [s, q] of cand) { if (out.length >= n) break; const ak = keysOf(q)[0]; if (!old.has(s) && !ans.has(ak)) { ans.add(ak); take(s, q); } }   // then: a new answer
  for (const [s, q] of cand) { if (out.length >= n) break; const tk = keysOf(q)[1]; if (!old.has(s) && !thg.has(tk)) { thg.add(tk); take(s, q); } }   // then: a new picture even if the answer repeats
  for (const [s, q] of cand) if (out.length < n && !old.has(s)) take(s, q);   // then: at least a new question
  for (const [s, q] of cand) if (out.length < n) take(s, q);                    // small question sets only: reuse the oldest
  if (!out.length) for (const q of make()) out.push([sigOf(q), q]);   // never an empty round; a short round is better than a repeated question
  try { localStorage.setItem(hk, JSON.stringify([...hist.filter((s) => !used.has(s)), ...out.map((x) => x[0])].slice(-120))); } catch { /* ignore */ }
  return out.map((x) => x[1]);
}
const keyName = (P, k) => { const x = (P.pictures || []).find((q) => q.k === k) || P.things[k] || P.paintThings[k]; return x ? nm(x) : k; };
const others = (pool, not, n) => pick(pool.filter((x) => x !== not), n);

const T = {
  en: { title: "Let's Learn & Play!", sub: 'Choose an activity and have fun learning.', cls: 'Class', back: 'Back', again: 'Try Again', next: 'Next Activity', all: 'Back to Shelf', start: "Let's Play!", listen: 'Listen to the story', replay: 'Hear again', pause: 'Pause', resume: 'Play', prev: 'Back', nxt: 'Next', qtime: 'Now a few questions!', qhint: 'Think about the story.', hint: 'Hint', hear: 'Hear it', games: 'activities', done: 'Wonderful Work!', right: 'Correct', of: 'of', time: 'Time', tries: 'Tries', pairs: 'Fantastic! You found all the pairs!', none: 'More activities are coming soon!', sound: 'Sound', question: 'Question', level: 'Level' },
  ta: { title: 'கற்போம் விளையாடுவோம்!', sub: 'ஒரு செயலைத் தேர்ந்தெடுத்து மகிழ்ச்சியாகக் கற்போம்.', cls: 'வகுப்பு', back: 'பின்', again: 'மீண்டும்', next: 'அடுத்த செயல்', all: 'அலமாரிக்குத் திரும்பு', start: 'விளையாடுவோம்!', listen: 'கதை கேள்', replay: 'மீண்டும் கேள்', pause: 'நிறுத்து', resume: 'தொடங்கு', prev: 'பின்', nxt: 'அடுத்து', qtime: 'இப்போது சில கேள்விகள்!', qhint: 'கதையை நினைத்துப் பார்.', hint: 'குறிப்பு', hear: 'கேள்', games: 'செயல்கள்', done: 'அருமையான வேலை!', right: 'சரி', of: '/', time: 'நேரம்', tries: 'முயற்சிகள்', pairs: 'அருமை! எல்லா ஜோடிகளையும் கண்டுபிடித்தாய்!', none: 'மேலும் செயல்கள் விரைவில் வரும்!', sound: 'ஒலி', question: 'கேள்வி', level: 'நிலை' },
};
const t = (k) => T[ui()][k];
const GOOD = { en: ['Wonderful!', 'Super job!', 'You got it!', 'Excellent work!'], ta: ['அருமை!', 'மிகவும் நன்று!', 'சபாஷ்!', 'சூப்பர்!'] };
const TRY = { en: ['Try again!', 'Almost there!', "Let's try once more!"], ta: ['மீண்டும் முயற்சி செய்!', 'கிட்டத்தட்ட வந்துவிட்டாய்!', 'இன்னொரு முறை பார்க்கலாம்!'] };

/* ---------- progress ---------- */
const pkey = (id) => `act:${id}:${cls()}`;
const getP = async (id) => (await store.get(pkey(id))) || { plays: 0, best: 0, score: 0 };
async function saveP(id, stars, score) {
  const p = await getP(id); p.plays++; p.best = Math.max(p.best, stars); p.score = Math.max(p.score, score); p.last = Date.now(); await store.set(pkey(id), p);
  const log = (await store.get('actlog')) || { done: 0, days: {} }; log.done++; const d = new Date().toISOString().slice(0, 10); log.days[d] = (log.days[d] || 0) + 1; await store.set('actlog', log);
}

/* ---------- pictures: the app's own drawn pieces, plain shapes, text ---------- */
function shapeSvg(kind, color, size = 64) {
  const d = document.createElement('span'); d.className = 'a-shape';
  const body = kind === 'circle' ? '<circle cx="50" cy="50" r="40"/>' : kind === 'square' ? '<rect x="12" y="12" width="76" height="76" rx="8"/>' : kind === 'triangle' ? '<path d="M50 10 L92 88 H8 Z" stroke-linejoin="round"/>' : kind === 'rectangle' ? '<rect x="6" y="24" width="88" height="52" rx="6"/>' : kind === 'oval' ? '<ellipse cx="50" cy="50" rx="44" ry="30"/>' : kind === 'hexagon' ? '<path d="M27 10 H73 L96 50 L73 90 H27 L4 50 Z" stroke-linejoin="round"/>' : kind === 'pentagon' ? '<path d="M50 6 L94 38 L77 90 H23 L6 38 Z" stroke-linejoin="round"/>' : kind === 'octagon' ? '<path d="M32 6 H68 L94 32 V68 L68 94 H32 L6 68 V32 Z" stroke-linejoin="round"/>' : kind === 'trapezoid' ? '<path d="M28 18 H72 L96 82 H4 Z" stroke-linejoin="round"/>' : kind === 'semicircle' ? '<path d="M6 70 A44 44 0 0 1 94 70 Z" stroke-linejoin="round"/>' : kind === 'crescent' ? '<path d="M60 8 A42 42 0 1 0 92 64 A32 32 0 0 1 60 8 Z" stroke-linejoin="round"/>' : kind === 'cross' ? '<path d="M36 6 H64 V36 H94 V64 H64 V94 H36 V64 H6 V36 H36 Z" stroke-linejoin="round"/>' : kind === 'arrow' ? '<path d="M6 38 H54 V14 L94 50 L54 86 V62 H6 Z" stroke-linejoin="round"/>' : kind === 'diamond' ? '<path d="M50 6 L92 50 L50 94 L8 50 Z" stroke-linejoin="round"/>' : kind === 'heart' ? '<path d="M50 90 C8 58 6 24 28 16 C40 12 48 20 50 28 C52 20 60 12 72 16 C94 24 92 58 50 90 Z" stroke-linejoin="round"/>' : '<path d="M50 6 L62 38 L96 38 L68 58 L78 92 L50 72 L22 92 L32 58 L4 38 L38 38 Z" stroke-linejoin="round"/>';
  d.innerHTML = `<svg viewBox="0 0 100 100" width="${size}" height="${size}" fill="${color}" stroke="#0003" stroke-width="3">${body}</svg>`; return d;
}
const PHMAP = { duck: 'duck', elephant: 'elephant', lion: 'lion', rabbit: 'rabbit', tortoise: 'turtle', bird: 'parrot' };   // drawn animal -> real photo
function artNode(name) {
  if (PHMAP[name] && DATA.pools.animalPhotos) name = 'ph:' + PHMAP[name];
  if (name && name.startsWith('ph:')) { const x = DATA.pools.animalPhotos.find((q) => q.k === name.slice(3)); const d = document.createElement('span'); d.className = 'a-art a-ph'; d.innerHTML = `<img src="${x.img}" alt="">`; return d; }
  if (THING3D.has(name)) { const d = document.createElement('span'); d.className = 'a-art a-3di'; d.innerHTML = `<img src="art/3di/${name}.png" alt="" draggable="false">`; return d; }
  const th = DATA.pools.things && DATA.pools.things[name];
  if (th) { const d = document.createElement('span'); d.className = 'a-art'; d.innerHTML = '<svg viewBox="0 0 100 100">' + th.svg + '</svg>'; return d; }
  const pt = DATA.pools.paintThings && DATA.pools.paintThings[name];
  if (pt) { const d = document.createElement('span'); d.className = 'a-art'; d.innerHTML = '<svg viewBox="0 0 100 100">' + pt.svg.split('{c}').join(DATA.pools.paintDefault[name] || '#3b82f6') + '</svg>'; return d; }
  return piece(name);
}
function things(name, n, small, scale, box) {
  const el = h('div', { class: 'a-things' + (small ? ' small' : '') + (box ? ' grp' : ''), style: scale ? '--sc:' + scale : '' });
  for (let i = 0; i < n; i++) el.append(artNode(name));
  return el;
}
function render(d) {   // d: string | {text,big} | {things:[name,n]} | {shape,color} | {seq:[...]} | {blank:true}
  if (d == null) return document.createTextNode('');
  if (typeof d === 'string' || typeof d === 'number') return h('span', { class: 'a-text' }, String(d));
  if (d.model) { const mv = document.createElement('model-viewer'); for (const [k, v] of Object.entries({ src: d.model.file, autoplay: '', 'camera-controls': '', 'auto-rotate': '', 'shadow-intensity': '1', 'interaction-prompt': 'none', 'touch-action': 'pan-y', 'camera-orbit': '30deg 75deg auto' })) mv.setAttribute(k, v); mv.className = 'a-3d'; return h('figure', { class: 'a-photo' }, mv, h('figcaption', {}, '3D model: ' + d.model.credit)); }
  if (d.pho) { const x = d.pho; return h('span', { class: 'a-pho', style: `--sc:${d.scale || 1}` }, h('img', { src: x.img, alt: '' })); }
  if (d.photo) return h('figure', { class: 'a-photo' }, h('img', { class: 'p3d', src: d.photo.img, alt: '' }));
  if (d.things) return things(d.things[0], d.things[1], d.small, d.scale, d.box);
  if (d.paint) { const th = DATA.pools.paintThings[d.paint[0]], e = document.createElement('span'); e.className = 'a-art'; e.innerHTML = '<svg viewBox="0 0 100 100">' + th.svg.split('{c}').join(d.paint[1]) + '</svg>'; return e; }
  if (d.clock) return clockSvg(d.clock[0], d.clock[1], d.size || 150);
  if (d.shape) return shapeSvg(d.shape, d.color || '#3b82f6', d.size || 64);
  if (d.shadow) { const e = artNode(d.shadow); e.classList.add('a-shadow'); return e; }
  if (d.blank) return h('span', { class: 'a-blank' }, '?');
  if (d.seq) return h('div', { class: 'a-seq' }, d.seq.map((x) => render(x)));
  if (d.text != null && /_/.test(String(d.text)) && d.gap) { const parts = String(d.text).split(/(_+)/); return h('span', { class: 'a-text ' + (d.cls || '') }, ...parts.map((x) => (/^_+$/.test(x) ? h('span', { class: 'a-gap' }, x.length > 2 ? '\u2009' : '_') : x))); }
  if (d.text != null) return h('span', { class: 'a-text ' + (d.cls || '') }, d.text);
  return document.createTextNode('');
}

/* ---------- question generators (class-based difficulty: the questions themselves change, not just the label) ---------- */
const G = {
  letterMatch(P, ci) {
    const A = P.alphabet.split('');
    return Array.from({ length: 8 }, () => {
      if (ci === 0) { const a = rnd(A); return { show: { text: a, cls: 'huge' }, say: a, ask: { en: 'Find the same letter.', ta: 'அதே எழுத்தைக் கண்டுபிடி.' }, opts: shuffle([a, ...others(A, a, 3)]).map((x) => ({ d: { text: x, cls: 'big' }, ok: x === a })), hint: { en: 'Look for the letter that looks exactly the same.', ta: 'ஒரே மாதிரி இருக்கும் எழுத்தைப் பார்.' } }; }
      if (ci === 1) { const a = rnd(A), lo = a.toLowerCase(); return { show: { text: a, cls: 'huge' }, say: a, ask: { en: 'Find the small letter.', ta: 'சிறிய எழுத்தைக் கண்டுபிடி.' }, opts: shuffle([lo, ...others(A, a, 3).map((x) => x.toLowerCase())]).map((x) => ({ d: { text: x, cls: 'big' }, ok: x === lo })), hint: { en: `The small letter of ${a} is a little different.`, ta: 'சிறிய எழுத்து சற்று வேறுபடும்.' } }; }
      const [w, l] = rnd(P.startWords);
      if (ci === 2) return { show: { text: w, cls: 'word' }, say: w, ask: { en: 'Which letter does this word start with?', ta: 'இந்த சொல் எந்த எழுத்தில் தொடங்குகிறது?' }, opts: shuffle([l, ...others(A, l, 3)]).map((x) => ({ d: { text: x, cls: 'big' }, ok: x === l })), hint: { en: 'Say the word slowly. Listen to the first sound.', ta: 'சொல்லை மெதுவாகச் சொல். முதல் ஒலியைக் கேள்.' } };
      return { show: { text: w, cls: 'word' }, say: w, ask: { en: 'Pick the first letter of the word.', ta: 'சொல்லின் முதல் எழுத்தைத் தேர்ந்தெடு.' }, opts: shuffle([l.toLowerCase(), ...others(A, l, 5).map((x) => x.toLowerCase())]).map((x) => ({ d: { text: x, cls: 'big' }, ok: x === l.toLowerCase() })), hint: { en: 'Look at the first letter of the word.', ta: 'சொல்லின் முதல் எழுத்தைப் பார்.' } };
    });
  },
  count(P, ci) {
    const T = P.countThings, td = deck(T);
    return Array.from({ length: 8 }, () => {
      const th = td();
      if (ci <= 1) {
        const max = ci === 0 ? 10 : 20, n = ri(1, max), opt = new Set([n]); while (opt.size < 4) { const c = Math.max(1, n + ri(-3, 3)); opt.add(c); }
        return { show: { things: [th, n], small: n > 10 }, say: '', ask: { en: `How many can you see?`, ta: 'எத்தனை இருக்கின்றன?' }, opts: shuffle([...opt]).map((x) => ({ d: { text: String(x), cls: 'big' }, ok: x === n })), hint: { en: 'Touch each one and count slowly: one, two, three…', ta: 'ஒவ்வொன்றாகத் தொட்டு எண்ணு: ஒன்று, இரண்டு, மூன்று…' } };
      }
      if (ci === 2) {
        const a = ri(2, 9); let b = ri(2, 9); if (b === a) b = a + 1; const t2 = rnd(T.filter((x) => x !== th));
        return { show: { text: '' }, say: '', ask: { en: 'Which group has MORE?', ta: 'எந்தக் குழுவில் அதிகம் உள்ளது?' }, opts: shuffle([{ n: a, th }, { n: b, th: t2 }]).map((g) => ({ d: { things: [g.th, g.n], small: true }, ok: g.n === Math.max(a, b), card: true })), hint: { en: 'Count both groups. The bigger number is MORE.', ta: 'இரண்டு குழுக்களையும் எண்ணு. பெரிய எண் அதிகம்.' } };
      }
      const a = ri(3, 12), b = ri(2, 8), name = rnd(['Ravi', 'Meena', 'Anu', 'Kumar']), sum = a + b, opt = new Set([sum]); while (opt.size < 4) opt.add(Math.max(1, sum + ri(-3, 3)));
      return { show: { text: ui() === 'ta' ? `${name}க்கு ${a} ${th === 'star' ? 'நட்சத்திரங்கள்' : 'பொருட்கள்'} உள்ளன. மேலும் ${b} கிடைத்தன.` : `${name} has ${a} ${th}s. Then ${name} gets ${b} more.`, cls: 'sentence' }, say: '', ask: { en: 'How many are there now?', ta: 'இப்போது மொத்தம் எத்தனை?' }, opts: shuffle([...opt]).map((x) => ({ d: { text: String(x), cls: 'big' }, ok: x === sum })), hint: { en: `Start at ${a} and count ${b} more.`, ta: `${a} இலிருந்து ${b} மேலும் எண்ணு.` } };
    });
  },
  missingLetter(P, ci) {
    const A = P.alphabet.split('');
    return Array.from({ length: 8 }, () => {
      if (ci === 0) { const s = ri(0, 20), seq = A.slice(s, s + 5), m = ri(1, 3), a = seq[m]; const shown = seq.map((x, i) => (i === m ? '_' : x)).join(' '); return { show: { text: shown, cls: 'word', gap: true }, say: '', ask: { en: 'Which letter is missing?', ta: 'விடுபட்ட எழுத்து எது?' }, opts: shuffle([a, ...others(A, a, 3)]).map((x) => ({ d: { text: x, cls: 'big' }, ok: x === a })), hint: { en: 'Say the alphabet song: A, B, C…', ta: 'அகர வரிசையை வரிசையாகச் சொல்.' } }; }
      if (ci === 3) { const q = rnd(P.sentences); return { show: { text: q.s, cls: 'sentence', gap: true }, say: '', ask: { en: 'Choose the word that fits.', ta: 'பொருத்தமான சொல்லைத் தேர்ந்தெடு.' }, opts: shuffle(q.o).map((x) => ({ d: { text: x, cls: 'mid' }, ok: x === q.a })), hint: { en: 'Read the whole sentence. Which word makes sense?', ta: 'முழு வாக்கியத்தையும் படி. எந்தச் சொல் பொருந்தும்?' } }; }
      const w = rnd(ci === 1 ? P.words3 : P.words5).toUpperCase(), m = ri(0, w.length - 1), a = w[m];
      return { show: { text: w.split('').map((c, i) => (i === m ? '_' : c)).join(' '), cls: 'word', gap: true }, say: '', ask: { en: 'Complete the word.', ta: 'சொல்லை முடி.' }, opts: shuffle([a, ...others(A, a, 3)]).map((x) => ({ d: { text: x, cls: 'big' }, ok: x === a })), hint: { en: 'Say the word slowly. Which sound is missing?', ta: 'சொல்லை மெதுவாகச் சொல். எந்த ஒலி இல்லை?' }, reveal: w };
    });
  },
  tamilLetters(P, ci) {
    return Array.from({ length: 8 }, () => {
      if (ci === 0) { const a = rnd(P.vowels); return { show: { text: a, cls: 'huge ta' }, say: a, lang: 'ta', ask: { en: 'Choose the same letter.', ta: 'சரியான எழுத்தைத் தேர்ந்தெடு.' }, opts: shuffle([a, ...others(P.vowels, a, 3)]).map((x) => ({ d: { text: x, cls: 'big ta' }, ok: x === a })), hint: { en: 'Look at the shape of the letter carefully.', ta: 'எழுத்தின் வடிவத்தை உற்றுப் பார்.' } }; }
      if (ci === 1) { const a = rnd(P.consonants); return { show: { text: a, cls: 'huge ta' }, say: a, lang: 'ta', ask: { en: 'Choose the same letter.', ta: 'சரியான எழுத்தைத் தேர்ந்தெடு.' }, opts: shuffle([a, ...others(P.consonants, a, 3)]).map((x) => ({ d: { text: x, cls: 'big ta' }, ok: x === a })), hint: { en: 'Look at the shape of the letter carefully.', ta: 'எழுத்தின் வடிவத்தை உற்றுப் பார்.' } }; }
      if (ci === 2) { const b = rnd(P.comboBases), vi = ri(0, 11), v = P.vowelSigns[vi], a = b + v, vow = P.vowels[vi]; const pool = P.vowelSigns.map((s) => b + s); return { show: { text: `${b}் + ${vow} = ?`, cls: 'word ta' }, say: '', ask: { en: 'Which letter is made?', ta: 'எந்த எழுத்து உருவாகிறது?' }, opts: shuffle([a, ...others(pool, a, 3)]).map((x) => ({ d: { text: x, cls: 'big ta' }, ok: x === a })), hint: { en: 'Join the consonant with the vowel sound.', ta: 'மெய்யெழுத்தையும் உயிரெழுத்தையும் சேர்.' } }; }
      const [w, en] = rnd(P.tamilWords); return { show: { text: en, cls: 'word' }, say: en, lang: 'en', ask: { en: 'Which Tamil word is this?', ta: 'இது எந்தத் தமிழ்ச் சொல்?' }, opts: shuffle([w, ...others(P.tamilWords.map((x) => x[0]), w, 3)]).map((x) => ({ d: { text: x, cls: 'mid ta' }, ok: x === w })), hint: { en: 'Tap "Hear it" to listen to the Tamil words.', ta: 'சொல்லைக் கேட்க "கேள்" தொடு.' } };
    });
  },
  pattern(P, ci) {
    const C = P.patternColors, S = P.patternShapes;
    return Array.from({ length: 8 }, () => {
      let seq, ans, wrong;
      if (ci === 0) { const [a, b, c] = pick(C, 3); const ab = Math.random() < 0.5; seq = ab ? [a, b, a, b, a] : [a, b, c, a, b]; ans = ab ? b : c; const mk = (x) => ({ shape: 'circle', color: x }); return build(seq.map(mk), mk(ans), shuffle([ans, ...others(C, ans, 2)]).map(mk), (x) => x.color); }
      if (ci === 1) { const [a, b] = pick(S, 2), col = rnd(C), aab = Math.random() < 0.5; seq = aab ? [a, a, b, a, a] : [a, b, a, b, a]; ans = aab ? b : b; const mk = (x) => ({ shape: x, color: col }); return build(seq.map(mk), mk(ans), shuffle([ans, ...others(S, ans, 2)]).map(mk), (x) => x.shape); }
      if (ci === 2) { const step = rnd([1, 2, 5, 10]), s = ri(1, 6) * (step === 10 ? 1 : 1), arr = [0, 1, 2, 3, 4].map((i) => s + i * step), a = arr[4]; const opt = new Set([a]); while (opt.size < 4) opt.add(a + rnd([-2, -1, 1, 2, step, -step])); return { show: { seq: [...arr.slice(0, 4).map((x) => ({ text: String(x), cls: 'big' })), { blank: true }] }, say: '', ask: { en: 'What number comes next?', ta: 'அடுத்த எண் என்ன?' }, opts: shuffle([...opt]).map((x) => ({ d: { text: String(x), cls: 'big' }, ok: x === a })), hint: { en: `Each number goes up by ${step}.`, ta: `ஒவ்வொரு எண்ணும் ${step} கூடுகிறது.` } }; }
      const [a, b, c] = pick(S, 3), [x, y, z] = pick(C, 3), full = [{ shape: a, color: x }, { shape: b, color: y }, { shape: c, color: z }]; seq = [...full, ...full.slice(0, 2)]; ans = full[2]; const wr = [{ shape: a, color: z }, { shape: c, color: x }, { shape: b, color: x }].filter((w) => !(w.shape === ans.shape && w.color === ans.color));
      return { show: { seq: [...seq.map((q) => ({ shape: q.shape, color: q.color })), { blank: true }] }, say: '', ask: { en: 'What comes next?', ta: 'அடுத்தது என்ன?' }, opts: shuffle([ans, ...wr.slice(0, 2)]).map((q) => ({ d: { shape: q.shape, color: q.color }, ok: q === ans, card: true })), hint: { en: 'The pattern repeats: 1, 2, 3, 1, 2, …', ta: 'வரிசை மீண்டும் மீண்டும் வருகிறது.' } };
      function build(seqD, ansD, optsD, key) { return { show: { seq: [...seqD, { blank: true }] }, say: '', ask: { en: 'What comes next?', ta: 'அடுத்தது என்ன?' }, opts: optsD.map((o) => ({ d: o, ok: key(o) === key(ansD), card: true })), hint: { en: 'The pattern repeats again and again. Say it out loud.', ta: 'வரிசை மீண்டும் மீண்டும் வருகிறது. சத்தமாகச் சொல்.' } }; }
    });
  },
};


const nm = (o) => (ui() === 'ta' ? o.ta : o.en);
const PHN = (P) => P.animalPhotos;
const phGroups = (P) => { const have = new Set(P.animalPhotos.map((x) => x.k)), out = {}; for (const [g, v] of Object.entries(P.animalGroups)) { const items = v.items.filter((k) => have.has(k)); if (items.length >= 2) out[g] = { ...v, items }; } return out; };
const phOf = (P, k) => P.animalPhotos.find((x) => x.k === k);
Object.assign(G, {
  pictureId(P, ci) {
    const n = ci === 0 ? 2 : ci === 1 ? 3 : 4, pd = deck(P.pictures);
    const ph = deck(PHN(P)), nameOf = (x) => (ui() === 'ta' ? x.ta : x.en);
    return Array.from({ length: 8 }, (_, qi) => {
      if (qi % 2 === 0) { const x = ph(); return { show: { photo: x }, say: nameOf(x), noSayAuto: true, ask: { en: 'What animal is this?', ta: 'இது என்ன விலங்கு?' }, opts: shuffle([x, ...pick(PHN(P).filter((y) => y !== x), n - 1)]).map((y) => ({ d: { text: nameOf(y), cls: 'mid' + (ui() === 'ta' ? ' ta' : '') }, ok: y === x })), hint: { en: 'Tap "Hear it" to listen to the name.', ta: 'பெயரைக் கேட்க "கேள்" தொடு.' }, reveal: nameOf(x), revealLang: ui() }; }
      const p = pd();
      return { show: { things: [p.k, 1] }, say: nm(p), noSayAuto: true, ask: { en: 'What is this?', ta: 'இது என்ன?' }, opts: shuffle([p, ...others(P.pictures, p, n - 1)]).map((x) => ({ d: { text: nm(x), cls: 'mid' + (ui() === 'ta' ? ' ta' : '') }, ok: x === p })), hint: { en: 'Tap "Hear it" to listen to the name.', ta: 'பெயரைக் கேட்க "கேள்" தொடு.' }, reveal: nm(p) };
    });
  },
  shapeName(P, ci) {
    const keys = Object.keys(P.shapeNames), kd = deck(keys), cold = deck(P.shapeColors), od = deck([...new Set(P.shapeObjects.map((x) => x[1]))]);
    const LIKE = [['square', 'rectangle'], ['square', 'diamond'], ['square', 'trapezoid'], ['rectangle', 'trapezoid'], ['circle', 'oval'], ['circle', 'semicircle'], ['circle', 'octagon'], ['hexagon', 'pentagon'], ['hexagon', 'octagon'], ['pentagon', 'octagon'], ['crescent', 'semicircle'], ['crescent', 'circle'], ['diamond', 'rectangle']], MIX = {}; LIKE.forEach(([x, y]) => { (MIX[x] = MIX[x] || []).push(y); (MIX[y] = MIX[y] || []).push(x); });   // look-alikes are never offered together   // look-alikes are never offered together
    const optShapes = (sh, n) => pick(keys.filter((x) => x !== sh && !(MIX[sh] || []).includes(x)), n);
    const byShape = {}; P.shapeObjects.forEach(([o, s]) => (byShape[s] = byShape[s] || []).push(o));
    const cornerKeys = keys.filter((x) => typeof P.shapeNames[x].corners === 'number');
    const ck = deck(cornerKeys);
    const draw = (dk, n) => { const seen = new Set(), out = []; for (let i = 0; i < n * 6 && out.length < n; i++) { const x = dk(); if (!seen.has(x)) { seen.add(x); out.push(x); } } while (out.length < n) out.push(dk()); return out; };   // 8 different ones in a round
    const shapes = draw(ci === 3 ? ck : ci === 0 ? kd : od, ci === 3 ? cornerKeys.length : 16), cols = draw(cold, 16);
    return shapes.map((sh, qi) => {
      const col = cols[qi], ss = P.shapeNames[sh];
      if (ci === 0) return { show: { shape: sh, color: col, size: 120 }, say: '', ask: { en: 'What shape is this?', ta: 'இது என்ன வடிவம்?' }, opts: shuffle([sh, ...optShapes(sh, 2)]).map((x) => ({ d: { text: nm(P.shapeNames[x]), cls: 'mid' + (ui() === 'ta' ? ' ta' : '') }, ok: x === sh })), hint: { en: ss.corners ? `It has ${ss.corners} corners.` : ss.corners === 0 ? 'It is round, with no corners.' : 'Look at its outline.', ta: ss.corners ? `இதற்கு ${ss.corners} முனைகள் உள்ளன.` : ss.corners === 0 ? 'இது உருண்டை, முனைகள் இல்லை.' : 'வெளிக்கோட்டைப் பார்.' } };
      if (ci === 3) return { show: { shape: sh, color: col, size: 120 }, say: '', ask: { en: 'How many corners does it have?', ta: 'இதற்கு எத்தனை முனைகள்?' }, opts: numOpts(ss.corners, 3, 0), hint: { en: 'Touch each corner and count.', ta: 'ஒவ்வொரு முனையையும் தொட்டு எண்ணு.' } };
      const o = rnd(byShape[sh]), tn = P.things[o];
      if (ci === 1) return { show: { things: [o, 1] }, say: '', ask: { en: `What shape is the ${tn.en}?`, ta: `${tn.ta} எந்த வடிவம்?` }, opts: shuffle([sh, ...optShapes(sh, 3)]).map((x, j) => ({ d: { shape: x, color: cols[(qi + j) % cols.length], size: 56 }, ok: x === sh, card: true })), hint: { en: ss.corners ? `Count the corners: ${ss.corners}.` : ss.corners === 0 ? 'It is round all the way.' : 'Look at its outline.', ta: ss.corners ? `முனைகளை எண்ணு: ${ss.corners}.` : ss.corners === 0 ? 'முழுவதும் உருண்டை.' : 'வெளிக்கோட்டைப் பார்.' }, explain: { en: `The ${tn.en} is a ${ss.en}!`, ta: `${tn.ta} ${ss.ta} வடிவம்!` } };
      return { show: { things: [o, 1] }, say: '', ask: { en: `Which shape does the ${tn.en} look like?`, ta: `${tn.ta} எந்த வடிவம் போல் இருக்கிறது?` }, opts: shuffle([sh, ...optShapes(sh, 3)]).map((x) => ({ d: { text: nm(P.shapeNames[x]), cls: 'mid' + (ui() === 'ta' ? ' ta' : '') }, ok: x === sh })), hint: { en: 'Look at its outline.', ta: 'அதன் வெளிக்கோட்டைப் பார்.' }, explain: { en: `The ${tn.en} is a ${ss.en}!`, ta: `${tn.ta} ${ss.ta} வடிவம்!` } };
    });
  },
  shadow(P, ci) {   // a black shadow: which picture does it belong to?
    const keys = P.pictures.map((p) => p.k), kd = deck(keys), n = ci === 0 ? 2 : ci === 1 ? 3 : 4, byK = (k) => P.pictures.find((p) => p.k === k);
    return Array.from({ length: 8 }, () => { const k = kd(), o = byK(k); return { show: { shadow: k }, say: '', ask: { en: 'Whose shadow is this?', ta: 'இது எதன் நிழல்?' }, opts: shuffle([k, ...others(keys, k, n - 1)]).map((x) => ({ d: ci < 2 ? { things: [x, 1], small: true } : { text: nm(byK(x)), cls: 'mid' + (ui() === 'ta' ? ' ta' : '') }, ok: x === k, card: ci < 2 })), hint: { en: 'Look at the outline. Which picture has the same shape?', ta: 'வெளிக்கோட்டைப் பார். எந்தப் படத்திற்கு இதே வடிவம்?' }, explain: { en: `It is the ${o.en}!`, ta: `இது ${o.ta}!` } }; });
  },
  colourName(P, ci) {
    const pk = Object.keys(P.paintThings), cd = deck(P.colours), td = deck(pk);
    return Array.from({ length: 8 }, () => {
      const c = cd(), th = td(), tn = P.paintThings[th];
      if (ci <= 1) return { show: { paint: [th, c.c] }, say: '', ask: { en: `What colour is the ${tn.en}?`, ta: `${tn.ta} என்ன நிறம்?` }, opts: shuffle([c, ...others(P.colours, c, ci === 0 ? 2 : 3)]).map((x) => ({ d: { text: nm(x), cls: 'mid' + (ui() === 'ta' ? ' ta' : '') }, ok: x === c })), hint: { en: 'Look at the big colour of the picture.', ta: 'படத்தின் முக்கிய நிறத்தைப் பார்.' }, explain: { en: `It is ${c.en}!`, ta: `${c.ta} நிறம்!` } };
      if (ci === 2) { const w = others(P.colours, c, 2); return { show: { text: ui() === 'ta' ? `${c.ta} ${tn.ta}` : `${c.en} ${tn.en}`, cls: 'word' + (ui() === 'ta' ? ' ta' : '') }, say: '', ask: { en: `Find the ${c.en} ${tn.en}.`, ta: `${c.ta} ${tn.ta} எது?` }, opts: shuffle([c, ...w]).map((x) => ({ d: { paint: [th, x.c] }, ok: x === c, card: true })), hint: { en: 'Read the colour word first.', ta: 'முதலில் நிறத்தின் பெயரைப் படி.' } }; }
      const w = others(P.colours, c, 3), th2 = pk.filter((x) => x !== th); return { show: { text: nm(c), cls: 'word' + (ui() === 'ta' ? ' ta' : '') }, say: nm(c), noSayAuto: true, ask: { en: 'Find this colour.', ta: 'இந்த நிறத்தைக் கண்டுபிடி.' }, opts: shuffle([c, ...w]).map((x) => ({ d: { paint: [rnd(th2), x.c] }, ok: x === c, card: true })), hint: { en: 'Tap "Hear it", then look for that colour.', ta: '"கேள்" தொட்டு அந்த நிறத்தைத் தேடு.' } };
    });
  },
});


/* ---------- more generators: calculation, clocks, odd one out, sizes, picture letters ---------- */
const numOpts = (ans, near = 3, min = 0) => { const o = new Set([ans]); let g = 0; while (o.size < 4 && g++ < 60) { const v = ans + ri(-near, near); if (v >= min && v !== ans) o.add(v); } let k = 1; while (o.size < 4) o.add(ans + k++); return shuffle([...o]).map((x) => ({ d: { text: String(x), cls: 'big' }, ok: x === ans })); };
const sym = (txt) => ({ text: txt, cls: 'big' });
function clockSvg(hh, mm, size = 150) {
  const d = document.createElement('span'); d.className = 'a-shape';
  const ha = ((hh % 12) + mm / 60) * 30, ma = mm * 6, pt = (a, r) => [50 + r * Math.sin((a * Math.PI) / 180), 50 - r * Math.cos((a * Math.PI) / 180)];
  let nums = ''; for (let i = 1; i <= 12; i++) { const [x, y] = pt(i * 30, 36); nums += `<text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="10" font-weight="800" fill="#2d3b6b">${i}</text>`; }
  const [hx, hy] = pt(ha, 24), [mx, my] = pt(ma, 34);
  d.innerHTML = `<svg viewBox="0 0 100 100" width="${size}" height="${size}"><circle cx="50" cy="50" r="47" fill="#fff" stroke="#6d4bd8" stroke-width="4"/>${nums}<line x1="50" y1="50" x2="${hx}" y2="${hy}" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/><line x1="50" y1="50" x2="${mx}" y2="${my}" stroke="#2563eb" stroke-width="3.2" stroke-linecap="round"/><circle cx="50" cy="50" r="3.5" fill="#2d3b6b"/></svg>`;
  return d;
}
const arith = (op) => (P, ci) => { const td = deck(P.countThings); return Array.from({ length: 8 }, () => {
  const sub = op === 'sub'; let a, b, ans;
  if (ci === 0) { a = ri(1, sub ? 5 : 4); b = ri(1, sub ? a : 5 - a || 1); if (!sub && a + b > 5) b = 5 - a || 1; }
  else if (ci === 1) { a = ri(2, 10); b = ri(1, sub ? a : 10 - a || 1); if (!sub && a + b > 10) b = 10 - a || 1; }
  else if (ci === 2) { a = ri(5, 20); b = ri(1, sub ? Math.min(a, 12) : 20 - a || 1); if (!sub && a + b > 20) b = 20 - a || 1; }
  else { a = ri(20, 89); b = ri(5, sub ? Math.min(a - 1, 60) : 99 - a); }
  ans = sub ? a - b : a + b;
  const th = td(), withPics = ci <= 1 && a <= 10;
  const show = withPics ? { seq: [{ things: [th, a], small: true }, { text: sub ? '−' : '+', cls: 'big' }, { things: [th, b], small: true }, { text: '= ?', cls: 'big' }] } : { text: `${a} ${sub ? '−' : '+'} ${b} = ?`, cls: 'word' };
  return { show, say: '', ask: sub ? { en: 'Take away. How many are left?', ta: 'கழித்தால் மீதம் எத்தனை?' } : { en: 'How many altogether?', ta: 'மொத்தம் எத்தனை?' }, opts: numOpts(ans, ci >= 3 ? 10 : 3, 0), hint: sub ? { en: `Start at ${a} and count back ${b}.`, ta: `${a} இலிருந்து ${b} பின்னோக்கி எண்ணு.` } : { en: `Start at ${a} and count on ${b}.`, ta: `${a} இலிருந்து ${b} முன்னோக்கி எண்ணு.` }, explain: { en: `${a} ${sub ? '−' : '+'} ${b} = ${ans}`, ta: `${a} ${sub ? '−' : '+'} ${b} = ${ans}` } };
}); };
Object.assign(G, {
  add: arith('add'), sub: arith('sub'),
  compare(P, ci) {
    return Array.from({ length: 8 }, () => {
      const max = [10, 50, 100, 999][ci]; let a = ri(1, max), b = ri(1, max); if (ci === 3 && Math.random() < 0.15) b = a; if (a === b && ci < 3) b = a + 1;
      if (ci === 3) { const ans = a > b ? '>' : a < b ? '<' : '='; return { show: { text: `${a}   ?   ${b}`, cls: 'word' }, say: '', ask: { en: 'Choose  <  or  >  or  =', ta: 'தேர்ந்தெடு:  <  அல்லது  >  அல்லது  =' }, opts: ['<', '=', '>'].map((x) => ({ d: sym(x), ok: x === ans })), hint: { en: 'The big mouth opens towards the bigger number.', ta: 'பெரிய எண்ணை நோக்கி வாய் திறக்கும்.' } }; }
      const big = Math.random() < 0.5; return { show: { text: '' }, say: '', ask: big ? { en: 'Which number is bigger?', ta: 'எந்த எண் பெரியது?' } : { en: 'Which number is smaller?', ta: 'எந்த எண் சிறியது?' }, opts: shuffle([a, b]).map((x) => ({ d: { text: String(x), cls: 'big' }, ok: x === (big ? Math.max(a, b) : Math.min(a, b)), card: true })), hint: { en: 'Count from 1. The number you reach later is bigger.', ta: '1 இலிருந்து எண்ணு. பின்னால் வரும் எண் பெரியது.' } };
    });
  },
  neighbours(P, ci) {
    return Array.from({ length: 8 }, () => {
      const max = [9, 50, 99, 998][ci], n = ri(2, max), type = ci === 0 ? 'after' : rnd(['before', 'after', 'between']);
      if (type === 'after') return { show: { text: String(n), cls: 'huge' }, say: '', ask: { en: `What comes after ${n}?`, ta: `${n} க்கு பின் வரும் எண் எது?` }, opts: numOpts(n + 1, 3, 0), hint: { en: 'Count one more.', ta: 'ஒன்று கூட்டி எண்ணு.' } };
      if (type === 'before') return { show: { text: String(n), cls: 'huge' }, say: '', ask: { en: `What comes before ${n}?`, ta: `${n} க்கு முன் வரும் எண் எது?` }, opts: numOpts(n - 1, 3, 0), hint: { en: 'Count one back.', ta: 'ஒன்று குறைத்து எண்ணு.' } };
      return { show: { seq: [{ text: String(n - 1), cls: 'big' }, { blank: true }, { text: String(n + 1), cls: 'big' }] }, say: '', ask: { en: 'Which number is in the middle?', ta: 'நடுவில் வரும் எண் எது?' }, opts: numOpts(n, 3, 0), hint: { en: 'It is one more than the first number.', ta: 'முதல் எண்ணை விட ஒன்று அதிகம்.' } };
    });
  },
  multiply(P, ci) {
    const td = deck(P.countThings);
    return Array.from({ length: 8 }, () => {
      const th = td();
      if (ci <= 2) { const g = ci === 0 ? ri(2, 3) : ri(2, 4), per = ci === 0 ? 2 : ri(2, 4), total = g * per; return { show: { seq: Array.from({ length: g }, () => ({ things: [th, per], small: true, box: true })) }, say: '', ask: { en: `${g} groups of ${per}. How many in all?`, ta: `${g} குழுக்கள், ஒவ்வொன்றிலும் ${per}. மொத்தம் எத்தனை?` }, opts: numOpts(total, 3, 1), hint: { en: `Count ${per}, ${per}, ${per}…`, ta: `${per}, ${per}, ${per} என்று எண்ணு.` }, explain: { en: `${g} × ${per} = ${total}`, ta: `${g} × ${per} = ${total}` } }; }
      const a = rnd([2, 3, 4, 5, 10]), b = ri(2, 10), total = a * b; return { show: { text: `${a} × ${b} = ?`, cls: 'word' }, say: '', ask: { en: 'Multiply.', ta: 'பெருக்கு.' }, opts: numOpts(total, 6, 1), hint: { en: `Count in ${a}s: ${a}, ${a * 2}, ${a * 3}…`, ta: `${a} ஆக எண்ணு: ${a}, ${a * 2}, ${a * 3}…` }, explain: { en: `${a} × ${b} = ${total}`, ta: `${a} × ${b} = ${total}` } };
    });
  },
  bonds(P, ci) {
    return Array.from({ length: 8 }, () => {
      const total = ci === 0 ? ri(3, 8) : [5, 10, 20, 100][ci]; let a = ci === 3 ? ri(1, 9) * 10 : ri(1, total - 1), ans = total - a;
      return { show: { text: `${a} + ? = ${total}`, cls: 'word' }, say: '', ask: { en: 'Which number completes the sum?', ta: 'கூட்டலை முடிக்கும் எண் எது?' }, opts: numOpts(ans, ci === 3 ? 20 : 3, 0), hint: { en: `Count on from ${a} up to ${total}.`, ta: `${a} இலிருந்து ${total} வரை எண்ணு.` }, explain: { en: `${a} + ${ans} = ${total}`, ta: `${a} + ${ans} = ${total}` } };
    });
  },
  clock(P, ci) {
    return Array.from({ length: 8 }, () => {
      const hh = ri(1, 12), mm = ci <= 1 ? 0 : ci === 2 ? rnd([0, 30]) : rnd([0, 15, 30, 45]), fmt = (h2, m2) => (ci <= 1 ? `${h2} o'clock` : `${h2}:${String(m2).padStart(2, '0')}`), ans = fmt(hh, mm), opt = new Set([ans]);
      while (opt.size < 4) opt.add(fmt(ri(1, 12), ci <= 1 ? 0 : rnd(ci === 2 ? [0, 30] : [0, 15, 30, 45])));
      return { show: { clock: [hh, mm] }, say: '', ask: { en: 'What time is it?', ta: 'மணி என்ன?' }, opts: shuffle([...opt]).map((x) => ({ d: { text: x, cls: 'mid' }, ok: x === ans })), hint: { en: 'The short red hand shows the hour. The long blue hand shows the minutes.', ta: 'குறுகிய சிவப்பு முள் மணி. நீண்ட நீல முள் நிமிடம்.' }, explain: { en: ans, ta: ans } };
    });
  },
  oddOne(P, ci) {   // real animal photos: three of one kind and one that does not belong; a photo is never used twice in a round
    const groups = phGroups(P), names = Object.keys(groups); let used = new Set();
    const take = (g, n) => { const av = groups[g].items.filter((k) => !used.has(k)); if (av.length < n) return null; const r = pick(av, n); r.forEach((k) => used.add(k)); return r; };
    return Array.from({ length: 8 }, () => {
      const n = ci === 3 ? 4 : 3;
      for (let round = 0; round < 3; round++) {
        for (const maj of shuffle(names)) {
          const same = take(maj, n); if (!same) continue;
          for (const oc of shuffle(names.filter((x) => x !== maj))) {
            const odd = take(oc, 1); if (!odd) continue;
            const o = odd[0], items = shuffle([...same, o]);
            return { show: { text: '' }, say: '', ask: { en: 'Which one is different?', ta: 'எது வித்தியாசமானது?' }, opts: items.map((k) => ({ d: { pho: phOf(P, k) }, ok: k === o, card: true })), hint: { en: 'Think: which animals belong together?', ta: 'யோசி: எந்த விலங்குகள் சேர்ந்தவை?' }, explain: { en: `The ${phOf(P, o).en} is different because the others are ${groups[maj].en}.`, ta: `மற்றவை ${groups[maj].ta}. இது வேறு.` } };
          }
          same.forEach((k) => used.delete(k));
        }
        used = new Set();
      }
    });
  },
  biggest(P, ci) {
    const td = deck(PHN(P));
    return Array.from({ length: 8 }, () => {
      const n = ci === 0 ? 2 : 3, ths = Array.from({ length: n }, () => td()), sizes = pick([0.55, 0.8, 1.05, 1.3], n), big = Math.random() < 0.5, target = big ? Math.max(...sizes) : Math.min(...sizes);
      return { show: { text: '' }, say: '', ask: big ? { en: 'Which one is the biggest?', ta: 'எது மிகப் பெரியது?' } : { en: 'Which one is the smallest?', ta: 'எது மிகச் சிறியது?' }, opts: sizes.map((sz, i) => ({ d: { pho: ths[i], scale: sz }, ok: sz === target, card: true })), hint: { en: 'Compare how big each photo is shown.', ta: 'ஒவ்வொரு படமும் எவ்வளவு பெரிதாக வரையப்பட்டுள்ளது என்று ஒப்பிடு.' } };
    });
  },
  animalPhoto(P, ci) {
    const ph = P.animalPhotos, dk = deck(ph), no = ci === 0 ? 3 : 4;
    return Array.from({ length: Math.min(8, ph.length) }, () => {
      const x = dk(), rest = pick(ph.filter((y) => y.k !== x.k), no - 1), name = (y) => (ui() === 'ta' ? y.ta : y.en);
      return { show: { photo: x }, say: '', ask: { en: 'Which animal is this?', ta: 'இது என்ன விலங்கு?' }, noSayAuto: true, opts: shuffle([x, ...rest]).map((y) => ({ d: { text: name(y), cls: 'mid' + (ui() === 'ta' ? ' ta' : '') }, ok: y === x })), hint: { en: 'Look at the animal closely. What is it called?', ta: 'விலங்கை உற்றுப் பார். இதன் பெயர் என்ன?' }, reveal: name(x), revealLang: ui() };
    });
  },
  threeD(P, ci) {
    const ms = P.models3d, nm3 = (y) => (ui() === 'ta' ? y.ta : y.en);
    import('../vendor/model-viewer.min.js').catch(() => {});
    return shuffle(ms).map((x) => ({ show: { model: x }, say: '', noSayAuto: true, ask: { en: 'Turn the 3D animal. What is it?', ta: '3D விலங்கைத் திருப்பிப் பார். இது என்ன?' }, opts: shuffle([x, ...pick(ms.filter((y) => y !== x), 3)]).map((y) => ({ d: { text: nm3(y), cls: 'mid' + (ui() === 'ta' ? ' ta' : '') }, ok: y === x })), hint: { en: 'Look at its shape and how it moves.', ta: 'அதன் வடிவத்தையும் அசைவையும் பார்.' }, reveal: nm3(x), revealLang: ui() }));
  },
  picLetter(P, ci) {
    const A = P.alphabet.split(''), wd = deck(P.startWordsPics);
    return Array.from({ length: 8 }, () => {
      const [w, l] = wd();
      return { show: { things: [w, 1] }, say: ui() === 'ta' ? P.things[w].ta : w, noSayAuto: true, ask: { en: 'Which letter does it start with?', ta: 'இது எந்த எழுத்தில் தொடங்குகிறது?' }, opts: shuffle([l, ...others(A, l, 3)]).map((x) => ({ d: { text: ci >= 2 ? x.toLowerCase() : x, cls: 'big' }, ok: x === l })), hint: { en: 'Tap "Hear it", then listen to the first sound.', ta: '"கேள்" தொட்டு முதல் ஒலியைக் கேள்.' }, reveal: w };
    });
  },
});

/** the chosen answer flies from its button into the blank of the word, and stays there */
function flyInto(btn, gap, text) {
  const a = btn.getBoundingClientRect(), g = gap.getBoundingClientRect(), fl = document.createElement('div'); fl.className = 'a-fly'; fl.textContent = text;
  fl.style.cssText += `;left:${a.left + a.width / 2}px;top:${a.top + a.height / 2}px`; document.body.append(fl);
  requestAnimationFrame(() => requestAnimationFrame(() => { fl.style.transform = `translate(${g.left + g.width / 2 - (a.left + a.width / 2)}px,${g.top + g.height / 2 - (a.top + a.height / 2)}px) scale(.8)`; fl.style.opacity = '1'; }));
  setTimeout(() => { gap.textContent = text; gap.classList.add('filled'); fl.remove(); }, 650);
}

/* ---------- the screen: opened from a shelf's own tiles; the Home screen itself is untouched ---------- */
let root = null, onExit = null, curList = [], sess = 0;   // sess: which play session is current; a session that was left must never touch the screen again
const clsName = (id) => L(DATA.classes.find((x) => x.id === id));

/** the built-in activities that belong on one shelf (shown as extra tiles next to that shelf's books) */
export async function shelfActivities(shelf) {
  await loadData(); const out = [];
  for (const c of DATA.categories) for (const a of c.activities) if (a.shelf === shelf) out.push({ c, a, p: await getP(a.id), title: L(a.title) });
  return out;
}
export async function openActivity(c, a, exit, list) {
  await loadData(); onExit = exit || null; stopSpeaking(); curList = (list && list.length ? list : [{ c, a }]);
  sess++; live3d?.dispose(); live3d = null;
  root?.remove(); root = h('section', { class: 'hp-act', 'aria-label': L(a.title) }); document.body.append(root);
  intro(c, a);
}
function close() { sess++; live3d?.dispose(); live3d = null; stopSpeaking(); setStoryVoice(null); setStoryRate(1); root?.remove(); root = null; if (onExit) onExit(); }
const topBar = (title, back, extra) => h('header', { class: 'a-top' }, h('button', { class: 'a-round', title: t('back'), onclick: () => { sfx.pop(); back(); } }, icon('home')), h('h1', {}, title), extra || h('span'));

async function intro(c, a) {   // title, how to play, which class — then Start
  sess++; live3d?.dispose(); live3d = null; stopSpeaking();
  const p = await getP(a.id);
  const clsBtns = DATA.classes.map((x) => h('button', { class: 'a-cls' + (x.id === cls() ? ' on' : ''), onclick: () => { settings.cls = x.id; saveSettings(); sfx.pop(); intro(c, a); } }, L(x)));
  root.replaceChildren(h('div', { class: 'a-page' }, topBar(L(a.title), close),
    h('div', { class: 'a-intro', style: `--c:${c.color}` },
      h('div', { class: 'a-intro-l a-intro-3d' }, h('img', { src: actIcon(a), alt: '' })),
      h('div', { class: 'a-intro-r' }, h('p', { class: 'a-sub' }, L(a.inst)),
        a.engine === 'story' ? '' : h('div', { class: 'a-clsrow' }, h('span', {}, t('cls')), ...clsBtns),
        h('div', { class: 'a-act-s' }, [1, 2, 3].map((i) => h('span', { class: 'a-star big' + (i <= p.best ? ' on' : '') }, icon('star')))),
        h('button', { class: 'a-btn big go', onclick: () => { sfx.pop(); play(c, a); } }, h('span', {}, t('start')))))));
}

/* ---------- play ---------- */

let lastPct = 0, lastPage = null;
function shell(c, a, progressTxt, pct) {
  if (a.__sess !== sess) return { area: h('div'), foot: h('div'), bar: h('div', {}, h('i')) };   // this session was left (Home, another game…): draw into nothing, never over the screen now shown
  const sound = h('button', { class: 'a-round sm', title: t('sound'), onclick: () => { settings.sound = !settings.sound; saveSettings(); sound.classList.toggle('off', !settings.sound); if (!settings.sound) stopSpeaking(); } }, icon('speaker'));
  sound.classList.toggle('off', !settings.sound);
  const lvl = DATA.classes.find((x) => x.id === cls());
  const area = h('div', { class: 'a-area' }), foot = h('div', { class: 'a-foot' });
  const same = lastPage === a.id, from = same ? lastPct : 0; lastPage = a.id; lastPct = pct;   // the bar glides from where it was: no jump between questions
  const bar = h('div', { class: 'a-bar big' }, h('i', { style: `width:${from}%` }));
  if (from !== pct) requestAnimationFrame(() => requestAnimationFrame(() => { if (bar.firstChild) bar.firstChild.style.width = pct + '%'; }));
  const sideL = h('div', { class: 'a-side l' }, h('div', { class: 'a-mascot' }, avatar(settings.avatar)));
  root.replaceChildren(h('div', { class: 'a-page play' }, topBar(L(a.title), () => intro(c, a), h('div', { class: 'a-tr' }, h('span', { class: 'a-lvl' }, L(lvl)), sound)),
    h('div', { class: 'a-prog' }, bar, h('span', {}, progressTxt)), h('div', { class: 'a-body enter' }, sideL, area, h('div', { class: 'a-side r' }, foot))));
  // the instruction and the teacher's message move into the left panel, so wide screens use the whole width
  setTimeout(() => { const ins = area.querySelector('.a-inst'), msg = area.querySelector('.a-msg'); if (ins) sideL.append(ins); if (msg) sideL.append(msg); }, 0);
  return { area, foot, bar };
}

async function play(c, a) {
  a = { ...a, __sess: ++sess }; live3d?.dispose(); live3d = null;
  stopSpeaking(); if (a.engine !== 'story' && !a.__orig) { setStoryVoice(null); setStoryRate(1); }
  if (ENGINES[a.engine]) return ENGINES[a.engine](kit(), c, a);
  if (a.engine === 'memory') return playMemory(c, a);
  if (a.engine === 'match') return playMatch(c, a);
  if (a.engine === 'dots') return playDots(c, a);
  if (a.engine === 'maze') return playMaze(c, a);
  if (a.engine === 'jigsaw') return playJigsaw(c, a);
  if (a.engine === 'story') return playStory(c, a);
  const qs = a.__qs || freshRound(`${a.gen}_${cls()}`, () => G[a.gen](DATA.pools, clsIdx()), a.gen === 'shapeName' ? (clsIdx() === 3 ? 12 : 16) : 8); let i = 0, good = 0, tries = 0; const t0 = performance.now();
  const showQ = () => {
    const q = qs[i], wrongSeen = new Set(); let first = true, locked = false;
    const { area, foot } = shell(c, a, `${i + 1} / ${qs.length}`, (i / qs.length) * 100); if (a.__sess !== sess) return;
    const say = () => { if (settings.sound && (q.say || q.ask)) speak(q.noSayAuto || !q.say ? L(q.ask) : q.say, q.noSayAuto || !q.say ? ui() : q.lang || ui()); };
    const msg = h('div', { class: 'a-msg' }, ' ');
    const opts = h('div', { class: 'a-opts n' + q.opts.length + (q.opts[0].card ? ' cards' : '') });
    const btns = q.opts.map((o) => {
      const b = h('button', { class: 'a-opt' + (o.card ? ' card' : ''), onclick: async () => {
        if (locked || wrongSeen.has(b)) return; tries++;
        if (o.ok) {
          locked = true; b.classList.add('right'); sfx.ding(); if (first) good++;
          const gap = area.querySelector('.a-gap'); if (gap) flyInto(b, gap, o.d.text);
          const r = b.getBoundingClientRect(); confetti(50, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
          const m = rnd(GOOD[ui()]); msg.textContent = m + (q.explain ? ' ' + L(q.explain) : q.reveal ? ' ' + q.reveal + '!' : ''); msg.className = 'a-msg ok'; if (settings.sound) speakSeq([{ text: q.reveal ? q.reveal.toLowerCase() : m, lang: q.reveal ? (q.revealLang || 'en') : ui(), keep: true }], ui());
          await sleep(1500); i++; if (i < qs.length) showQ(); else finish();
        } else {
          first = false; wrongSeen.add(b); b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 500); sfx.oops();   // never shows which one was right
          msg.textContent = rnd(TRY[ui()]); msg.className = 'a-msg try'; if (wrongSeen.size >= 2) hintBtn.classList.add('pulse');
        }
      } }, render(o.d));
      return b;
    });
    opts.append(...btns);
    const hintBtn = h('button', { class: 'a-btn', onclick: () => { sfx.pop(); first = false; msg.textContent = L(q.hint); msg.className = 'a-msg hint'; const wrongBtn = btns.find((b, k) => !q.opts[k].ok && !wrongSeen.has(b)); if (wrongBtn && wrongSeen.size >= 1) { wrongSeen.add(wrongBtn); wrongBtn.classList.add('gone'); } } }, icon('bulb'), h('span', {}, t('hint')));
    area.append(h('p', { class: 'a-inst' }, L(q.ask || a.inst)), h('div', { class: 'a-show' }, render(q.show)), msg, opts);
    foot.append(hintBtn, h('button', { class: 'a-btn', onclick: () => { sfx.pop(); if (q.say || q.ask) speak(q.say || L(q.ask), q.lang || ui()); } }, icon('speaker'), h('span', {}, t('hear'))));
    setTimeout(say, 250);
  };
  const finish = async () => {
    const ratio = good / qs.length, stars = ratio >= 0.85 ? 3 : ratio >= 0.6 ? 2 : 1;
    await saveP(a.id, stars, good);
    endScreen(c, a, { stars, line: `${t('right')}: ${good} ${t('of')} ${qs.length}`, extra: `${t('time')}: ${Math.round((performance.now() - t0) / 1000)}s · ${t('tries')}: ${tries}` });
  };
  showQ();
}

/* ---------- stories: the app reads the story aloud, sentence by sentence, with a drawn picture for every page ---------- */
let live3d = null;
/** the story picture is a real 3D world (scene3d.js); if this device has no WebGL, the flat drawn picture is shown instead */
async function mount3d(host, sc) {
  try { live3d?.dispose(); live3d = null; const m = await import('./scene3d.js'); if (!host.isConnected) return; live3d = m.mountScene(host, sc); }
  catch (e) { host.replaceChildren(storyScene(sc).firstChild); }   // no WebGL on this device: the flat picture
}
function storyScene(sc) {
  const P = DATA.pools, ns = 'http://www.w3.org/2000/svg';
  let g = `<rect width="160" height="100" fill="${sc.bg}"/><circle cx="20" cy="86" r="40" fill="#fff" opacity=".25"/><rect y="66" width="160" height="34" fill="${sc.ground}"/><path d="M0 66q20-6 40 0t40 0 40 0 40 0v4H0z" fill="#000" opacity=".06"/>`;
  sc.items.forEach(([k, x, y, w, col], i) => {
    const th = P.things[k], pt = P.paintThings[k];
    let one;
    if (th) one = `<svg x="${x}" y="${y}" width="${w}" height="${w}" viewBox="0 0 100 100">${th.svg}</svg>`;
    else if (pt) one = `<svg x="${x}" y="${y}" width="${w}" height="${w}" viewBox="0 0 100 100">${pt.svg.split('{c}').join(col || P.paintDefault[k] || '#3b82f6')}</svg>`;
    else one = `<image x="${x}" y="${y}" width="${w}" height="${w}" href="${pieceURL(k)}"/>`;
    g += `<g class="mv-pop" style="animation-delay:${0.15 + i * 0.18}s"><g class="mv mv-${k}" style="animation-delay:${(i * 0.37) % 1.6}s">${one}</g></g>`;   // pops in, then keeps moving
  });
  const el = h('div', { class: 'st-scene' }); el.innerHTML = `<svg viewBox="0 0 160 100" xmlns="${ns}">${g}</svg>`; return el;
}
const sentences = (txt) => txt.match(/[^.!?।]+[.!?।]*["”]?\s*/g)?.map((x) => x.trim()).filter(Boolean) || [txt];

const VOICES = [{ id: 'girl', en: 'Little girl', ta: 'சிறுமி' }, { id: 'boy', en: 'Little boy', ta: 'சிறுவன்' }, { id: 'granny', en: 'Grandma', ta: 'பாட்டி' }];
const TONES = [{ id: 'story', rate: 0.94, en: 'Storyteller', ta: 'கதை சொல்லி' }, { id: 'happy', rate: 1.06, en: 'Cheerful', ta: 'மகிழ்ச்சி' }, { id: 'cosy', rate: 0.84, en: 'Bedtime', ta: 'தூங்கும் நேரம்' }, { id: 'wow', rate: 1.14, en: 'Excited', ta: 'உற்சாகம்' }];
const PROVERB = { en: 'Proverb', ta: 'பழமொழி' }, LEARN = { en: 'What we learned', ta: 'இந்தக் கதை சொல்லும் பாடம்' }, QNOW = { en: 'Now a few questions!', ta: 'இப்போது சில கேள்விகள்!' };

const aiCache = {};
/** art/story/<story>-<page>.mp4 (a video) or .jpg (a picture) — same file for the English and the Tamil version; used only when that file exists */
async function aiClip(id, page) {
  const base = `art/story/${id.replace('-ta', '')}-${page + 1}`;
  if (!(base in aiCache)) aiCache[base] = (async () => {
    for (const [ext, re] of [['mp4', /video/], ['jpg', /image/]]) { const url = `${base}.${ext}`; try { const r = await fetch(url, { method: 'HEAD' }); if (r.ok && re.test(r.headers.get('content-type') || '')) return { url, video: ext === 'mp4' }; } catch {} }
    return null;
  })();
  return aiCache[base];
}
async function playStory(c, a) {
  const story = (await loadStories()).find((x) => x.id === a.storyId); if (!story) return;
  const lang = story.lang, n = story.pages.length, t0 = performance.now();
  let page = 0, run = 0, paused = false;
  const applyVoice = () => { setStoryVoice(settings.storyVoice || (settings.voice === 'boy' ? 'boy' : 'girl')); setStoryRate((TONES.find((x) => x.id === (settings.storyTone || 'story')) || TONES[0]).rate); };
  applyVoice();
  const wait = (ms, my) => new Promise((r) => { const iv = setInterval(() => { if (my !== run || paused) { clearInterval(iv); r(); } }, 60); setTimeout(() => { clearInterval(iv); r(); }, ms); });
  const sayLine = async (txt, my) => { if (a.__sess !== sess) return false; if (settings.sound) await speakSeq([{ text: txt, lang, keep: true }], lang); if (my !== run || a.__sess !== sess) return false; if (!settings.sound) await wait(Math.min(6000, 900 + txt.length * 70), my); return my === run; };
  const prefetch = (pg) => { if (settings.sound && pg) preloadSpeech(sentences(pg.text).map((x) => ({ text: x, lang })), 20000); };
  const panel = (restart) => {
    const row = (items, key, def, label) => h('div', { class: 'st-row' }, h('b', {}, label), ...items.map((x) => h('button', { class: 'st-chip' + ((settings[key] || def) === x.id ? ' on' : ''), onclick: () => { settings[key] = x.id; saveSettings(); applyVoice(); sfx.pop(); restart(); } }, L(x))));
    return h('div', { class: 'st-panel' }, row(VOICES, 'storyVoice', settings.voice === 'boy' ? 'boy' : 'girl', L({ en: 'Voice', ta: 'குரல்' })), row(TONES, 'storyTone', 'story', L({ en: 'Tone', ta: 'தொனி' })));
  };
  const voiceBtn = (restart) => { const pn = panel(restart); pn.hidden = true; pn.prepend(h('button', { class: 'st-x', 'aria-label': L({ en: 'Close', ta: 'மூடு' }), title: L({ en: 'Close', ta: 'மூடு' }), onclick: () => { pn.hidden = true; } }, icon('close'))); const esc = (e) => { if (e.key === 'Escape') pn.hidden = true; if (!pn.isConnected) removeEventListener('keydown', esc); }; addEventListener('keydown', esc); const b = h('button', { class: 'a-btn', onclick: () => { sfx.pop(); pn.hidden = !pn.hidden; } }, icon('gear'), h('span', {}, L({ en: 'Voice', ta: 'குரல்' }))); return [b, pn]; };
  const show = async () => {
    const my = ++run; stopSpeaking(); applyVoice();
    const pg = story.pages[page];
    const { area, foot } = shell(c, a, `${page + 1} / ${n}`, (page / n) * 100); if (a.__sess !== sess) return;
    const sents = sentences(pg.text), spans = sents.map((x) => h('span', { class: 'st-s' }, x + ' '));
    const inst = h('p', { class: 'a-inst st-text' + (lang === 'ta' ? ' ta' : '') }, ...spans);
    const scene = h('div', { class: 'st-scene in' }), wrap = h('div', { class: 'st-wrap' }, scene);
    const ai = await aiClip(story.id, page); if (my !== run || a.__sess !== sess) return;   // (a newer page may have started while this one was loading: then stop here)
    // an AI-generated clip for this exact page, when its file has been added (see art/story/PROMPTS.md)
    if (ai && ai.video) { const v = h('video', { src: ai.url, muted: '', loop: '', playsinline: '', autoplay: '', preload: 'auto', class: 'st-real' }); v.muted = true; v.play?.().catch(() => {}); scene.append(v, h('span', { class: 'st-credit' }, 'AI-generated video')); }
    else if (ai) scene.append(h('img', { src: ai.url, alt: '', class: 'st-bgblur' }), h('img', { src: ai.url, alt: '', class: 'st-real st-fit ken' }), h('span', { class: 'st-credit' }, 'AI-generated image'));
    else mount3d(scene, pg.scene);
    area.append(inst, wrap); root.querySelector('.a-side.l')?.append(inst);   // the text goes to the left panel (shell() did this for the other games, but the story adds its text a moment later)
    const goPrev = () => { if (page > 0) { page--; sfx.pop(); show(); } }, goNext = () => { sfx.pop(); next(); };
    const pauseBtn = h('button', { class: 'a-btn', onclick: () => { paused = !paused; pauseBtn.querySelector('.pl').textContent = paused ? t('resume') : t('pause'); if (paused) stopSpeaking(); else show(); } }, icon('speaker'), h('span', { class: 'pl' }, t('pause')));
    const [vb, vp] = voiceBtn(() => { paused = false; show(); });
    foot.append(h('button', { class: 'a-btn go', onclick: goNext }, h('span', {}, t('nxt')), h('span', { class: 'st-arrow' }, icon('chev'))),
      h('button', { class: 'a-btn', onclick: () => { paused = false; sfx.pop(); show(); } }, icon('undo'), h('span', {}, t('replay'))), pauseBtn, vb);
    if (page > 0) foot.append(h('button', { class: 'a-btn', onclick: goPrev }, h('span', { class: 'st-arrow back' }, icon('chev')), h('span', {}, t('prev'))));
    root.append(vp);
    scene.classList.add('in'); prefetch(story.pages[page + 1]);
    await sleep(500);
    for (let i = 0; i < sents.length; i++) {
      if (my !== run || a.__sess !== sess) return;
      spans.forEach((x, k) => x.classList.toggle('on', k === i));
      if (!(await sayLine(sents[i], my))) return;
      while (paused && my === run) await sleep(150);
      if (my !== run || a.__sess !== sess) return;
      await sleep(250);
    }
    if (my !== run || a.__sess !== sess) return;
    spans.forEach((x) => x.classList.remove('on'));
    await sleep(600);
    if (my === run) next();
  };
  /** after the last page: what the story teaches, in kid words, then the proverb in a big ribbon */
  const moralPage = async () => {
    const my = ++run; stopSpeaking(); applyVoice();
    const m = story.moral || { learn: [], proverb: '' };
    const { area, foot } = shell(c, a, '', 100); if (a.__sess !== sess) return;
    const lines = m.learn.map((x, i) => h('p', { class: 'mo-line', style: `animation-delay:${0.3 + i * 0.5}s` }, x));
    const rib = h('div', { class: 'mo-proverb', style: `animation-delay:${0.4 + m.learn.length * 0.5}s` }, h('small', {}, L(PROVERB)), h('strong', { class: lang === 'ta' ? 'ta' : '' }, m.proverb));
    area.append(h('p', { class: 'a-inst' }, L(LEARN)), h('div', { class: 'mo-card' }, h('div', { class: 'mo-pic' }, storyScene(story.pages[n - 1].scene)), h('div', { class: 'mo-txt' }, ...lines, rib)));
    const [vb, vp] = voiceBtn(() => moralPage()); root.append(vp);
    foot.append(h('button', { class: 'a-btn go', onclick: () => { sfx.pop(); quiz(); } }, h('span', {}, t('nxt')), h('span', { class: 'st-arrow' }, icon('chev'))), h('button', { class: 'a-btn', onclick: () => { sfx.pop(); moralPage(); } }, icon('undo'), h('span', {}, t('replay'))), vb);
    confetti(60);
    await sleep(700);
    for (const x of [...m.learn, m.proverb]) { if (my !== run || a.__sess !== sess) return; if (!(await sayLine(x, my))) return; await sleep(350); }
    if (my === run) { await sleep(1200); if (my === run) quiz(); }
  };
  const next = () => { if (page < n - 1) { page++; show(); } else moralPage(); };
  const quiz = () => {
    run++; stopSpeaking();
    const qs = story.quiz.map((q) => {
      const right = q.o[q.a], opts = shuffle(q.o).map((x) => ({ d: { text: x, cls: 'mid' + (lang === 'ta' ? ' ta' : '') }, ok: x === right }));
      return { show: { text: '' }, say: q.q, lang, ask: { en: q.q, ta: q.q }, opts, hint: { en: t('qhint'), ta: t('qhint') }, explain: { en: q.why, ta: q.why } };
    });
    play(c, { ...a, engine: 'mc', __qs: qs, __orig: a });
  };
  show();
}

async function playMemory(c, a) {
  const n = DATA.pools.levels.memory[cls()] || 2, names = rot('mem.' + cls(), DATA.pools.animalPhotos.map((x) => x.k), n).map((k) => 'ph:' + k), deck = shuffle([...names, ...names].map((nm, k) => ({ nm, k })));
  const cols = deck.length <= 4 ? 2 : deck.length <= 6 ? 3 : 4;
  const { area, foot, bar } = shell(c, a, `0 / ${n}`, 0);
  const msg = h('div', { class: 'a-msg' }, ' '), grid = h('div', { class: 'a-mem', style: `--cols:${cols}` });
  let open = [], found = 0, moves = 0, lock = false; const t0 = performance.now();
  const els = deck.map((d) => { const el = h('button', { class: 'a-card', onclick: () => flip(el, d) }, h('div', { class: 'in' }, h('div', { class: 'front' }, icon('star')), h('div', { class: 'back' }, artNode(d.nm)))); return el; });
  async function flip(el, d) {
    if (lock || el.classList.contains('flip')) return; el.classList.add('flip'); sfx.pop(); open.push({ el, d });
    if (open.length < 2) return; moves++; lock = true; const [x, y] = open; open = [];
    if (x.d.nm === y.d.nm) {
      found++; sfx.ding(); x.el.classList.add('hit'); y.el.classList.add('hit'); msg.textContent = rnd(GOOD[ui()]); msg.className = 'a-msg ok';
      bar.firstChild.style.width = (found / n) * 100 + '%'; document.querySelector('.a-prog span').textContent = `${found} / ${n}`; lock = false;
      if (found === n) { await sleep(900); const stars = moves <= n + 1 ? 3 : moves <= n * 2 ? 2 : 1; await saveP(a.id, stars, found); endScreen(c, a, { stars, line: t('pairs'), extra: `${t('time')}: ${Math.round((performance.now() - t0) / 1000)}s · ${t('tries')}: ${moves}` }); }
    } else { msg.textContent = rnd(TRY[ui()]); msg.className = 'a-msg try'; sfx.oops(); await sleep(900); x.el.classList.remove('flip'); y.el.classList.remove('flip'); lock = false; }
  }
  grid.append(...els); area.append(h('p', { class: 'a-inst' }, L(a.inst)), msg, grid);
  foot.append(h('button', { class: 'a-btn', onclick: () => { sfx.pop(); play(c, a); } }, icon('undo'), h('span', {}, t('again'))));
}

function endScreen(c, a, { stars, line, extra }) {
  if (a.__sess !== undefined && a.__sess !== sess) return;
  a = a.__orig || a;
  confetti(160); sfx.tada(); if (settings.sound) speak(L({ en: 'Wonderful work!', ta: 'அருமையான வேலை!' }), ui());
  root.replaceChildren(h('div', { class: 'a-page end' }, h('div', { class: 'a-end' },
    h('h1', {}, t('done')), h('div', { class: 'a-stars' }, [1, 2, 3].map((i) => h('span', { class: 'a-star big' + (i <= stars ? ' on' : ''), style: `animation-delay:${0.2 + i * 0.25}s` }, icon('star')))),
    h('p', { class: 'a-line' }, line), h('p', { class: 'a-extra' }, extra || ''),
    h('div', { class: 'a-endbtns' },
      h('button', { class: 'a-btn big', onclick: () => { sfx.pop(); play(c, a); } }, icon('undo'), h('span', {}, t('again'))),
      h('button', { class: 'a-btn big', onclick: () => { sfx.pop(); close(); } }, icon('home'), h('span', {}, t('all')))))));
}

/* ---------- shared helpers for the board games ---------- */
const setProg = (txt, pct) => { const s = document.querySelector('.a-prog span'); if (s) s.textContent = txt; const b = document.querySelector('.a-prog .a-bar i'); if (b) b.style.width = pct + '%'; };
/** touch + mouse dragging with a tap fallback: onDrop(targetEl|null), onTap() */
function dragify(el, { onDrop, onTap, ghost = true }) {
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return; e.preventDefault(); const sx = e.clientX, sy = e.clientY; let moved = false, g = null;
    const r = el.getBoundingClientRect();
    const mv = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return; moved = true;
      if (ghost && !g) { g = el.cloneNode(true); g.classList.add('a-ghost'); g.style.cssText += `;position:fixed;left:0;top:0;width:${r.width}px;height:${r.height}px;z-index:90;pointer-events:none;opacity:.9`; document.body.append(g); el.classList.add('lifted'); }
      if (g) g.style.transform = `translate(${ev.clientX - r.width / 2}px,${ev.clientY - r.height / 2}px)`;
    };
    const up = (ev) => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      g?.remove(); el.classList.remove('lifted');
      if (!moved) { onTap && onTap(); return; }
      const t = document.elementFromPoint(ev.clientX, ev.clientY); onDrop && onDrop(t && t.closest('[data-drop]'));
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}

/* ---------- PICTURE MATCHING: drag a word onto its picture, or tap a picture then a word ---------- */
async function playMatch(c, a) {
  const n = [3, 4, 5, 6][clsIdx()], set = rot('match.' + cls(), DATA.pools.animalPhotos.map((x) => x.k), n).map((k) => DATA.pools.animalPhotos.find((x) => x.k === k)), ta = ui() === 'ta', t0 = performance.now();
  const { area, foot } = shell(c, a, `0 / ${n}`, 0);
  const msg = h('div', { class: 'a-msg' }, ' ');
  const pics = set.map((p) => h('div', { class: 'm-pic', 'data-k': p.k, 'data-drop': '1' }, artNode('ph:' + p.k)));
  const words = shuffle(set).map((p) => h('div', { class: 'm-word' + (ta ? ' ta' : ''), 'data-k': p.k }, ta ? p.ta : p.en));
  let sel = null, found = 0, tries = 0;
  const unsel = () => { sel?.classList.remove('sel'); sel = null; };
  function attempt(w, p) {
    if (w.classList.contains('done') || p.classList.contains('done')) return; tries++;
    if (w.dataset.k === p.dataset.k) {
      w.classList.add('done'); p.classList.add('done'); p.append(h('div', { class: 'm-lbl' }, w.textContent)); found++; sfx.ding();
      const r = p.getBoundingClientRect(); confetti(30, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      msg.textContent = rnd(GOOD[ui()]); msg.className = 'a-msg ok'; setProg(`${found} / ${n}`, (found / n) * 100); unsel();
      if (found === n) setTimeout(async () => { const stars = tries <= n + 1 ? 3 : tries <= n * 2 ? 2 : 1; await saveP(a.id, stars, found); endScreen(c, a, { stars, line: `${t('right')}: ${found} ${t('of')} ${n}`, extra: `${t('time')}: ${Math.round((performance.now() - t0) / 1000)}s · ${t('tries')}: ${tries}` }); }, 1100);
    } else { sfx.oops(); w.classList.add('wrong'); setTimeout(() => w.classList.remove('wrong'), 450); msg.textContent = rnd(TRY[ui()]); msg.className = 'a-msg try'; unsel(); }
  }
  const choose = (el) => {
    if (el.classList.contains('done')) return; sfx.pop();
    if (sel && sel !== el && sel.classList.contains('m-pic') !== el.classList.contains('m-pic')) { const [w, p] = el.classList.contains('m-word') ? [el, sel] : [sel, el]; attempt(w, p); return; }
    unsel(); sel = el; el.classList.add('sel');
  };
  pics.forEach((p) => p.addEventListener('click', () => choose(p)));
  words.forEach((w) => dragify(w, { onTap: () => choose(w), onDrop: (tg) => { if (tg && tg.classList.contains('m-pic')) attempt(w, tg); else unsel(); } }));
  area.append(h('p', { class: 'a-inst' }, L(a.inst)), msg, h('div', { class: 'm-board', style: '--n:' + n }, h('div', { class: 'm-col' }, ...pics), h('div', { class: 'm-col' }, ...words)));
  foot.append(h('button', { class: 'a-btn', onclick: () => { sfx.pop(); const w = words.find((x) => !x.classList.contains('done')); if (w) { w.classList.add('pulse'); setTimeout(() => w.classList.remove('pulse'), 1500); const p = pics.find((x) => x.dataset.k === w.dataset.k); p.classList.add('pulse'); setTimeout(() => p.classList.remove('pulse'), 1500); } } }, icon('bulb'), h('span', {}, t('hint'))));
}

/* ---------- JOIN THE DOTS ---------- */
/** every picture of the class is shown once before any picture comes again (remembered between visits, never the same one twice in a row) */
function nextDot(list) {
  const key = 'hp.dots.' + cls(); let q = []; try { q = JSON.parse(localStorage.getItem(key) || '[]').filter((x) => list.includes(x)); } catch {}
  const last = localStorage.getItem(key + '.last');
  if (!q.length) { q = shuffle(list); if (q.length > 1 && q[q.length - 1] === last) q.unshift(q.pop()); }   // the one that will be taken next is q[q.length - 1]
  const name = q.pop(); try { localStorage.setItem(key, JSON.stringify(q)); localStorage.setItem(key + '.last', name); } catch {}
  return name;
}
async function playDots(c, a) {
  const P = DATA.pools, name = nextDot(P.dotLevels[cls()]), pts = P.dotPics[name], n = pts.length, t0 = performance.now();
  const { area, foot } = shell(c, a, `1 / ${n}`, 0), NS = 'http://www.w3.org/2000/svg';
  const msg = h('div', { class: 'a-msg' }, ' '), svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('class', 'd-svg');
  const el = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  const fill = el('polygon', { points: pts.map((p) => p.join(',')).join(' '), class: 'd-fill' }); svg.append(fill);
  const lines = el('g', {}); svg.append(lines); let next = 1, wrong = 0;
  const dots = pts.map(([x, y], i) => { const g = el('g', { class: 'd-dot' + (i === 0 ? ' now' : ''), transform: `translate(${x} ${y})` }); g.append(el('circle', { r: 4.6 })); const tx = el('text', { y: 1.9, 'text-anchor': 'middle' }); tx.textContent = String(i + 1); g.append(tx); g.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(i); }); svg.append(g); return g; });
  const line = (i, j) => lines.append(el('line', { x1: pts[i][0], y1: pts[i][1], x2: pts[j][0], y2: pts[j][1], class: 'd-line' }));
  async function tap(i) {
    if (next > n) return;
    if (i === next - 1 && next === 1) { dots[0].classList.remove('now'); dots[0].classList.add('on'); next = 2; dots[1]?.classList.add('now'); setProg(`2 / ${n}`, (1 / n) * 100); sfx.pop(); return; }
    if (i === next - 1) { dots[i].classList.remove('now'); dots[i].classList.add('on'); line(i - 1, i); sfx.pop(); next++; setProg(`${Math.min(next, n)} / ${n}`, ((next - 1) / n) * 100); if (next <= n) dots[next - 1].classList.add('now'); else { line(n - 1, 0); fill.classList.add('show'); sfx.ding(); confetti(120); msg.textContent = rnd(GOOD[ui()]); msg.className = 'a-msg ok'; await sleep(1800); const stars = wrong === 0 ? 3 : wrong <= 3 ? 2 : 1; await saveP(a.id, stars, n); endScreen(c, a, { stars, line: L({ en: 'You finished the picture!', ta: 'படத்தை முடித்துவிட்டாய்!' }), extra: `${t('time')}: ${Math.round((performance.now() - t0) / 1000)}s` }); } }
    else if (i >= next) { wrong++; sfx.oops(); dots[i].classList.add('wrong'); setTimeout(() => dots[i].classList.remove('wrong'), 450); msg.textContent = L({ en: `Find number ${next} first!`, ta: `முதலில் ${next} ஐக் கண்டுபிடி!` }); msg.className = 'a-msg try'; }
  }
  area.append(h('p', { class: 'a-inst' }, L(a.inst)), msg, h('div', { class: 'd-wrap' }, svg));
  foot.append(h('button', { class: 'a-btn', onclick: () => { sfx.pop(); dots[next - 1]?.classList.add('pulse'); setTimeout(() => dots[next - 1]?.classList.remove('pulse'), 1500); } }, icon('bulb'), h('span', {}, t('hint'))));
}

/* ---------- MAZE ---------- */
function makeMaze(w, hh) {
  const cell = Array.from({ length: w * hh }, () => ({ N: true, E: true, S: true, W: true })), seen = new Set([0]), st = [0], opp = { N: 'S', S: 'N', E: 'W', W: 'E' };
  const nb = (i) => { const x = i % w, y = (i / w) | 0, r = []; if (y > 0) r.push(['N', i - w]); if (x < w - 1) r.push(['E', i + 1]); if (y < hh - 1) r.push(['S', i + w]); if (x > 0) r.push(['W', i - 1]); return r; };
  while (st.length) { const i = st[st.length - 1], opts = shuffle(nb(i)).filter(([, j]) => !seen.has(j)); if (!opts.length) { st.pop(); continue; } const [d, j] = opts[0]; cell[i][d] = false; cell[j][opp[d]] = false; seen.add(j); st.push(j); }
  return { cell, nb };
}
async function playMaze(c, a) {
  const size = [4, 5, 7, 9][clsIdx()], W = size, goal = W * W - 1, t0 = performance.now();
  const { cell, nb } = makeMaze(W, W); let pos = 0, moves = 0, hints = 0, restarts = 0, done = false;
  const { area, foot } = shell(c, a, '', 0); document.querySelector('.a-prog')?.style.setProperty('display', 'none');
  const msg = h('div', { class: 'a-msg' }, ' '), NS = 'http://www.w3.org/2000/svg', U = 40, svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `-2 -2 ${W * U + 4} ${W * U + 4}`); svg.setAttribute('class', 'mz-svg');
  const ln = (x1, y1, x2, y2) => { const e = document.createElementNS(NS, 'line'); for (const [k, v] of Object.entries({ x1, y1, x2, y2, class: 'mz-wall' })) e.setAttribute(k, v); svg.append(e); };
  for (let i = 0; i < W * W; i++) { const x = (i % W) * U, y = ((i / W) | 0) * U, cc = cell[i]; if (cc.N) ln(x, y, x + U, y); if (cc.W) ln(x, y, x, y + U); if (cc.S && i >= W * (W - 1)) ln(x, y + U, x + U, y + U); if (cc.E && i % W === W - 1) ln(x + U, y, x + U, y + U); }
  const path = document.createElementNS(NS, 'polyline'); path.setAttribute('class', 'mz-hint'); svg.prepend(path);
  const box = h('div', { class: 'mz-box' }, svg), token = h('div', { class: 'mz-tok' }, avatar('bunny')), gl = h('div', { class: 'mz-goal' }, piece('heart'));
  const place = (el, i) => { el.style.left = ((i % W) / W) * 100 + '%'; el.style.top = (((i / W) | 0) / W) * 100 + '%'; el.style.width = el.style.height = 100 / W + '%'; };
  box.append(gl, token); place(gl, goal); place(token, 0);
  const dirOf = { N: -W, S: W, E: 1, W: -1 };
  function step(d) { if (done) return; const cc = cell[pos]; if (cc[d]) { sfx.oops(); token.classList.add('bump'); setTimeout(() => token.classList.remove('bump'), 250); return; } pos += dirOf[d]; moves++; place(token, pos); path.setAttribute('points', ''); sfx.pop(); if (pos === goal) win(); }
  async function win() { done = true; sfx.ding(); confetti(140); msg.textContent = rnd(GOOD[ui()]); msg.className = 'a-msg ok'; await sleep(1600); const stars = hints === 0 && restarts === 0 ? 3 : hints + restarts <= 2 ? 2 : 1; await saveP(a.id, stars, 1); endScreen(c, a, { stars, line: L({ en: 'The bunny found the heart!', ta: 'முயல் இதயத்தைக் கண்டுபிடித்தது!' }), extra: `${t('time')}: ${Math.round((performance.now() - t0) / 1000)}s` }); }
  // dragging with a finger / mouse: move only into a neighbouring, open cell (walls cannot be crossed)
  box.style.touchAction = 'none';
  const cellAt = (e) => { const r = box.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * W), y = Math.floor(((e.clientY - r.top) / r.height) * W); return x < 0 || y < 0 || x >= W || y >= W ? -1 : y * W + x; };
  let drag = false;
  box.addEventListener('pointerdown', (e) => { drag = true; box.setPointerCapture(e.pointerId); const i = cellAt(e); for (const [d, j] of nb(pos)) if (j === i) step(d); });
  box.addEventListener('pointermove', (e) => { if (!drag) return; const i = cellAt(e); if (i < 0 || i === pos) return; for (const [d, j] of nb(pos)) if (j === i) step(d); });
  addEventListener('pointerup', () => { drag = false; });
  const key = (e) => { const m = { ArrowUp: 'N', ArrowDown: 'S', ArrowLeft: 'W', ArrowRight: 'E' }[e.key]; if (m && root) { e.preventDefault(); step(m); } };
  addEventListener('keydown', key); const stopKey = new MutationObserver(() => { if (!box.isConnected) { removeEventListener('keydown', key); stopKey.disconnect(); } }); stopKey.observe(document.body, { childList: true, subtree: true });
  const arrow = (d, rot) => h('button', { class: 'a-round mz-arrow', onclick: () => step(d) }, h('span', { style: 'display:grid;transform:rotate(' + rot + 'deg)' }, icon('chev')));
  area.append(h('p', { class: 'a-inst' }, L(a.inst)), msg, box, h('div', { class: 'mz-pad' }, arrow('N', -90), h('div', {}, arrow('W', 180), arrow('S', 90), arrow('E', 0))));
  foot.append(
    h('button', { class: 'a-btn', onclick: () => { sfx.pop(); hints++; const prev = new Map([[pos, -1]]), q = [pos]; while (q.length) { const i = q.shift(); if (i === goal) break; for (const [d, j] of nb(i)) if (!cell[i][d] && !prev.has(j)) { prev.set(j, i); q.push(j); } } const route = []; for (let i = goal; i !== -1; i = prev.get(i)) route.unshift(i); path.setAttribute('points', route.slice(0, 5).map((i) => `${(i % W) * U + U / 2},${((i / W) | 0) * U + U / 2}`).join(' ')); } }, icon('bulb'), h('span', {}, t('hint'))),
    h('button', { class: 'a-btn', onclick: () => { sfx.pop(); restarts++; pos = 0; place(token, 0); path.setAttribute('points', ''); } }, icon('undo'), h('span', {}, L({ en: 'Restart', ta: 'மீண்டும் தொடங்கு' })))
  );
}

/* ---------- JIGSAW ---------- */
function sceneUrl(sc) {   // an original picture made from the drawn things, as an image for the jigsaw
  const parts = sc.items.map(([k, x, y, w]) => `<svg x="${x}" y="${y}" width="${w}" height="${w}" viewBox="0 0 100 100">${DATA.pools.things[k].svg}</svg>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${sc.bg}"/><rect y="62" width="100" height="38" fill="${sc.ground}"/><circle cx="14" cy="60" r="22" fill="#fff" opacity=".35"/>${parts}</svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}
function squarePhoto(src) {   // a real photo, cropped to a square, for the jigsaw
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => { const m = Math.min(im.width, im.height), cv = document.createElement('canvas'); cv.width = cv.height = 480; const g = cv.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 480); sky.addColorStop(0, '#bfe6ff'); sky.addColorStop(0.68, '#eaf8ff'); sky.addColorStop(0.7, '#b5e28a'); sky.addColorStop(1, '#7fc458'); g.fillStyle = sky; g.fillRect(0, 0, 480, 480); g.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 480, 480); res(cv.toDataURL('image/jpeg', 0.85)); }; im.onerror = rej; im.src = src; });
}
async function playJigsaw(c, a) {
  const wide = innerWidth / innerHeight > 1.25, [R, C] = [[2, 2], [2, 3], [3, 3], [4, 4]][clsIdx()];
  const jk = rot('jig.' + cls(), DATA.pools.animalPhotos.map((x) => x.k), 1)[0], img = await squarePhoto(DATA.pools.animalPhotos.find((x) => x.k === jk).img).catch(() => sceneUrl(rnd(DATA.pools.jigsawScenes))), t0 = performance.now();
  const S = wide ? Math.max(180, Math.min(innerHeight * 0.6, innerWidth * 0.2)) : Math.max(150, Math.min(innerWidth * 0.8, innerHeight * 0.36, 380)), cw = S / C, chh = S / R;
  const trayW = wide ? innerWidth * 0.2 : Math.min(innerWidth * 0.9, 460), trayH = wide ? innerHeight * 0.6 : Math.max(70, innerHeight * 0.18);
  const ps = Math.max(28, Math.min(cw * 0.85, Math.sqrt((trayW * trayH) / (R * C)) - 10)), tw = ps, th = ps * (chh / cw);
  const { area, foot } = shell(c, a, `0 / ${R * C}`, 0), msg = h('div', { class: 'a-msg' }, ' ');
  const paint = (el, col, row, w, hh) => { el.style.cssText += `;width:${w}px;height:${hh}px;background-image:url(${img});background-size:${C * w}px ${R * hh}px;background-position:${-col * w}px ${-row * hh}px`; };
  const board = h('div', { class: 'j-board', style: `width:${S}px;height:${S}px;grid-template-columns:repeat(${C},1fr);grid-template-rows:repeat(${R},1fr)` });
  const slots = Array.from({ length: R * C }, (_, i) => { const s = h('div', { class: 'j-slot', 'data-drop': '1', 'data-i': i }); s.addEventListener('click', () => { if (sel) place(sel, s); }); board.append(s); return s; });
  let sel = null, placed = 0, wrong = 0, hints = 0;
  const tray = h('div', { class: 'j-tray' });
  const pcs = shuffle(Array.from({ length: R * C }, (_, i) => i)).map((i) => { const p = h('div', { class: 'j-piece', 'data-i': i }); paint(p, i % C, (i / C) | 0, tw, th); dragify(p, { onTap: () => { sel?.classList.remove('sel'); sel = sel === p ? null : p; sel?.classList.add('sel'); sfx.pop(); }, onDrop: (tg) => { if (tg && tg.classList.contains('j-slot')) place(p, tg); } }); tray.append(p); return p; });
  function place(p, s) {
    if (s.classList.contains('filled')) return;
    if (+p.dataset.i === +s.dataset.i) { const i = +p.dataset.i; paint(p, i % C, (i / C) | 0, cw, chh); p.className = 'j-piece in'; p.style.touchAction = ''; s.append(p); s.classList.add('filled'); sel = null; placed++; sfx.ding(); setProg(`${placed} / ${R * C}`, (placed / (R * C)) * 100); msg.textContent = rnd(GOOD[ui()]); msg.className = 'a-msg ok'; if (placed === R * C) done(); }
    else { wrong++; sfx.oops(); s.classList.add('wrong'); setTimeout(() => s.classList.remove('wrong'), 400); msg.textContent = rnd(TRY[ui()]); msg.className = 'a-msg try'; }
  }
  async function done() { confetti(160); board.classList.add('whole'); await sleep(1800); const stars = wrong + hints === 0 ? 3 : wrong + hints <= R * C ? 2 : 1; await saveP(a.id, stars, R * C); endScreen(c, a, { stars, line: L({ en: 'You completed the picture!', ta: 'படத்தை முடித்துவிட்டாய்!' }), extra: `${t('time')}: ${Math.round((performance.now() - t0) / 1000)}s` }); }
  area.classList.add('jig'); area.append(h('p', { class: 'a-inst' }, L(a.inst)), msg, board, tray);
  foot.append(h('button', { class: 'a-btn', onclick: () => { sfx.pop(); hints++; const p = sel || pcs.find((x) => !x.classList.contains('in')); if (!p) return; const s = slots[+p.dataset.i]; s.classList.add('pulse'); p.classList.add('pulse'); setTimeout(() => { s.classList.remove('pulse'); p.classList.remove('pulse'); }, 1600); } }, icon('bulb'), h('span', {}, t('hint'))));
}

/* ---------- the helpers handed to the creative games in games2.js ---------- */
const kit = () => ({ settings, h, P: () => DATA.pools, shell, sess: () => sess, sfx, confetti, speak, sleep, icon, rnd, TRY, GOOD, ui, L, t, nm, clsIdx, shuffle, pick, ri, play, saveP, endScreen, artNode, render, shapeSvg, dragify, pieceURL, stories: loadStories, storyScene, tada: sfx.tada });
