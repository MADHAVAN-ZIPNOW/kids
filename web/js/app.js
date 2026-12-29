// app.js — home screen, bookshelf, upload, settings, certificate
import './monitor.js';
import { h, $, store, settings, saveSettings, t, sleep, rnd, isTamil , hpDevice } from './core.js';
import { speak, speakSeq, stopSpeaking } from './voice.js';
import { QUEST } from './phrases.js';
import { sfx, confetti, chip, celebrate } from './fx.js';
import { openSource } from './source.js';
import { openStudio } from './studio.js';
import { shelfActivities, openActivity } from './activities.js';
import { openExplore, exploreCategory } from './explore.js';
import { icon } from './icons.js';
import { setPhoto, hasPhoto, avatar, kid, piece, AVATAR_KEYS, avatarKey, THEME_ART } from './art.js';

const root = $('#app');
// keyboard: every card made as a "button" can be reached with Tab and pressed with Enter or Space
const keyable = (el) => { if (el.getAttribute && el.getAttribute('role') === 'button' && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0'); };
new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { keyable(n); n.querySelectorAll && n.querySelectorAll('[role=button]').forEach(keyable); } }).observe(document.body, { childList: true, subtree: true });
document.addEventListener('keydown', (e) => { const el = e.target; if ((e.key === 'Enter' || e.key === ' ') && el && el.getAttribute && el.getAttribute('role') === 'button' && !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName)) { e.preventDefault(); el.click(); } });
// every popup is announced to screen readers as a dialog (one place, so no popup is forgotten)
new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList && n.classList.contains('overlay') && !n.getAttribute('role')) { n.setAttribute('role', 'dialog'); n.setAttribute('aria-modal', 'true'); n.setAttribute('aria-label', (n.querySelector('h1,h2,h3') || {}).textContent || 'Dialog'); } }).observe(document.body, { childList: true });
const BUILTIN = [
  { id: 'b-abc', url: 'books/bookdraw.pdf', title: 'ABC Colouring Fun', lang: 'en', builtin: true },
  { id: 'b-vidya', url: 'books/VidyaPlay_LKG_Brain_Games_Pack.pdf', title: 'LKG Brain Games', lang: 'en', builtin: true },
  { id: 'b-chunnu', url: 'books/chunnuji-tamil-ezhuthukkal-a4.pdf', title: 'தமிழ் எழுத்துக்கள்', lang: 'ta', builtin: true },
  { id: 'b-dream', url: 'books/DreamKids_Tamil_Uyir_Ezhuthukkal_final.pdf', title: 'உயிர் எழுத்துப் பயிற்சி', lang: 'ta', builtin: true },
  { id: 'b-tiny', url: 'books/penciling-tamil-tiny-book1-uyir.pdf', title: 'Tiny Hands Tamil', lang: 'ta', builtin: true },
];
const AVATARS = ['🦄', '🐻', '🐰', '🦊', '🐼', '🐯', '🦁', '🐸', '🐥', '🐶', '🐱', '🦋'];
const BG = ['☁️', '🎈', '⭐', '🌈', '🦋', '🌟', '🎈', '☁️', '🐝', '🌸'];

let studio = null;
const progKey = (id) => 'prog:' + id;
const getProg = async (id) => (await store.get(progKey(id))) || { done: {}, last: 0, cert: 0 };

/* ---------- decorative floating background ---------- */
const THEMES = {
  garden: { name: 'Flowers', bg: 'linear-gradient(160deg,#ffe3f3,#e7ffe3 55%,#fff6d6)' },
  robot: { name: 'Robot Cat', bg: 'linear-gradient(160deg,#d7efff,#b9e0ff 55%,#fff6d6)' },
  kungfu: { name: 'Kung-Fu', bg: 'linear-gradient(160deg,#ffe9c9,#ffd0c0 55%,#fff1c9)' },
  bobby: { name: 'Bobby', bg: 'linear-gradient(160deg,#e9f7d4,#d4f0ff 55%,#fff0d0)' },
  explorer: { name: 'Explorer', bg: 'linear-gradient(160deg,#d9f5d0,#fdf0c0 55%,#ffe0d0)' },
  space: { name: 'Space', bg: 'linear-gradient(160deg,#c9d4ff,#e0d0ff 55%,#ffe0f3)' },
  sea: { name: 'Ocean', bg: 'linear-gradient(160deg,#c9f0ff,#c0e8ff 55%,#e0fff0)' },
};
async function applyTheme() {
  if (settings.theme === 'custom') {
    const img = await store.get('themeimg');
    if (img) {
      document.documentElement.style.background = document.body.style.background = `linear-gradient(rgba(255,255,255,.28),rgba(255,255,255,.28)),url(${img}) center/cover no-repeat fixed`;
      document.getElementById('theme-bg')?.replaceChildren();
      return;
    }
  }
  const key = THEMES[settings.theme] ? settings.theme : 'garden', th = THEMES[key], art = THEME_ART[key];
  document.documentElement.style.background = document.body.style.background = th.bg;
  let L = document.getElementById('theme-bg'); if (!L) { L = h('div', { id: 'theme-bg', class: 'bg theme' }); document.body.prepend(L); }
  L.replaceChildren(
    ...art.map((e, i) => { const el = piece(e, 'float'); el.style.cssText = `left:${(i * 16 + (i % 3) * 3) % 90}%;animation-delay:${-i * 2.9}s;animation-duration:${16 + (i % 4) * 4}s;width:${34 + (i % 3) * 16}px;height:${34 + (i % 3) * 16}px`; return el; }),
    h('div', { class: 'theme-base' }, art.map((e) => piece(e))));
}
function bgLayer() {
  return h('div', { class: 'bg', style: 'display:none' }, BG.map((e, i) => h('span', { class: 'float', style: `left:${(i * 10 + (i % 3) * 3) % 96}%;animation-delay:${-i * 2.3}s;animation-duration:${14 + (i % 4) * 4}s;font-size:${28 + (i % 3) * 14}px` }, e)));
}

/* ---------- covers & metadata ---------- */
async function ensureMeta(book) {
  let m = await store.get('meta:' + book.id);
  if (m && m.cover) return m;
  const src = await openSource(book);
  const c = await src.render(0, 320);
  const cover = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
  m = { pages: src.numPages, cover };
  src.destroy();
  await store.set('meta:' + book.id, m);
  return m;
}

