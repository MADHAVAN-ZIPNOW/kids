// core.js — storage (IndexedDB), settings, i18n strings, tiny helpers
import { icon } from './icons.js';
const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}\u{2601}\u{2B50}\u{2B06}\u{2B07}\u{2705}\u{2728}\u{2764}\u{2714}\u{2716}\u{25B6}\u{25C0}\u{FE0F}\u{200D}]/gu;
export const noEmo = (x) => String(x).replace(EMO, '').replace(/ {2,}/g, ' ').replace(/^\s+/, '');
function kidNode(k) {
  if (k.nodeType) return k;
  const t = String(k).trim();
  if (t === '\u25C0') return icon('chev', 'flip'); if (t === '\u25B6') return icon('chev'); if (t === '\u2716') return icon('close');
  const c = noEmo(k); return c === '' && String(k) !== '' ? null : document.createTextNode(c);
}
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) { const n = kidNode(kid); if (n) el.append(n); }
  return el;
}
/** a shuffled turn: every item once before any item comes back, and never the same one twice in a row (kept while the app is open) */
const TURNS = {};
export function turn(key, arr) {
  const st = TURNS[key] || (TURNS[key] = { q: [], last: undefined });
  if (!st.q.length) { st.q = [...arr]; for (let i = st.q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [st.q[i], st.q[j]] = [st.q[j], st.q[i]]; } if (st.q.length > 1 && st.q[st.q.length - 1] === st.last) st.q.unshift(st.q.pop()); }
  return (st.last = st.q.pop());
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const rnd = (a) => a[Math.floor(Math.random() * a.length)];
/** a fair shuffle (Fisher-Yates). With mustDiffer it never returns the original order, so a puzzle is never handed over already solved */
export function shuffle(arr, mustDiffer = false) {
  const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (mustDiffer && a.length > 1 && a.every((x, i) => x === arr[i])) a.push(a.shift());
  return a;
}
export const isTamil = (s) => /[஀-௿]/.test(s || '');

/* ---------- IndexedDB ---------- */
let dbp;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('happypages', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('books', { keyPath: 'id' });
      d.createObjectStore('kv');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbp = null; rej(r.error); };
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('storage write aborted'));
  });
}
export const store = {
  books: () => tx('books', 'readonly', (s) => s.getAll()),
  putBook: (b) => tx('books', 'readwrite', (s) => s.put(b)),
  delBook: (id) => tx('books', 'readwrite', (s) => s.delete(id)),
  get: (k) => tx('kv', 'readonly', (s) => s.get(k)),
  set: (k, v) => tx('kv', 'readwrite', (s) => s.put(v, k)),
  del: (k) => tx('kv', 'readwrite', (s) => s.delete(k)),
  keys: () => tx('kv', 'readonly', (s) => s.getAllKeys()),
};

/* ---------- settings ---------- */
export const settings = {
  name: '',
  avatar: '🦄',
  voice: 'girl', // girl | boy
  ui: 'en', // en | ta
  sound: true,
  theme: 'garden',
  teach: 'auto', // auto (page language) | en | ta | both
  ...(() => { try { return JSON.parse(localStorage.getItem('hp.settings') || '{}') || {}; } catch { return {}; } })(),   // a damaged saved value must never stop the app starting
};
settings.teach = settings.ui === 'ta' ? 'ta' : 'en';   // one language for everything: the app language chosen in Settings
export function saveSettings() { settings.teach = settings.ui === 'ta' ? 'ta' : 'en'; localStorage.setItem('hp.settings', JSON.stringify(settings)); }