/* ---------- home ---------- */
const HERO_DECO = `<svg viewBox="0 0 1000 240" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3d9"/><stop offset="1" stop-color="#ffe9c9"/></linearGradient>
<path id="swag" d="M500 6Q640 40 790 6"/>
<path id="bann" d="M470 178Q590 200 712 170"/>
</defs>
<rect width="1000" height="240" fill="url(#sky)"/>
<!-- soft rainbow ribbon swirl on far left -->
<path d="M-10 190q60-70 120-20t110-60" fill="none" stroke="#ffc2d4" stroke-width="12" opacity=".5" stroke-linecap="round"/>
<path d="M-10 200q60-70 120-20t110-60" fill="none" stroke="#ffe08a" stroke-width="10" opacity=".5" stroke-linecap="round"/>
<path d="M-10 210q60-70 120-20t110-60" fill="none" stroke="#a8e3c8" stroke-width="10" opacity=".5" stroke-linecap="round"/>
<!-- hot air balloon with teddy -->
<g transform="translate(34 6)">
 <ellipse cx="52" cy="62" rx="46" ry="56" fill="#ff8f8f" stroke="#6b4430" stroke-width="3"/>
 <path d="M52 6q-24 24-24 56t24 56q24-24 24-56T52 6z" fill="#ffd34d"/>
 <path d="M52 6q-8 24-8 56t8 56q8-24 8-56T52 6z" fill="#7fd6a0"/>
 <path d="M30 18q-14 22-6 46M74 18q14 22 6 46" fill="none" stroke="#6bb8ff" stroke-width="10" opacity=".85"/>
 <ellipse cx="52" cy="62" rx="46" ry="56" fill="none" stroke="#6b4430" stroke-width="3"/>
 <path d="M34 114l8 26M70 114l-8 26" stroke="#6b4430" stroke-width="3"/>
 <rect x="38" y="138" width="28" height="22" rx="5" fill="#d9a066" stroke="#6b4430" stroke-width="3"/>
 <circle cx="52" cy="132" r="11" fill="#c98a4f" stroke="#6b4430" stroke-width="2.6"/><circle cx="44" cy="124" r="4.5" fill="#c98a4f" stroke="#6b4430" stroke-width="2"/><circle cx="60" cy="124" r="4.5" fill="#c98a4f" stroke="#6b4430" stroke-width="2"/>
 <circle cx="48" cy="131" r="1.8" fill="#2a1710"/><circle cx="56" cy="131" r="1.8" fill="#2a1710"/><ellipse cx="52" cy="136" rx="3.5" ry="2.6" fill="#f2c791"/>
</g>
<!-- bunting -->
<use href="#swag" fill="none" stroke="#6b4430" stroke-width="2"/>
<g><path d="M516 12l16 6-8 20z" fill="#ff8fab"/><path d="M552 19l16 5-8 20z" fill="#ffd34d"/><path d="M588 24l16 4-8 20z" fill="#7fd6a0"/><path d="M624 27l16 2-8 20z" fill="#6bb8ff"/><path d="M660 27l16-1-8 20z" fill="#ff8fab"/><path d="M696 24l16-4-8 20z" fill="#ffd34d"/><path d="M732 19l16-5-8 20z" fill="#7fd6a0"/></g>
<!-- rainbow + smiling clouds -->
<g transform="translate(470 40)">
 <path d="M10 120a100 100 0 01200 0" fill="none" stroke="#ff7a7a" stroke-width="14"/><path d="M24 120a86 86 0 01172 0" fill="none" stroke="#ffb74d" stroke-width="14"/><path d="M38 120a72 72 0 01144 0" fill="none" stroke="#ffe066" stroke-width="14"/><path d="M52 120a58 58 0 01116 0" fill="none" stroke="#7fd6a0" stroke-width="14"/><path d="M66 120a44 44 0 0188 0" fill="none" stroke="#6bb8ff" stroke-width="14"/><path d="M80 120a30 30 0 0160 0" fill="none" stroke="#b18cff" stroke-width="14"/>
 <g transform="translate(-6 96)"><path d="M10 44q-12 0-12-12t14-14q4-14 20-10 10-12 26 0 14-2 18 12 14 0 14 12t-14 12z" fill="#fff" stroke="#bcd8ee" stroke-width="3"/><circle cx="30" cy="30" r="2.4" fill="#2a1710"/><circle cx="46" cy="30" r="2.4" fill="#2a1710"/><path d="M34 35q4 4 8 0" fill="none" stroke="#2a1710" stroke-width="2" stroke-linecap="round"/><circle cx="26" cy="36" r="3" fill="#ffb3c8"/><circle cx="50" cy="36" r="3" fill="#ffb3c8"/></g>
 <g transform="translate(150 90)"><path d="M10 44q-12 0-12-12t14-14q4-14 20-10 10-12 26 0 14-2 18 12 14 0 14 12t-14 12z" fill="#fff" stroke="#bcd8ee" stroke-width="3"/><circle cx="30" cy="30" r="2.4" fill="#2a1710"/><circle cx="46" cy="30" r="2.4" fill="#2a1710"/><path d="M34 35q4 4 8 0" fill="none" stroke="#2a1710" stroke-width="2" stroke-linecap="round"/><circle cx="26" cy="36" r="3" fill="#ffb3c8"/><circle cx="50" cy="36" r="3" fill="#ffb3c8"/></g>
</g>
<!-- banner -->
<g><path d="M452 170l30 6-8 12 8 12-30 4z M730 160l-30 6 8 12-8 12 30 4z" fill="#f0a3b4" stroke="#6b4430" stroke-width="2"/><path d="M470 168Q590 196 712 160v36Q590 232 470 204z" fill="#ffc4cf" stroke="#6b4430" stroke-width="2.4"/>
<text font-family="Baloo, Segoe UI, sans-serif" font-weight="700" font-size="13.5" fill="#8a3550" text-anchor="middle"><textPath href="#bann" startOffset="50%" dy="14">Adventure Awaits! Let’s Explore!</textPath></text></g>
<!-- tree island with house -->
<g transform="translate(770 70)">
 <path d="M10 110q10-26 60-26t60 26q-20 22-60 22T10 110z" fill="#7bc77a" stroke="#6b4430" stroke-width="3"/><path d="M30 126q40 20 80 0l-10 16q-30 14-60 0z" fill="#b9825a" stroke="#6b4430" stroke-width="2.6"/>
 <rect x="62" y="40" width="12" height="46" fill="#a9703f" stroke="#6b4430" stroke-width="2.4"/>
 <circle cx="68" cy="30" r="34" fill="#7bc77a" stroke="#6b4430" stroke-width="3"/><circle cx="46" cy="44" r="20" fill="#8fd88a" stroke="#6b4430" stroke-width="2.6"/><circle cx="92" cy="44" r="20" fill="#8fd88a" stroke="#6b4430" stroke-width="2.6"/>
 <rect x="52" y="30" width="32" height="26" fill="#e8b27a" stroke="#6b4430" stroke-width="2.6"/><path d="M48 32l20-18 20 18z" fill="#e0614f" stroke="#6b4430" stroke-width="2.6" stroke-linejoin="round"/><rect x="62" y="38" width="12" height="14" fill="#fff3c4" stroke="#6b4430" stroke-width="2"/>
 <path d="M100 96l20-12M120 84l14-6" stroke="#6b4430" stroke-width="3"/><circle cx="136" cy="78" r="5" fill="#9fd6ff" stroke="#6b4430" stroke-width="2"/>
</g>
<!-- kite, lanterns, birds, notes, stars -->
<g transform="translate(905 22)"><path d="M0 0l16 20-16 22-16-22z" fill="#ff8fab" stroke="#6b4430" stroke-width="2.4"/><path d="M0 0v42M-16 20h32" stroke="#6b4430" stroke-width="1.6"/><path d="M0 42q-6 14 4 24t-2 22" fill="none" stroke="#6b4430" stroke-width="2"/></g>
<g><ellipse cx="860" cy="34" rx="11" ry="14" fill="#ff7a7a" stroke="#6b4430" stroke-width="2.4"/><path d="M860 20v-8M860 48v10" stroke="#6b4430" stroke-width="2"/><ellipse cx="970" cy="64" rx="9" ry="12" fill="#ffb74d" stroke="#6b4430" stroke-width="2.4"/><path d="M970 52v-8M970 76v8" stroke="#6b4430" stroke-width="2"/></g>
<g fill="#ffd34d" stroke="#e8a900" stroke-width="1.5"><path d="M700 100l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="M930 140l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/></g>
<!-- dandelions -->
<g stroke="#e9d8b8" stroke-width="2" fill="none"><circle cx="190" cy="205" r="14"/><path d="M190 219v18"/><circle cx="226" cy="214" r="10"/><path d="M226 224v14"/></g>
</svg>`;
const CATS = [['alphabet', 'Alphabet', 'எழுத்துகள்', '#fddb7a'], ['numbers', 'Numbers', 'எண்கள்', '#a0ddef'], ['colors', 'Colors', 'நிறங்கள்', '#fcb3cb'], ['shapes', 'Shapes', 'வடிவங்கள்', '#addca9'],
  ['stories', 'Stories', 'கதைகள்', '#dfbce4'], ['rhymes', 'Rhymes', 'பாடல்கள்', '#aee3d5'], ['games', 'Games', 'விளையாட்டு', '#fdbd86'], ['drawing', 'Drawing', 'வரைதல்', '#e9abd8']];
const CAT = Object.fromEntries(CATS.map((c) => [c[0], c]));
const BOOK_CAT = { 'b-abc': 'alphabet', 'b-vidya': 'games', 'b-chunnu': 'alphabet', 'b-dream': 'alphabet', 'b-tiny': 'drawing' };
const KEYWORDS = [['numbers', /number|count|math|digit|எண்/i], ['colors', /colou?r|paint|வண்ண/i], ['shapes', /shape|வடிவ/i], ['rhymes', /rhym|poem|song|பாடல்/i], ['stories', /stor|tale|கதை/i],
  ['games', /game|puzzle|brain|quiz|maze|விளையாட/i], ['drawing', /draw|trace|writ|pencil|sketch|வரை|எழுது|பயிற்சி/i], ['alphabet', /alphabet|abc|letter|vowel|எழுத்து/i]];
// which Explore page a shelf leads to ('' = the whole category grid)
const SHELF_EXPLORE = { alphabet: 'alphabet', numbers: 'numbers', colors: 'colors', shapes: 'shapes', games: '', drawing: '' };
// a 3D-style picture for every built-in activity tile
const ACT_ICON = { letterMatch: 'abc', missingLetter: 'puzzle', tamilLetters: 'book', count: 'abacus', pattern: 'balloon', memory: 'brain', animalPhoto: 'paw', threeD: 'globe', match: 'link', pictureId: 'magnifier', shapeName: 'gem', colourName: 'palette', maze: 'rabbit', jigsaw: 'puzzle', dots: 'pencil', add: 'plus', sub: 'minus', compare: 'scale', neighbours: 'numbers', multiply: 'multiply', bonds: 'star', clock: 'clock', oddOne: 'compass', biggest: 'elephant', picLetter: 'crayon', popLetter: 'balloon', buildWord: 'abc', numTrain: 'numbers', giveN: 'cherries', simon: 'rainbow', shadow: 'magnifier', shapeHunt: 'telescope', mixColours: 'palette', sketch: 'crayon', traceIt: 'pencil' };
const STORY_ICON = { crow: 'crow', lion: 'lion', hare: 'turtle', duck: 'duck', fox: 'fox' };
// the sorting games share one engine, so they are told apart by their id
const SORT_ICON = { 'vowel-sort': 'book', 'odd-even': 'multiply', 'shape-sort': 'gem', 'colour-sort': 'palette', 'group-sort': 'apple' };
const actIcon = (a) => `art/3di/${a.engine === 'story' ? STORY_ICON[a.id.split('-')[1]] || 'book' : SORT_ICON[a.id] || ACT_ICON[a.gen || a.engine] || 'star'}.png`;
const catOf = (b) => b.cat || BOOK_CAT[b.id] || (KEYWORDS.find(([, re]) => re.test(b.title || '')) || ['stories'])[0];

async function home(cat) {
  if (studio) { studio.destroy(); studio = null; }
  setTimeout(refileGuessed, 4000);
  stopSpeaking();
  const hiddenB = (await store.get('hiddenBuiltin')) || [];
  const books = [...BUILTIN.filter((b) => !hiddenB.includes(b.id)), ...(await store.books()).sort((a, b) => b.added - a.added)];
  const prog = {}; let totalStars = 0;
  for (const b of books) { prog[b.id] = await getProg(b.id); totalStars += Object.values(prog[b.id].done).reduce((s, v) => s + v, 0); }
  const ta = settings.ui === 'ta';
  const catBooks = cat ? books.filter((b) => catOf(b) === cat) : [];

  const fileInput = h('input', { type: 'file', accept: 'application/pdf,image/*,.pdf', multiple: true, style: 'display:none', onchange: (e) => { handleFiles([...e.target.files]); e.target.value = ''; } });
  const shelf = h('div', { class: 'tiles' + (cat ? '' : ' cats') }), pager = h('div', { class: 'pager' });
  let pageNo = 0;
  function layoutShelf() { // no scrolling: tiles fill the panel, extra ones go on the next page (◀ ▶)
    if (!shelf.isConnected) return;
    shelf.style.flex = '1 1 0'; shelf.style.height = '';
    const cs = getComputedStyle(shelf), pad = parseFloat(cs.paddingTop) * 2;
    const W = shelf.clientWidth - pad, H = shelf.clientHeight - pad; if (W < 50 || H < 50) return;
    const gap = 14, narrow = W < 560;
    const cols = !cat ? (narrow ? 2 : 4) : narrow ? 2 : W < 900 ? 3 : 4;
    const maxRows = !cat ? (narrow ? 4 : 2) : 3, minH = !cat ? (narrow ? 96 : 120) : 130;
    const rows = Math.max(1, Math.min(maxRows, Math.floor((H + gap) / (minH + gap))));
    const per = cols * rows, pages = Math.max(1, Math.ceil(items.length / per)); pageNo = Math.min(pageNo, pages - 1);
    const rowsUse = Math.min(rows, Math.ceil((items.length - pageNo * per) / cols));
    const tileH = Math.max(90, Math.min(300, Math.floor((H - gap * (rowsUse - 1)) / rowsUse)));
    shelf.style.gap = gap + 'px';
    shelf.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`; shelf.style.gridTemplateRows = `repeat(${rowsUse},${tileH}px)`; shelf.style.alignContent = 'start';
    shelf.style.flex = 'none'; shelf.style.height = (rowsUse * tileH + (rowsUse - 1) * gap + pad) + 'px';
    shelf.replaceChildren(...items.slice(pageNo * per, (pageNo + 1) * per));
    pager.style.display = pages > 1 ? '' : 'none';
    pager.replaceChildren(
      h('button', { class: 'round', disabled: pageNo === 0, onclick: () => { pageNo--; sfx.pop(); layoutShelf(); } }, '◀'),
      h('span', { class: 'pgdots' }, [...Array(pages).keys()].map((i) => h('i', { class: i === pageNo ? 'on' : '' }))),
      h('button', { class: 'round', disabled: pageNo >= pages - 1, onclick: () => { pageNo++; sfx.pop(); layoutShelf(); } }, '▶'));
  }
  const items = [];
  const cards = [];
  if (!cat) {
    for (const [k, en, tm, col] of CATS) {
      const n = books.filter((b) => catOf(b) === k).length;
      items.push(h('div', { class: 'tile ctile', style: `--c:${col}`, role: 'button', onclick: () => { sfx.pop(); home(k); } },
        h('img', { class: 'tile-art', src: `art/c_${k}.jpg`, alt: '' }),
        h('div', { class: 'tile-foot' }, h('div', { class: 'tile-title' }, ta ? tm : en), n ? h('span', { class: 'tile-n' }, n) : null),
        h('span', { class: 'tile-go' }, icon('chev'))));
    }
  } else {
    items.push(h('button', { class: 'tile addtile', style: '--c:#fff4d6', onclick: () => { sfx.pop(); fileInput.click(); } },
      icon('plus', 'big'), h('div', { class: 'tile-title' }, t('addBook')), h('div', { class: 'tile-sub' }, t('addHint'))));
    catBooks.forEach((b) => {
      const pr = prog[b.id], c = CAT[cat];
      const img = h('img', { class: 'tile-art cover', src: `art/c_${cat}.jpg`, alt: '' });
      const card = h('div', { class: 'tile', style: `--c:${c[3]}`, role: 'button', onclick: () => { sfx.pop(); openBook(b); } },
        img,
        h('div', { class: 'tile-foot' },
          h('div', { class: 'tile-title' }, b.title),
          h('div', { class: 'tile-meta' }, h('span', { class: 'pgs' }, ''), h('span', { class: 'stars' }, ''), b.cls ? h('span', { class: 'cls-chip' }, optLabel(CLASSES.find((x) => x[0] === b.cls) || ['', b.cls, b.cls])) : null),
          h('div', { class: 'bar' }, h('div', { class: 'barfill' }))),
        h('span', { class: 'tile-go' }, icon('chev')),
        pr.cert ? h('button', { class: 'tile-x', title: t('cert'), onclick: (e) => { e.stopPropagation(); showCertificate(b, pr); } }, icon('cup')) : null,
        h('button', { class: 'tile-x del', title: t('delete'), onclick: (e) => { e.stopPropagation(); delBook(b); } }, icon('close')),
        h('button', { class: 'tile-x dl', title: ta ? 'பதிவிறக்கு' : 'Download', onclick: (e) => { e.stopPropagation(); downloadBook(b); } }, dlIco()),
        !b.builtin ? h('button', { class: 'tile-x ed', title: ta ? 'விவரங்கள்' : 'Details', onclick: (e) => { e.stopPropagation(); bookDetails(b, false); } }, icon('pencil')) : null);
      items.push(card); cards.push({ b, card, pr, img });
    });
    if (cat in SHELF_EXPLORE) { // second tile: the picture cards and AR for this subject
      const x = exploreCategory(SHELF_EXPLORE[cat]);
      items.splice(1, 0, h('div', { class: 'tile xtile', role: 'button', onclick: () => { sfx.pop(); openExplore(x && x.id, { back: () => home(cat), home: () => home(), profile: () => settingsDialog(false) }); } },
        h('img', { class: 'tile-art cover icon3d', src: 'art/3di/rocket.png', alt: '' }),
        h('div', { class: 'tile-foot' }, h('div', { class: 'tile-title' }, ta ? '3D-இல் ஆராய்' : 'Explore in 3D'), h('div', { class: 'tile-meta' }, ta ? 'அட்டைகள் · AR' : 'Cards · AR')),
        h('span', { class: 'tile-go' }, icon('chev'))));
    }
    // the app's own playable activities for this shelf (letters, counting, memory…) sit beside the books
    const acts = await shelfActivities(cat).catch(() => []);
    acts.forEach((x) => items.push(h('div', { class: 'tile', style: `--c:${CAT[cat][3]}`, role: 'button', onclick: () => { sfx.pop(); openActivity(x.c, x.a, () => home(cat), acts); } },
      h('img', { class: 'tile-art cover icon3d', src: actIcon(x.a), alt: '' }),
      h('div', { class: 'tile-foot' }, h('div', { class: 'tile-title' }, x.title), h('div', { class: 'tile-meta' }, [1, 2, 3].map((i) => h('span', { class: 'a-mini' + (i <= x.p.best ? ' on' : '') }, icon('star'))))),
      h('span', { class: 'tile-go' }, icon('chev')))));
    (async () => { // real cover, page counts and stars fill in one by one
      for (const { b, card, pr, img } of cards) {
        try {
          const m = await ensureMeta(b);
          if (m.cover) { img.src = URL.createObjectURL(m.cover); img.classList.add('real'); }
          const done = Object.keys(pr.done).length;
          card.querySelector('.pgs').textContent = `${m.pages} ${t('pages')}`;
          card.querySelector('.stars').textContent = `★ ${Object.values(pr.done).reduce((s, v) => s + v, 0)}`;
          card.querySelector('.barfill').style.width = Math.round((done / m.pages) * 100) + '%';
        } catch (e) { console.warn('meta', b.id, e); }
      }
    })();
  }

  const drop = h('div', { class: 'drop' }, h('div', {}, icon('plus', 'big')), h('h2', {}, t('dropHere')));
  const nav = (ic, label, fn, on) => h('button', { class: 'side-b' + (on ? ' on' : ''), onclick: () => { sfx.pop(); fn(); } }, icon(ic), h('span', {}, label));
  const chipEl = h('button', { class: 'hello-chip', onclick: () => settingsDialog(false), title: t('settings') }, avatar(settings.avatar, 'hc-av'), h('span', {}, `${t('hi')},`, h('br'), h('b', {}, settings.name || '')));
  const top = cat
    ? h('header', { class: 'cat-head', style: `--head:${(exploreCategory(cat) || {}).head || { stories: '#9b5fd0', rhymes: '#1fae8e', games: '#ff8c42', drawing: '#d254b4' }[cat] || '#7c6cf2'}` }, h('button', { class: 'round', onclick: () => { sfx.pop(); home(); }, title: t('home') }, icon('home')),
        h('img', { src: `art/c_${cat}.jpg`, alt: '', class: 'cat-ic', style: `background:${CAT[cat][3]}` }),
        h('h1', {}, ta ? CAT[cat][2] : CAT[cat][1]), chipEl)
    : h('header', { class: 'hero' }, h('div', { class: 'hero-img' }, h('img', { class: 'hero-full', src: 'art/hero2.jpg', alt: '', onload: () => layoutShelf() }), h('img', { class: 'hero-wide', src: 'art/hero_wide.jpg', alt: '', onload: () => layoutShelf() }),
      h('div', { class: 'hero-deco', html: HERO_DECO }),
      h('div', { class: 'hero-txt' }, h('div', { class: 'hero-title' }, 'Little', h('br'), 'Learners ', piece('sun', 'hsun')), h('div', { class: 'hero-sub' }, 'Small steps…', h('br'), 'Big dreams! ', piece('heart', 'hheart'))), chipEl));
  root.replaceChildren(h('div', { class: 'home2' + (cat ? ' incat' : '') },
    h('nav', { class: 'side' },
      nav('home', ta ? 'முகப்பு' : 'Home', () => home(), !cat),
      nav('star', ta ? 'பரிசுகள்' : 'Rewards', () => rewardsDialog(books, prog, totalStars)),
      nav('gear', ta ? 'அமைப்பு' : 'Settings', () => settingsDialog(false)),
      nav('plus', ta ? 'சேர்' : 'Add', () => fileInput.click())),
    h('main', { class: 'hmain' }, top, shelf, pager),
    h('img', { class: 'floor', src: 'art/floor.jpg', alt: '', onload: () => layoutShelf() }),
    h('img', { class: 'teddy', src: 'art/teddy.jpg', alt: '' }), h('img', { class: 'plant', src: 'art/plant.jpg', alt: '' }),
    fileInput, drop));
  layoutShelf(); setTimeout(layoutShelf, 60);
  window.onresize = () => layoutShelf();

  // drag & drop upload (web)
  const hv = (on) => document.body.classList.toggle('dragging', on);
  window.ondragover = (e) => { e.preventDefault(); hv(true); };
  window.ondragleave = (e) => { if (!e.relatedTarget) hv(false); };
  window.ondrop = (e) => { e.preventDefault(); hv(false); handleFiles([...e.dataTransfer.files]); };
}

async function rewardsDialog(books, prog, totalStars) {
  const ta = settings.ui === 'ta';
  const metas = await Promise.all(books.map((b) => ensureMeta(b).catch(() => null)));
  const rows = books.map((b, k) => {
    const pr = prog[b.id], done = Object.keys(pr.done).length, N = (metas[k] && metas[k].pages) || done || 1, need = Math.ceil(N * 0.7);
    const stars = Object.values(pr.done).reduce((s, v) => s + v, 0); if (!pr.cert && done >= need && done > 0) { pr.cert = Date.now(); store.set(progKey(b.id), pr); } const earned = !!pr.cert;
    return h('button', { class: 'rw-row' + (earned ? ' got' : ''), onclick: () => { if (earned) { ov.remove(); showCertificate(b, pr); } } },
      h('span', { class: 'rw-main' }, h('span', { class: 'rw-t' }, b.title),
        h('span', { class: 'rw-bar' }, h('i', { style: `width:${Math.min(100, Math.round((done / N) * 100))}%` })),
        h('span', { class: 'rw-sub' }, earned ? (ta ? 'சான்றிதழ் பெற்றாய்! தொடு' : 'Certificate earned! Tap to open') : (ta ? `${done} / ${N} பக்கங்கள் · சான்றிதழுக்கு ${need} வேண்டும்` : `${done} / ${N} pages · certificate at ${need}`))),
      h('span', { class: 'rw-s' }, icon('star', 'tiny'), ` ${stars}`), earned ? icon('cup', 'rw-c') : h('span', { class: 'rw-c' }));
  });
  let pg = 0; const per = innerHeight < 620 ? 3 : 5, pages = Math.ceil(rows.length / per);
  const list = h('div', { class: 'rw-list' }), dots = h('span', { class: 'pgdots' });
  const prev = h('button', { class: 'btn alt', onclick: () => { pg--; draw(); } }, '◀'), next = h('button', { class: 'btn go', onclick: () => { pg++; draw(); } }, '▶');
  const draw = () => { list.replaceChildren(...rows.slice(pg * per, (pg + 1) * per)); prev.disabled = pg === 0; next.disabled = pg >= pages - 1; dots.replaceChildren(...[...Array(pages).keys()].map((k) => h('i', { class: k === pg ? 'on' : '' }))); };
  const ov = h('div', { class: 'overlay', onclick: (e) => e.target === ov && ov.remove() }, h('div', { class: 'popup form' },
    icon('star', 'rw-big'), h('h2', {}, (ta ? 'பரிசுகள்  ' : 'Rewards  ') + `★ ${totalStars}`), list,
    h('div', { class: 'popup-btns' }, pages > 1 ? prev : '', pages > 1 ? dots : '', pages > 1 ? next : h('button', { class: 'btn alt', onclick: () => ov.remove() }, '✖'))));
  draw(); document.body.append(ov);
}


/* ---------- my books: download the original file, and the parent's details (class, subject, language) ---------- */
const CLASSES = [['lkg', 'LKG', 'எல்.கே.ஜி'], ['ukg', 'UKG', 'யூ.கே.ஜி'], ['c1', '1st Standard', '1ம் வகுப்பு'], ['c2', '2nd Standard', '2ம் வகுப்பு']];
const SUBJECTS = [['tamil', 'Tamil', 'தமிழ்'], ['english', 'English', 'ஆங்கிலம்'], ['maths', 'Mathematics', 'கணிதம்'], ['drawing', 'Drawing', 'வரைதல்'], ['evs', 'EVS / Science', 'சுற்றுச்சூழல்'], ['rhymes', 'Rhymes & Songs', 'பாடல்கள்'], ['stories', 'Stories', 'கதைகள்'], ['other', 'Other', 'மற்றவை']];
const LANGS = [['ta', 'Tamil', 'தமிழ்'], ['en', 'English', 'ஆங்கிலம்'], ['both', 'Both', 'இரண்டும்']];
const optLabel = (x) => (settings.ui === 'ta' ? x[2] : x[1]);
const dlIco = () => { const d = document.createElement('span'); d.className = 'ico'; d.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#2d4a7a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 11l5 5 5-5M5 21h14"/></svg>'; return d; };
async function downloadBook(b) {   // the ORIGINAL uploaded file, untouched, with a readable file name
  const ta = settings.ui === 'ta';
  try {
    let blobs = b.blob ? [b.blob] : b.blobs ? b.blobs : [];
    if (!blobs.length && b.url) { const r = await fetch(b.url); if (!r.ok) throw new Error('http ' + r.status); blobs = [await r.blob()]; }
    if (!blobs.length) throw new Error('no file');
    const base = String(b.title || 'book').replace(/[\\/:*?"<>|…]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'book';
    blobs.forEach((bl, i) => {
      const ext = b.kind === 'img' ? (bl.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg') : 'pdf', a = document.createElement('a');
      a.href = URL.createObjectURL(bl); a.download = base + (blobs.length > 1 ? ' ' + (i + 1) : '') + '.' + ext; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
    chip('⬇ ' + (ta ? 'பதிவிறக்கம் தொடங்கியது' : 'Download started'));
  } catch (e) { console.error(e); chip('😕 ' + (ta ? 'இந்தப் புத்தகத்தைப் பதிவிறக்க முடியவில்லை' : 'Could not download this book'), false); }
}
function bookDetails(b, firstTime) {   // the parent chooses the class / subject / language (never guessed silently)
  const ta = settings.ui === 'ta', title = h('input', { class: 'inp', value: b.title || '' });
  const sel = (opts, val, none) => h('select', { class: 'inp sel' }, h('option', { value: '' }, none), ...opts.map((o) => h('option', { value: o[0], selected: o[0] === val }, optLabel(o))));
  const cl = sel(CLASSES, b.cls, ta ? '— வகுப்பைத் தேர்ந்தெடு —' : '— choose a class —'), sub = sel(SUBJECTS, b.subject, ta ? '— பாடம் —' : '— choose a subject —'), lg = sel(LANGS, b.lang, ta ? '— மொழி —' : '— language —');
  const shelfSel = h('select', { class: 'inp sel' }, ...CATS.map((c) => h('option', { value: c[0], selected: c[0] === catOf(b) }, ta ? c[2] : c[1])));
  const ov = h('div', { class: 'overlay' }, h('div', { class: 'popup form' },
    h('h2', {}, firstTime ? (ta ? 'புத்தகத்தைப் பற்றி சொல்லுங்கள்' : 'Tell us about this book') : (ta ? 'புத்தக விவரங்கள்' : 'Book details')),
    h('div', { class: 'form-body' }, h('label', {}, ta ? 'பெயர்' : 'Title'), title, h('label', {}, ta ? 'வகுப்பு' : 'Class'), cl, h('label', {}, ta ? 'பாடம்' : 'Subject'), sub, h('label', {}, ta ? 'மொழி' : 'Language'), lg, h('label', {}, ta ? 'அலமாரி' : 'Shelf'), shelfSel),
    h('div', { class: 'popup-btns' },
      h('button', { class: 'btn alt', onclick: () => ov.remove() }, firstTime ? (ta ? 'பிறகு' : 'Later') : icon('close')),
      h('button', { class: 'btn go', onclick: async () => {
        b.title = title.value.trim() || b.title; b.cls = cl.value || ''; b.subject = sub.value || ''; b.lang = lg.value || b.lang || '';
        if (shelfSel.value !== catOf(b)) { b.cat = shelfSel.value; b.catGuess = false; b.catDone = true; }
        await store.putBook(b); ov.remove(); home(catOf(b));
      } }, icon('tick')))));
  document.body.append(ov);
}

/* ---------- upload ---------- */
async function handleFiles(files) {
  if (!files.length) return;
  const pdfs = files.filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
  const imgs = files.filter((f) => /^image\//.test(f.type));
  if (!pdfs.length && !imgs.length) { chip(t('onlyPdf'), false); return; }
  const loader = kidLoader(t('magic'), ['star', 'rocket', 'balloon', 'flower', 'star']);
  document.body.append(loader);
  speak(QUEST.magic[settings.ui], settings.ui);
  try {
    const made = [], dupes = [];
    const have = await store.books();
    for (const b of have) if (!b.fp && b.blob) b.fp = await fingerprint(b.blob).catch(() => '');
    const known = new Map(have.filter((b) => b.fp).map((b) => [b.fp, b]));
    for (const b of BUILTIN) if (b.title) known.set('t:' + b.title.toLowerCase(), b);
    for (const f of [...pdfs]) {
      const fp = await fingerprint(f).catch(() => ''), hit = (fp && known.get(fp)) || known.get('t:' + prettify(f.name).toLowerCase());
      if (hit) { dupes.push(hit); pdfs.splice(pdfs.indexOf(f), 1); } else if (fp) known.set(fp, { title: prettify(f.name), fp, pending: true });
    }
    for (const f of pdfs) made.push({ id: 'u-' + Date.now() + Math.random().toString(36).slice(2, 6), title: prettify(f.name), kind: 'pdf', blob: f, fp: '', added: Date.now() });
    if (imgs.length) { imgs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); made.push({ id: 'u-' + Date.now() + 'i', title: prettify(imgs[0].name) + (imgs.length > 1 ? '…' : ''), kind: 'img', blobs: imgs, added: Date.now() }); }
    for (const b of made) { b.fp = await fingerprint(b.blob).catch(() => ''); await ensureMeta(b); const ok = await claudeShelf(b); if (!ok) { b.cat = await localShelf(b); b.catGuess = true; } if (b.cat === 'rhymes') { try { await scanRhymes(b, (f, n) => { const h2 = loader.querySelector('h2'); if (h2) h2.textContent = (settings.ui === 'ta' ? 'பாடல் பக்கங்களைத் தேடுகிறேன்… ' : 'Finding the first rhyme… ') + Math.min(n, f + 12) + '/' + n; }); } catch {} } await store.putBook(b); }
    loader.remove();
    if (!made.length && dupes.length) { await home(); dupeDialog(dupes[0]); return; }
    sfx.tada(); confetti(120);
    if (made.length) await shelfMoment(made[0]);            // Claude puts the book on its shelf (you see it fly there and hear which shelf)
    await home(made.length ? catOf(made[0]) : undefined);
    chip('🎉 ' + (settings.ui === 'ta' ? 'புத்தகம் தயார்!' : 'Your book is ready!'));
    if (made.length) bookDetails(made[0], true);
    speakSeq([{ text: QUEST.rLetsPlay[settings.ui], lang: settings.ui }]);
    if (dupes.length) dupeDialog(dupes[0]);
  } catch (e) {
    console.error(e); loader.remove(); chip('😕 ' + t('onlyPdf'), false);
  }
}

/* after an upload: the new book flies onto the shelf Claude chose, and the voice says which shelf it is */
async function shelfMoment(b) {
  const cat = catOf(b), c = CAT[cat], ta = settings.ui === 'ta', name = ta ? c[2] : c[1];
  const book = h('div', { class: 'fly-book', style: `--c:${c[3]}` }, h('img', { src: `art/c_${cat}.jpg`, alt: '' }), h('span', {}, b.title || ''));
  const shelf = h('div', { class: 'fly-shelf', style: `--c:${c[3]}` }, h('img', { src: `art/c_${cat}.jpg`, alt: '', class: 'cat-ic' }), h('b', {}, name));
  const msg = h('h2', {}, (ta ? 'Claude உன் புத்தகத்தை இங்கே வைத்தது: ' : 'Claude put your book on the shelf: ') + name);
  const ov = h('div', { class: 'overlay shelfmoment' }, h('div', { class: 'popup' }, msg, h('div', { class: 'fly-stage' }, book, shelf)));
  document.body.append(ov);
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('go')));
  const catKey = 'cat_' + cat;
  await Promise.all([speakSeq([{ text: QUEST.rBookOnShelf[settings.ui], lang: settings.ui }, { text: QUEST[catKey][settings.ui], lang: settings.ui }]), sleep(2600)]);
  ov.remove();
}

/* Claude (via the Happy Pages server on the parent's PC) looks at the new book and files it on the right shelf */
const claudeBase = () => { const u = (localStorage.getItem('hp.updurl') || '').replace(/\/$/, ''); return u || (location.port === '5190' ? '' : 'https://happy-pages-emyq.onrender.com'); };
async function claudeShelf(b) {
  const base = claudeBase(); if (base === null) return false;
  try {
    const src = await openSource(b), n = src.numPages, idx = [...new Set([0, 1, Math.floor(n / 3), Math.floor((2 * n) / 3), n - 1].filter((i) => i >= 0 && i < n))].slice(0, 5);
    const W = 300, c = document.createElement('canvas'); c.width = W * idx.length; c.height = Math.round(W * 1.42);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    for (let k = 0; k < idx.length; k++) { const pc = await src.render(idx[k], W); g.drawImage(pc, k * W, 0, W, pc.height * (W / pc.width)); }
    src.destroy && src.destroy();
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 150000);
    try {
      const res = await fetch(base + '/api/book', { method: 'POST', signal: ctl.signal, headers: { 'x-hp-key': window.__hpKey || '', 'x-hp-device': hpDevice() }, body: JSON.stringify({ title: b.title, image: c.toDataURL('image/jpeg', 0.8).split(',')[1] }) });
      if (res.status === 401) { chip((settings.ui === 'ta' ? 'Claude ஆசிரியருக்கு நிர்வாகி அனுமதி தேவை. குறியீடு: ' : 'This phone needs the admin to approve the Claude teacher. Code: ') + hpDevice(), false); return false; }
      if (!res.ok) return false; const r = await res.json();
      if (!(r && CAT[r.category])) return false;
      b.cat = r.category; b.catGuess = false; b.catDone = true;
      if (r && r.title && r.title.length < 60) b.title = r.title;
      if (r && r.summary) b.about = r.summary;
      return true;
    } finally { clearTimeout(to); }
  } catch (e) { console.warn('claudeShelf', e); return false; }
}
/* No Claude (offline, sleeping server, phone not approved yet): still look at the pages ourselves so a drawing never lands on Stories */
async function localShelf(b) {
  const byTitle = KEYWORDS.find(([, re]) => re.test(b.title || ''));
  if (byTitle) return byTitle[0];
  try {
    const src = await openSource(b), n = src.numPages, idx = [...new Set([0, Math.floor(n / 2), n - 1])].filter((i) => i >= 0 && i < n);
    let words = 0, text = '', ink = 0, col = 0, px = 0;
    for (const i of idx) {
      const items = await src.text(i).catch(() => []); const str = items.map((x) => x.str).join(' '); text += ' ' + str; words += str.split(/\s+/).filter((w) => w.length > 1).length;
      const c = await src.render(i, 160), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let k = 0; k < d.length; k += 4) { px++; const mx = Math.max(d[k], d[k + 1], d[k + 2]), mn = Math.min(d[k], d[k + 1], d[k + 2]); if (mx < 170) ink++; if (mx - mn > 60) col++; }
    }
    src.destroy && src.destroy();
    const byText = KEYWORDS.find(([k, re]) => k !== 'stories' && (text.match(new RegExp(re.source, 'gi')) || []).length >= 2); if (byText && words > 6) return byText[0];
    const perPage = words / idx.length;
    if (perPage < 12) return 'drawing';                 // a picture with (almost) no words: a drawing / colouring page
    if (perPage > 40) return 'stories';
    return ink / px < 0.2 && col / px < 0.08 ? 'drawing' : 'stories';
  } catch { return b.kind === 'img' ? 'drawing' : 'stories'; }
}
/* A rhymes book: Claude looks at all its pages (12 at a time) and keeps only the pages that really hold a rhyme. The others (cover, name boxes, notes, QR pages, exercises) are never shown. */
async function scanRhymes(b, onProgress) {
  const base = claudeBase(); if (base === null) return false;
  const src = await openSource(b), n = src.numPages, keep = []; let ok = true;
  try {
    for (let f = 0; f < n && ok; f += 12) {
      const idx = Array.from({ length: Math.min(12, n - f) }, (_, k) => f + k), W = 250, cols = 4, rows = Math.ceil(idx.length / cols);
      const c = document.createElement('canvas'), H = Math.round(W * 1.42); c.width = W * cols; c.height = H * rows;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      for (let k = 0; k < idx.length; k++) {
        const pc = await src.render(idx[k], W), x = (k % cols) * W, y = Math.floor(k / cols) * H; g.drawImage(pc, x, y, W, Math.min(H, pc.height * (W / pc.width)));
        g.strokeStyle = '#999'; g.strokeRect(x, y, W, H); g.fillStyle = '#e02020'; g.fillRect(x, y, 46, 30); g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.fillText(String(idx[k] + 1), x + 6, y + 23);
      }
      if (onProgress) onProgress(f, n);
      try {
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 100000);
        const res = await fetch(base + '/api/scan', { method: 'POST', signal: ctl.signal, headers: { 'x-hp-key': window.__hpKey || '', 'x-hp-device': hpDevice() }, body: JSON.stringify({ title: b.title, from: f + 1, to: f + idx.length, image: c.toDataURL('image/jpeg', 0.8).split(',')[1] }) });
        if (!res.ok) { ok = false; break; }
        clearTimeout(to); const r = await res.json(); for (const p of r.rhymePages || []) if (Number.isInteger(p) && p >= f + 1 && p <= f + idx.length) keep.push(p - 1);
      } catch { ok = false; }
    }
  } finally { src.destroy && src.destroy(); }
  if (!ok || !keep.length) { b.scanTried = Date.now(); return false; }
  b.rhymePages = [...new Set(keep)].sort((a, c) => a - c); return true;
}
// shows only the chosen pages as if they were the whole book (page numbers, progress and the certificate all count just these)
const virtualSrc = (src, pages) => ({ ...src, numPages: pages.length, phys: (i) => pages[i], render: (i, w) => src.render(pages[i], w), text: (i) => src.text(pages[i]), ocr: src.ocr && ((i, ...a) => src.ocr(pages[i], ...a)) });
let refiled = false;   // books filed by our own guess get Claude's opinion later, once Claude is reachable
async function refileGuessed() {
  if (refiled) return; refiled = true;
  try {
    for (const b of await store.books()) {
      if (!(b.catGuess || (!b.catDone && (!b.cat || b.cat === 'stories')))) continue;
      if (await claudeShelf(b)) await store.putBook(b); else break;
    }
  } catch {}
}
async function fingerprint(blob) {
  const buf = await blob.slice(0, 262144).arrayBuffer(), d = new Uint8Array(buf);
  let a = 2166136261, c = 5381; for (let i = 0; i < d.length; i++) { a = Math.imul(a ^ d[i], 16777619); c = ((c * 33) ^ d[i]) >>> 0; }
  return `${blob.size}:${(a >>> 0).toString(36)}${c.toString(36)}`;
}
function dupeDialog(b) {
  const ta = settings.ui === 'ta';
  const ov = h('div', { class: 'overlay' }, h('div', { class: 'popup dupe' },
    h('div', { class: 'popup-mascot' }, avatar(settings.avatar)),
    h('h2', {}, ta ? 'இந்தப் புத்தகம் ஏற்கனவே இருக்கிறது!' : 'This book is already here!'),
    h('p', { class: 'dupe-p' }, ta ? 'முகப்பில் இந்த இடத்தில் உள்ளது:' : 'You can find it on Home:'),
    h('div', { class: 'dupe-path' }, icon('home'), h('span', {}, ta ? 'முகப்பு' : 'Home'), icon('chev'), icon('learn'), h('b', {}, b.title)),
    h('div', { class: 'popup-btns' },
      h('button', { class: 'btn alt', onclick: () => ov.remove() }, icon('close')),
      h('button', { class: 'btn', onclick: () => { ov.remove(); openBook(b); } }, icon('tick')))));
  document.body.append(ov); sfx.pop();
  speak(ta ? 'இந்தப் புத்தகம் ஏற்கனவே இருக்கிறது!' : 'This book is already in your app!', settings.ui);
}
const prettify = (n) => n.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\b(final|a4|pdf)\b/gi, '').replace(/\s+/g, ' ').trim() || 'My Book';

async function delBook(b) {
  if (!confirm(t('confirmDel') + '\n' + b.title)) return;
  if (b.builtin) { const hd = (await store.get('hiddenBuiltin')) || []; if (!hd.includes(b.id)) hd.push(b.id); await store.set('hiddenBuiltin', hd); }
  else await store.delBook(b.id);
  await store.del(progKey(b.id)); await store.del('meta:' + b.id); home();
}

/* No Claude to ask? Skip the front pages (cover, "this book belongs to", notes, contents) by reading their text; a picture-only page is never skipped blindly. */
async function localRhymeStart(src) {
  const FRONT = /belongs|name\s*:|class\s*:|\bsec\b|kindly|parents|contents|index|preface|copyright|rhymes book|junior nursery|www\.|\.com|certificate|acknowledg|redistribute|free to copy|licen[cs]e|appropriate credit|table of|sl\.?\s*no|page number|all rights|published|edition|isbn|introduction|dedicat|foreword|how to use|about this book|teachers? note|\bterm\s*\d|author|printed|\bpart\s*[a-z0-9]\b/i;
  try {
    for (let i = 0; i < Math.min(src.numPages, 10); i++) {
      const its = await src.text(i).catch(() => []), str = its.map((x) => x.str).join(' ');
      if (!its.length) continue;                       // no text layer: cannot tell, look at the next page
      if (FRONT.test(str)) continue;                   // front matter
      if (str.split(/\s+/).filter((w) => w.length > 1).length >= 6) return i;   // the first page with real words
    }
  } catch {}
  return 0;
}


/** a playful loading card: bouncing pictures, floating shapes and a shimmering bar (instead of one plain spinning icon) */
function kidLoader(text, set = ['balloon', 'star', 'flower', 'heart', 'cloud']) {
  const float = ['star', 'heart', 'bubble', 'flower', 'balloon', 'star'];
  const floaters = float.map((k, i) => h('span', { class: 'kl-float', style: `left:${6 + i * 16}%;animation-delay:${(i * 0.6).toFixed(1)}s` }, piece(k)));
  return h('div', { class: 'overlay' }, h('div', { class: 'popup kl' }, ...floaters,
    h('div', { class: 'kl-row' }, ...set.map((k, i) => h('span', { class: 'kl-pic', style: `animation-delay:${(i * 0.18).toFixed(2)}s` }, piece(k)))),
    h('h2', {}, text), h('div', { class: 'kl-bar' }, h('i', {}))));
}

/* ---------- open a book ---------- */
async function openBook(b) {
  const loader = kidLoader(t('loading'), catOf(b) === 'rhymes' ? ['star', 'cloud', 'heart', 'flower', 'star'] : ['balloon', 'flower', 'star', 'heart', 'cloud']);
  document.body.append(loader);
  try {
    let src = await openSource(b);
    // a rhymes book opens on its FIRST REAL RHYME (the cover, 'this book belongs to', notes... come before it); every page is still there, in order, with ◀ to go back
    if (catOf(b) === 'rhymes' && !(b.rhymePages && b.rhymePages.length) && Date.now() - (b.scanTried || 0) > 600000) {
      const h2 = loader.querySelector('h2'), say = settings.ui === 'ta' ? 'பாடல் பக்கங்களைத் தேடுகிறேன்… ' : 'Finding the first rhyme… ';
      h2.textContent = say; try { await scanRhymes(b, (f, n) => { h2.textContent = say + Math.min(n, f + 12) + '/' + n; }); } catch {} await store.putBook(b);
    }
    let progress = await getProg(b.id);
    let start = 0;
    if (catOf(b) === 'rhymes') start = b.rhymePages && b.rhymePages.length ? Math.max(0, Math.min(...b.rhymePages, src.numPages - 1)) : await localRhymeStart(src);
    loader.remove();
    window.ondragover = window.ondrop = window.ondragleave = null;
    studio = openStudio(root, {
      book: b, src, startPage: start, progress, cat: catOf(b),
      onExit: () => { src.destroy(); home(); },
      onSaveProgress: (p) => store.set(progKey(b.id), p),
      onCertificate: () => showCertificate(b, progress),
    });
  } catch (e) { console.error(e); loader.remove(); chip('😕 ' + t('onlyPdf'), false); }
}

/* ---------- settings / onboarding ---------- */
/** Help & feedback for grown-ups: one message to us (shown on the Monitor dashboard). Nothing but the message, an optional contact, the app version and the browser name is sent. */
/** Backup: progress, stars, settings, names and the photo, as one small file the grown-up keeps. Books are NOT in it (they are big): upload them again from the original PDFs. */
async function backupSave() {
  const ta = settings.ui === 'ta';
  try {
    const out = { app: 'happy-pages-backup', v: 1, at: new Date().toISOString(), settings: JSON.parse(localStorage.getItem('hp.settings') || '{}'), kv: {}, skipped: 0 };
    for (const k of await store.keys()) { const v = await store.get(k); if (v == null || v instanceof Blob || v instanceof ArrayBuffer) { out.skipped++; continue; } let j; try { j = JSON.stringify(v); } catch { out.skipped++; continue; } if (j.length > 1500000) { out.skipped++; continue; } out.kv[k] = v; }
    const blob = new Blob([JSON.stringify(out)], { type: 'application/json' }), a = h('a', { href: URL.createObjectURL(blob), download: `happy-pages-backup-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    chip(ta ? 'காப்புப்பிரதி சேமிக்கப்பட்டது' : `Backup saved (${Object.keys(out.kv).length} items). Books are not included.`);
  } catch (e) { console.error(e); chip(ta ? 'காப்புப்பிரதி சேமிக்க முடியவில்லை' : 'Could not save the backup', false); }
}
function backupRestore() {
  const ta = settings.ui === 'ta', f = h('input', { type: 'file', accept: '.json,application/json', style: 'position:fixed;left:-9999px;opacity:0' }); document.body.append(f);
  f.onchange = async () => {
    const file = f.files[0]; f.remove(); if (!file) return;
    try {
      if (file.size > 25e6) throw new Error('too big');
      const d = JSON.parse(await file.text());
      if (!d || d.app !== 'happy-pages-backup' || d.v !== 1 || typeof d.kv !== 'object' || typeof d.settings !== 'object') throw new Error('not a Happy Pages backup');
      const keys = Object.keys(d.kv).filter((k) => typeof k === 'string' && k.length < 120);
      if (!confirm(ta ? `${keys.length} பொருட்களை மீட்டெடுக்கவா? தற்போதைய முன்னேற்றம் மாற்றப்படும்.` : `Restore ${keys.length} items from this backup? Current progress will be replaced.`)) return;
      for (const k of keys) await store.set(k, d.kv[k]);
      const keep = JSON.parse(localStorage.getItem('hp.settings') || '{}'); localStorage.setItem('hp.settings', JSON.stringify({ ...keep, ...d.settings }));
      chip(ta ? 'மீட்டெடுக்கப்பட்டது' : 'Restored. Reloading…'); setTimeout(() => location.reload(), 900);
    } catch (e) { console.error(e); chip(ta ? 'இது சரியான காப்புப்பிரதி கோப்பு அல்ல' : 'That is not a valid Happy Pages backup file', false); }
  };
  f.click();
}
function supportDialog() {
  const ta0 = settings.ui === 'ta';
  const msg = h('textarea', { class: 'inp', rows: 4, maxlength: 1500, placeholder: ta0 ? 'என்ன பிரச்சினை, அல்லது உங்கள் யோசனை என்ன? (பெரியவர்கள் எழுதவும்)' : 'What went wrong, or what would you like? (a grown-up, please)', style: 'width:100%;resize:none' });
  const contact = h('input', { class: 'inp', type: 'text', maxlength: 120, autocomplete: 'off', placeholder: ta0 ? 'பதில் பெற மின்னஞ்சல் / எண் (விரும்பினால்)' : 'Email or phone for a reply (optional)', style: 'width:100%' });
  let ov; const close = () => ov.remove(), send = h('button', { class: 'btn go', onclick: async () => {
    const m = msg.value.trim(); if (m.length < 3) { msg.focus(); return; }
    send.disabled = true;
    try {
      const ver = await fetch('version.json').then((r) => r.json()).then((v) => v.version).catch(() => '');
      const r = await fetch(claudeBase() + '/api/support', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ msg: m, contact: contact.value.trim(), ver, ua: navigator.userAgent.slice(0, 160) }) });
      if (!r.ok) throw new Error(r.status);
      chip(ta0 ? 'நன்றி! செய்தி அனுப்பப்பட்டது.' : 'Thank you! Your message was sent.'); close();
    } catch { send.disabled = false; chip(ta0 ? 'அனுப்ப முடியவில்லை. இணையத்தைப் பார்த்து மீண்டும் முயலவும்.' : 'Could not send. Check the internet and try again.', false); }
  } }, ta0 ? 'அனுப்பு' : 'Send');
  ov = h('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': ta0 ? 'உதவி மற்றும் கருத்து' : 'Help and feedback' }, h('div', { class: 'popup form' },
    h('h2', {}, ta0 ? 'உதவி / கருத்து' : 'Help & feedback'), msg, contact,
    h('p', { style: 'font-size:13px;opacity:.7;margin:6px 0' }, ta0 ? 'குழந்தையின் பெயர் அல்லது தனிப்பட்ட விவரங்களை எழுத வேண்டாம். செய்தி, ஆப் பதிப்பு, உலாவியின் பெயர் மட்டும் அனுப்பப்படும்.' : 'Please do not write a child\'s name or personal details. Only your message, the app version and the browser name are sent.'),
    h('div', { class: 'popup-btns' }, h('button', { class: 'btn alt', onclick: close }, ta0 ? 'மூடு' : 'Close'), send)));
  document.body.append(ov); msg.focus();
}
function settingsDialog(first) {
  const name = h('input', { class: 'inp', type: 'text', maxlength: 18, value: settings.name, placeholder: t('yourName'), autocomplete: 'off' });
  let th = settings.theme || 'garden', av = avatarKey(settings.avatar), vc = settings.voice, ui = settings.ui, snd = settings.sound;
  const avRow = h('div', { class: 'avrow' });
  const ta0 = settings.ui === 'ta';
  const mascotBox = h('div', { class: 'popup-mascot' }, avatar(av));
  const draw = () => {
    avRow.replaceChildren(...[...(hasPhoto() ? ['photo'] : []), ...AVATAR_KEYS].map((a) => h('button', { class: 'av' + (a === av ? ' sel' : ''), title: a, onclick: () => { av = a; mascotBox.replaceChildren(avatar(av)); draw(); sfx.pop(); } }, avatar(a))));
    vbtns.replaceChildren(
      h('button', { class: 'seg who' + (vc === 'girl' ? ' on' : ''), onclick: () => { vc = 'girl'; settings.voice = 'girl'; saveSettings(); draw(); demo(); } }, kid('girl', 'sm'), h('span', {}, t('girl'))),
      h('button', { class: 'seg who' + (vc === 'boy' ? ' on' : ''), onclick: () => { vc = 'boy'; settings.voice = 'boy'; saveSettings(); draw(); demo(); } }, kid('boy', 'sm'), h('span', {}, t('boy'))));
    lbtns.replaceChildren(
      h('button', { class: 'seg' + (ui === 'en' ? ' on' : ''), onclick: () => { ui = 'en'; settings.ui = settings.teach = 'en'; saveSettings(); draw(); demo(); } }, 'English'),
      h('button', { class: 'seg' + (ui === 'ta' ? ' on' : ''), onclick: () => { ui = 'ta'; settings.ui = settings.teach = 'ta'; saveSettings(); draw(); demo(); } }, 'தமிழ்'));
    thbtns.replaceChildren(
      h('button', { class: 'theme' + (th === 'custom' ? ' on' : ''), onclick: () => pickOwn() }, h('span', { class: 'th-pic', style: 'background:#f1ecff' }, icon('plus')), h('span', { class: 'th-n' }, ta0 ? 'என் படம்' : 'My photo')),
      ...Object.entries(THEMES).map(([k, v]) => h('button', { class: 'theme' + (th === k ? ' on' : ''), onclick: () => { th = k; settings.theme = k; applyTheme(); draw(); sfx.pop(); } }, h('span', { class: 'th-pic', style: `background:${v.bg}` }, piece(THEME_ART[k][0])), h('span', { class: 'th-n' }, v.name))));
    sbtn.replaceChildren(h('button', { class: 'seg snd' + (snd ? ' on' : ''), onclick: () => { snd = !snd; settings.sound = snd; draw(); if (snd) sfx.pop(); } }, icon('speaker'), h('span', {}, snd ? 'ON' : 'OFF')));
  };
  const pickOwn = () => {
    const f = h('input', { type: 'file', accept: 'image/*', style: 'position:fixed;left:-9999px;opacity:0' }); document.body.append(f);
    f.onchange = async () => {
      const file = f.files[0]; f.remove(); if (!file) return;
      const bmp = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      await store.set('themeimg', c.toDataURL('image/jpeg', 0.85));
      th = 'custom'; settings.theme = 'custom'; await applyTheme(); draw(); sfx.ding();
    };
    f.click();
  };
  const pickFace = () => {
    const f = h('input', { type: 'file', accept: 'image/*', style: 'position:fixed;left:-9999px;opacity:0' }); document.body.append(f);
    f.onchange = async () => {
      const file = f.files[0]; f.remove(); if (!file) return;
      try {
        const bmp = await createImageBitmap(file);
        const url = await cropDialog(bmp); if (!url) return;
        await store.set('avatarimg', url); setPhoto(url);
        av = 'photo'; mascotBox.replaceChildren(avatar(av)); draw(); sfx.ding();
      } catch (e) { console.error(e); chip(t('onlyPdf'), false); }
    };
    f.click();
  };
  const demo = () => speak(QUEST.hello[ui], ui);
  const vbtns = h('div', { class: 'segs' }), lbtns = h('div', { class: 'segs' }), thbtns = h('div', { class: 'segs wrapsegs' }), sbtn = h('div', { class: 'segs' });
  draw();
  let ov; const close = () => ov.remove();
  const save = () => {
    settings.name = name.value.trim(); settings.avatar = av; settings.voice = vc; settings.ui = ui; settings.sound = snd; settings.teach = ui; settings.theme = th; saveSettings(); close(); sfx.ding(); home();
    if (first) speak(QUEST.hello[ui], ui);
  };
  // three small steps (no scrolling): 1 you, 2 languages, 3 look & grown-ups — ◀ ▶ at the bottom
  let stepI = 0;
  const lab = (x) => h('label', {}, x);
  const grownBox = !first ? h('div', { class: 'grown' }, h('div', { class: 'gtitle' }, t('grownups')),
    h('button', { class: 'btn alt sm', onclick: async () => { close(); const b = BUILTIN[0]; showCertificate(b, await getProg(b.id), true); } }, t('previewCert')),
    h('input', { class: 'inp upd', placeholder: ta0 ? 'அப்டேட் முகவரி (எ.கா. http://192.168.1.5:5190)' : 'Update address (e.g. http://192.168.1.5:5190)', value: localStorage.getItem('hp.updurl') || '', onchange: (e) => localStorage.setItem('hp.updurl', e.target.value.trim().replace(/\/$/, '')) }),
    h('button', { class: 'btn alt sm', onclick: () => checkUpdate(true) }, ta0 ? 'அப்டேட் பார்' : 'Check for updates'),
    h('button', { class: 'btn alt sm', onclick: () => supportDialog() }, ta0 ? 'உதவி / கருத்து' : 'Help & feedback'),
    h('button', { class: 'btn alt sm', onclick: () => backupSave() }, ta0 ? 'காப்புப்பிரதி சேமி' : 'Save a backup'),
    h('button', { class: 'btn alt sm', onclick: () => backupRestore() }, ta0 ? 'காப்புப்பிரதியை மீட்டெடு' : 'Restore a backup'),
    h('button', { class: 'btn alt sm', onclick: async () => { if (!confirm(t('resetProg') + '?')) return; for (const k of ['b-abc', 'b-vidya', 'b-chunnu', 'b-dream', 'b-tiny']) await store.del(progKey(k)); for (const b of await store.books()) await store.del(progKey(b.id)); close(); home(); } }, t('resetProg'))) : null;
  const panels = [
    () => [name, avRow, lab(ta0 ? 'குரல்' : 'Voice'), vbtns],
    () => [lab(t('language')), lbtns, lab(t('sound')), sbtn],
    () => [lab(ta0 ? 'பின்னணி' : 'Background'), thbtns, grownBox],
  ];
  const body = h('div', { class: 'form-body' }), nav = h('div', { class: 'popup-btns' });
  const paint = () => {
    body.replaceChildren(...panels[stepI]().filter(Boolean));
    nav.replaceChildren(
      !first && stepI === 0 ? h('button', { class: 'btn alt', onclick: close }, '✖') : h('button', { class: 'btn alt', disabled: stepI === 0, onclick: () => { stepI--; paint(); } }, '◀'),
      h('span', { class: 'pgdots' }, panels.map((_, k) => h('i', { class: k === stepI ? 'on' : '' }))),
      stepI < panels.length - 1 ? h('button', { class: 'btn go', onclick: () => { stepI++; paint(); sfx.pop(); } }, '▶') : h('button', { class: 'btn go', onclick: save }, (first ? t('start') : t('save')) + ' ✔'));
  };
  const wide = innerWidth >= 760 && innerHeight >= 760;
  if (wide) { // ONE popup (profile card style): everything visible at once, no steps, no scrolling
    const stat = (ic, n, lbl) => h('div', { class: 'pf-stat' }, icon(ic), h('b', {}, n), h('span', {}, lbl));
    const sBooks = h('b', {}, '–'), sActs = h('b', {}, '–'), sStars = h('b', {}, '–');
    (async () => {
      try {
        const bs = [...BUILTIN, ...(await store.books())]; let acts = 0, stars = 0, opened = 0;
        for (const b of bs) { const pr = await getProg(b.id); const n = Object.keys(pr.done).length; acts += n; stars += Object.values(pr.done).reduce((x, y) => x + y, 0); if (n || pr.last) opened++; }
        sBooks.textContent = opened; sActs.textContent = acts; sStars.textContent = stars;
      } catch {}
    })();
    const row = (l, el) => h('div', { class: 'prow' }, h('label', {}, l), el);
    const pen = h('button', { class: 'pf-pen', title: ta0 ? 'என் படம்' : 'My photo', onclick: () => pickFace() }, icon('pencil'));
    const left = h('div', { class: 'pf-left' },
      h('div', { class: 'pf-av' }, mascotBox, pen),
      name,
      h('div', { class: 'pf-tag' }, ta0 ? 'கற்றுக்கொள், வளர்ந்துகொள்!' : 'Keep learning, keep growing!', ' ', icon('star', 'tiny')),
      h('div', { class: 'pf-stats' }, h('div', { class: 'pf-sh' }, icon('cup'), h('span', {}, ta0 ? 'என் சாதனைகள்' : 'My Learning Stats')),
        h('div', { class: 'pf-sr' },
          h('div', { class: 'pf-stat' }, icon('learn'), sBooks, h('span', {}, ta0 ? 'புத்தகங்கள்' : 'Books')),
          h('div', { class: 'pf-stat' }, icon('star'), sActs, h('span', {}, ta0 ? 'பக்கங்கள்' : 'Pages done')),
          h('div', { class: 'pf-stat' }, icon('cup'), sStars, h('span', {}, ta0 ? 'நட்சத்திரங்கள்' : 'Stars')))));
    const right = h('div', { class: 'pf-right' },
      avRow,
      row(ta0 ? 'குரல்' : 'Voice', vbtns), row(t('language'), lbtns), row(t('sound'), sbtn),
      h('label', { class: 'pf-bl' }, ta0 ? 'பின்னணி' : 'Background'), thbtns, grownBox);
    const ovw = h('div', { class: 'overlay' }, h('div', { class: 'popup profile' },
      !first ? h('button', { class: 'pf-x', onclick: close }, icon('close')) : null,
      h('h2', {}, first ? (ta0 ? 'மகிழ்ச்சிப் பக்கங்களுக்கு வரவேற்கிறோம்!' : 'Welcome to Happy Pages!') : (ta0 ? 'என் சுயவிவரம்' : 'My Profile')),
      h('div', { class: 'pf-grid' }, left, right),
      h('div', { class: 'popup-btns' }, !first ? h('button', { class: 'btn alt', onclick: close }, icon('close')) : null, h('button', { class: 'btn go', onclick: save }, (first ? t('start') : t('save')) + ' ✔'))));
    ov = ovw; document.body.append(ov); setTimeout(() => !name.value && name.focus(), 100);
    return;
  }
  ov = h('div', { class: 'overlay' }, h('div', { class: 'popup form' },
    mascotBox,
    h('h2', {}, first ? 'Welcome to Happy Pages!' : t('settings')), body, nav));
  paint();
  document.body.append(ov);
  setTimeout(() => name.focus(), 100);
}