/* ---------- strings ---------- */
const S = {
  en: {
    hi: 'Hi', addBook: 'Add a Book', addHint: 'Pick any PDF or pictures — I will turn it into a game!',
    myBooks: 'My Magic Books', stars: 'Stars', pages: 'pages', play: 'Play', cert: 'Certificate',
    settings: 'Settings', yourName: 'What is your name?', start: "Let's go!", save: 'Save',
    teachLang: 'Voice speaks', auto: 'Same as book', both: 'Both', girl: 'Girl voice', boy: 'Boy voice', language: 'App language', sound: 'Sounds', next: 'Next', again: 'Play again',
    home: 'Home', fill: 'Colour', draw: 'Draw', rainbow: 'Rainbow', stickers: 'Stickers', erase: 'Erase', undo: 'Undo',
    find: 'Find', hear: 'Listen', done: 'Done', delete: 'Delete', cancel: 'Cancel', pickPage: 'Pick a page',
    magic: 'Making your book magical', download: 'Save picture', print: 'Print', close: 'Close',
    certTitle: 'Certificate of Achievement', certBody: 'has completed the book', certStars: 'Stars collected',
    teacher: 'Happy Pages Owl', proud: 'We are so proud of you!', sample: 'Sample book', yours: 'Your book',
    noTamilVoice: 'This device has no Tamil voice yet. Install a Tamil voice in your device settings so I can speak Tamil.',
    wide: 'Colour inside a shape! Or try drawing 🖍️', tapWhite: 'Tap a white space!',
    previewCert: 'Preview certificate', resetProg: 'Reset all progress', dropHere: 'Drop your book here!',
    onlyPdf: 'Please choose a PDF or a picture.', loading: 'Opening…', page: 'Page', of: 'of', locked: 'Finish the pages to win it!',
    grownups: 'Grown-ups', confirmDel: 'Remove this book?',
  },
  ta: {
    hi: 'வணக்கம்', addBook: 'புத்தகம் சேர்', addHint: 'எந்த PDF அல்லது படத்தையும் தேர்ந்தெடு — நான் அதை விளையாட்டாக மாற்றுவேன்!',
    myBooks: 'என் மாய புத்தகங்கள்', stars: 'நட்சத்திரங்கள்', pages: 'பக்கங்கள்', play: 'விளையாடு', cert: 'சான்றிதழ்',
    settings: 'அமைப்புகள்', yourName: 'உன் பெயர் என்ன?', start: 'போகலாம்!', save: 'சேமி',
    teachLang: 'குரல் மொழி', auto: 'புத்தக மொழி', both: 'இரண்டும்', girl: 'பெண் குரல்', boy: 'ஆண் குரல்', language: 'மொழி', sound: 'ஒலிகள்', next: 'அடுத்து', again: 'மீண்டும்',
    home: 'முகப்பு', fill: 'வண்ணம்', draw: 'வரை', rainbow: 'வானவில்', stickers: 'ஸ்டிக்கர்', erase: 'அழி', undo: 'திரும்ப',
    find: 'கண்டுபிடி', hear: 'கேள்', done: 'முடிந்தது', delete: 'நீக்கு', cancel: 'வேண்டாம்', pickPage: 'பக்கத்தைத் தேர்ந்தெடு',
    magic: 'உன் புத்தகத்தை மாயமாக்குகிறேன்', download: 'படம் சேமி', print: 'அச்சிடு', close: 'மூடு',
    certTitle: 'சாதனைச் சான்றிதழ்', certBody: 'இந்த புத்தகத்தை முடித்துவிட்டார்', certStars: 'சேகரித்த நட்சத்திரங்கள்',
    teacher: 'மகிழ்ச்சிப் பக்கங்கள் ஆந்தை', proud: 'உன்னைப் பற்றி பெருமைப்படுகிறோம்!', sample: 'மாதிரி புத்தகம்', yours: 'உன் புத்தகம்',
    noTamilVoice: 'இந்த சாதனத்தில் தமிழ் குரல் இல்லை. தமிழ் குரலை நிறுவினால் நான் தமிழில் பேசுவேன்.',
    wide: 'வடிவத்தின் உள்ளே வண்ணம் தீட்டு! அல்லது வரை 🖍️', tapWhite: 'வெள்ளை இடத்தைத் தொடு!',
    previewCert: 'சான்றிதழ் முன்னோட்டம்', resetProg: 'அனைத்தையும் மீட்டமை', dropHere: 'புத்தகத்தை இங்கே விடு!',
    onlyPdf: 'PDF அல்லது படத்தைத் தேர்ந்தெடு.', loading: 'திறக்கிறது…', page: 'பக்கம்', of: '/', locked: 'பக்கங்களை முடித்தால் கிடைக்கும்!',
    grownups: 'பெரியவர்கள்', confirmDel: 'இந்த புத்தகத்தை நீக்கவா?',
  },
};
export const t = (k) => (S[settings.ui] && S[settings.ui][k]) || S.en[k] || k;

export { PRAISE, SMALLPRAISE, OOPS } from './phrases.js';

/* this phone's code: the admin approves it once to let it use the Claude teacher */
export function hpDevice() { let d = localStorage.getItem('hp.device'); if (!d) { d = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join(''); localStorage.setItem('hp.device', d); } return d; }