/* ---------- crop a photo into a round avatar: drag to move, slider to zoom ---------- */
function cropDialog(bmp) {
  return new Promise((resolve) => {
    const ta = settings.ui === 'ta', V = 280, S = 256;
    const cv = h('canvas', { width: V, height: V, class: 'crop-cv' }), g = cv.getContext('2d');
    let zoom = 1, ox = 0, oy = 0;
    const base = Math.max(V / bmp.width, V / bmp.height);
    const clamp = () => { const w = bmp.width * base * zoom, hh = bmp.height * base * zoom; ox = Math.min(0, Math.max(V - w, ox)); oy = Math.min(0, Math.max(V - hh, oy)); };
    const center = () => { ox = (V - bmp.width * base * zoom) / 2; oy = (V - bmp.height * base * zoom) / 2; };
    center();
    const paint = () => { g.clearRect(0, 0, V, V); g.drawImage(bmp, ox, oy, bmp.width * base * zoom, bmp.height * base * zoom); };
    let drag = null;
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, ox, oy }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (!drag) return; ox = drag.ox + (e.clientX - drag.x); oy = drag.oy + (e.clientY - drag.y); clamp(); paint(); });
    cv.addEventListener('pointerup', () => { drag = null; });
    const sl = h('input', { type: 'range', min: 1, max: 3, step: 0.01, value: 1, class: 'crop-sl', oninput: (e) => { const old = zoom, cx = (V / 2 - ox) / (bmp.width * base * old), cy = (V / 2 - oy) / (bmp.height * base * old); zoom = +e.target.value; ox = V / 2 - cx * bmp.width * base * zoom; oy = V / 2 - cy * bmp.height * base * zoom; clamp(); paint(); } });
    const done = (ok) => { ov.remove(); if (!ok) return resolve(null); const o = document.createElement('canvas'); o.width = o.height = S; o.getContext('2d').drawImage(cv, 0, 0, V, V, 0, 0, S, S); resolve(o.toDataURL('image/jpeg', 0.9)); };
    const ov = h('div', { class: 'overlay', style: 'z-index:400' }, h('div', { class: 'popup crop' },
      h('h2', {}, ta ? 'படத்தை வெட்டு' : 'Crop your photo'),
      h('div', { class: 'crop-box' }, cv, h('div', { class: 'crop-ring' })),
      h('p', { class: 'crop-hint' }, ta ? 'இழுத்து நகர்த்து · ஸ்லைடரால் பெரிதாக்கு' : 'Drag to move · slide to zoom'),
      sl,
      h('div', { class: 'popup-btns' }, h('button', { class: 'btn alt', onclick: () => done(false) }, '✖'), h('button', { class: 'btn go', onclick: () => done(true) }, (ta ? 'சரி' : 'Use photo')))));
    document.body.append(ov); paint();
  });
}


/* ---------- updates: "what's new" after an update + "new version" popup ---------- */
const vnum = (v) => String(v || '0').split('.').map((x) => +x || 0);
const newer = (a, b) => { const x = vnum(a), y = vnum(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
function updatePopup({ title, version, notes, btn, onGo }) {
  const ta = settings.ui === 'ta';
  const ov = h('div', { class: 'overlay', style: 'z-index:420' }, h('div', { class: 'popup update' },
    h('div', { class: 'popup-mascot' }, icon('sparkle')),
    h('h2', {}, title), h('div', { class: 'upd-v' }, 'v' + version),
    h('ul', { class: 'upd-list' }, (notes || []).map((n) => h('li', {}, n))),
    h('div', { class: 'popup-btns' }, h('button', { class: 'btn alt', onclick: () => ov.remove() }, ta ? 'பிறகு' : 'Later'), h('button', { class: 'btn go', onclick: () => { ov.remove(); onGo && onGo(); } }, btn))));
  document.body.append(ov); sfx.tada(); confetti(80);
}
async function checkUpdate(manual) {
  const ta = settings.ui === 'ta';
  try {
    const mine = await (await fetch('version.json', { cache: 'no-store' })).json();
    const base = claudeBase() || '';
    if (!base) { if (manual) chip(ta ? 'அப்டேட் முகவரியை முதலில் எழுது' : 'Type the update address first', false); return; }
    const remote = await (await fetch(base + '/version.json?' + Date.now(), { cache: 'no-store' })).json();
    if (newer(remote.version, mine.version)) updatePopup({ title: ta ? 'புதிய அப்டேட் தயார்!' : 'A new update is ready!', version: remote.version, notes: remote.notes, btn: ta ? 'அப்டேட் செய்' : 'Update now', onGo: () => { const u = remote.page || base + '/get';   // the update button opens the download page (version, what's new, install steps)
       (window.Capacitor ? window.open(u, '_system') : (location.href = u)); } });
    else if (manual) chip(ta ? 'நீங்கள் புதிய பதிப்பில் இருக்கிறீர்கள்' : 'You already have the latest version');
  } catch (e) { if (manual) chip(ta ? 'அப்டேட் சர்வரை அடைய முடியவில்லை' : 'Could not reach the update address', false); }
}
async function whatsNew() {
  try {
    const mine = await (await fetch('version.json', { cache: 'no-store' })).json();
    const seen = localStorage.getItem('hp.seenver');
    if (seen !== mine.version) {
      localStorage.setItem('hp.seenver', mine.version);
      const ta = settings.ui === 'ta';
      updatePopup({ title: ta ? 'அப்டேட் ஆகிவிட்டது!' : 'Happy Pages is updated!', version: mine.version, notes: mine.notes, btn: ta ? 'சரி, போகலாம்!' : "Let's go!" });
    }
  } catch {}
}

/* ---------- certificate ---------- */
function drawCertificate(book, prog, stars, bg) {
  const W = 1600, H = 1200, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const F = '"Baloo","Segoe UI","Nirmala UI",sans-serif';
  g.drawImage(bg, 0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const fit = (txt, size, maxW, weight = 800) => { let s = size; g.font = `${weight} ${s}px ${F}`; while (g.measureText(txt).width > maxW && s > 28) { s -= 3; g.font = `${weight} ${s}px ${F}`; } return s; };
  // child's name
  const nm = settings.name || 'Little Star';
  fit(nm, 104, 760);
  const gr = g.createLinearGradient(0, 540, 0, 630); gr.addColorStop(0, '#3b82d6'); gr.addColorStop(1, '#1f55a8');
  g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = '#fff'; g.strokeText(nm, 800, 580); g.fillStyle = gr; g.fillText(nm, 800, 580);
  // book title in rainbow letters
  const title = book.title, rb = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#0ea5e9', '#8b5cf6', '#ec4899'];
  const ts = fit('\u201C' + title + '\u201D', 80, 800);
  const chars = ['\u201C', ...Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(title), (s) => s.segment), '\u201D'];   // whole Tamil letters, not loose marks const widths = chars.map((ch) => g.measureText(ch).width); const total = widths.reduce((a, b) => a + b, 0);
  g.textAlign = 'left'; let x = 800 - total / 2, ci = 0;
  chars.forEach((ch, i) => { g.lineWidth = 8; g.strokeStyle = '#fff'; g.strokeText(ch, x, 748); g.fillStyle = ch === ' ' ? '#000' : rb[ci++ % rb.length]; g.fillText(ch, x, 748); x += widths[i]; });
  g.textAlign = 'center';
  // stars + date
  g.fillStyle = '#3a2a1a'; fit(`${stars} ${t('certStars')}`, 44, 520, 700); g.fillText(`${stars} ${t('certStars')}`, 800, 889);
  const ds = new Date(prog.cert || Date.now()).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  fit(ds, 40, 250, 700); g.fillStyle = '#3a2a1a'; g.fillText(ds, 630, 1083);
  return c;
}
async function showCertificate(book, prog, preview) {
  await document.fonts.load('800 40px Baloo').catch(() => {}); await document.fonts.load('700 40px Baloo', 'சாதனை').catch(() => {});
  const stars = Object.values(prog.done).reduce((s, v) => s + v, 0) || (preview ? 30 : 0);
  const bg = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = 'art/cert_bg.jpg'; });
  const c = drawCertificate(book, prog.cert ? prog : { ...prog, cert: Date.now() }, stars, bg);
  c.className = 'certimg';
  const url = c.toDataURL('image/png');
  const ov = h('div', { class: 'overlay cert' }, h('div', { class: 'popup wide certpop' }, c,
    h('div', { class: 'popup-btns' },
      h('a', { class: 'btn go', href: url, download: `certificate-${(settings.name || 'star').replace(/\s+/g, '-')}.png` }, '⬇️ ' + t('download')),
      h('button', { class: 'btn gold', onclick: () => { const w = window.open('', '_blank'); if (w) { w.document.write(`<img src="${url}" style="width:100%" onload="print()">`); w.document.close(); } else chip('Allow pop-ups to print', false); } }, '🖨️ ' + t('print')),
      h('button', { class: 'btn alt', onclick: () => ov.remove() }, t('close')))));
  document.body.append(ov);
  sfx.tada(); confetti(260); setTimeout(() => confetti(120), 500);
  speak(QUEST.congrats[settings.ui], settings.ui);
}

/* ---------- Android back button ---------- */
const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
if (capApp && capApp.addListener) {
  capApp.addListener('backButton', () => {
    const ovs = document.querySelectorAll('.overlay');
    if (ovs.length) { ovs[ovs.length - 1].remove(); return; }
    if (studio && studio.exit) { studio.exit(); return; }
    capApp.exitApp();
  });
}

/* ---------- boot ---------- */
(async () => {
  document.addEventListener('pointerdown', () => { /* unlock audio on first touch */ }, { once: true });
  try { setPhoto(await store.get('avatarimg')); } catch {}
  applyTheme();
  await home();
  if (!settings.name) settingsDialog(true); else { whatsNew(); checkUpdate(false); }
})();
