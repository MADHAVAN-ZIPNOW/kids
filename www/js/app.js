// app.js — home screen, bookshelf, upload, settings, certificate
import { h, $, store, settings, saveSettings, t, sleep, rnd, isTamil } from './core.js';
import { speak, stopSpeaking } from './voice.js';
import { QUEST } from './phrases.js';
import { sfx, confetti, chip, celebrate } from './fx.js';
import { openSource } from './source.js';
import { openStudio } from './studio.js';

const root = $('#app');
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
  garden: { name: '🌸 Flowers', bg: 'linear-gradient(160deg,#ffe3f3,#e7ffe3 55%,#fff6d6)', em: ['🌸', '🌼', '🌷', '🌺', '🌻', '🦋', '🐝', '🌹', '🪻', '🐞'], base: '🌷🌻🌸🌼🌺🌷🌻' },
  robot: { name: '🐱🤖 Robot Cat', bg: 'linear-gradient(160deg,#d7efff,#b9e0ff 55%,#fff6d6)', em: ['🐱', '🤖', '🔔', '🚪', '🥮', '🚁', '⭐', '☁️', '🎈', '🪁'], base: '🐱🤖🔔🥮🐱🚁' },
  kungfu: { name: '🥋 Kung-Fu Kid', bg: 'linear-gradient(160deg,#ffe9c9,#ffd0c0 55%,#fff1c9)', em: ['🥋', '🐼', '🏮', '🐉', '🥢', '⛩️', '🎋', '🍜', '🥷', '⭐'], base: '🏮🐼⛩️🥋🐉🏮' },
  bobby: { name: '🐶 Bobby Puppy', bg: 'linear-gradient(160deg,#e9f7d4,#d4f0ff 55%,#fff0d0)', em: ['🐶', '🦴', '🐕', '🐾', '🎾', '🏠', '🐩', '🥎', '🌳', '☀️'], base: '🐶🦴🐕🐾🐩🌳' },
  explorer: { name: '🗺️ Explorer & Monkey', bg: 'linear-gradient(160deg,#d9f5d0,#fdf0c0 55%,#ffe0d0)', em: ['🎒', '🗺️', '🐒', '🧭', '🦜', '🌴', '🔦', '⛰️', '🐢', '🍌'], base: '🎒🐒🌴🗺️🦜🌴' },
  space: { name: '🚀 Space', bg: 'linear-gradient(160deg,#c9d4ff,#e0d0ff 55%,#ffe0f3)', em: ['🚀', '🌙', '⭐', '🪐', '👽', '🛸', '☄️', '🌟', '🌍', '✨'], base: '🪐🚀🌙🛸🌍⭐' },
  sea: { name: '🐠 Ocean', bg: 'linear-gradient(160deg,#c9f0ff,#c0e8ff 55%,#e0fff0)', em: ['🐠', '🐳', '🐙', '🐬', '🦀', '🐚', '🫧', '🐡', '🦈', '🐢'], base: '🐙🐚🦀🐠🐳🐚' },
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
  const th = THEMES[settings.theme] || THEMES.garden;
  document.documentElement.style.background = document.body.style.background = th.bg;
  let L = document.getElementById('theme-bg'); if (!L) { L = h('div', { id: 'theme-bg', class: 'bg theme' }); document.body.prepend(L); }
  L.replaceChildren(
    ...th.em.map((e, i) => h('span', { class: 'float', style: `left:${(i * 10 + (i % 3) * 3) % 94}%;animation-delay:${-i * 2.3}s;animation-duration:${15 + (i % 4) * 4}s;font-size:${30 + (i % 3) * 14}px` }, e)),
    h('div', { class: 'theme-base' }, th.base));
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
async function home() {
  if (studio) { studio.destroy(); studio = null; }
  stopSpeaking();
  const books = [...BUILTIN, ...(await store.books()).sort((a, b) => b.added - a.added)];
  const prog = {}; let totalStars = 0;
  for (const b of books) { prog[b.id] = await getProg(b.id); totalStars += Object.values(prog[b.id].done).reduce((s, v) => s + v, 0); }

  const fileInput = h('input', { type: 'file', accept: 'application/pdf,image/*,.pdf', multiple: true, style: 'display:none', onchange: (e) => { handleFiles([...e.target.files]); e.target.value = ''; } });
  const shelf = h('div', { class: 'shelf' });
  const addCard = h('button', { class: 'card add', onclick: () => { sfx.pop(); fileInput.click(); } },
    h('div', { class: 'add-plus' }, '➕'), h('div', { class: 'card-title' }, t('addBook')), h('div', { class: 'card-sub' }, t('addHint')));
  shelf.append(addCard);

  const cards = books.map((b) => {
    const pr = prog[b.id];
    const card = h('div', { class: 'card book', style: `--tilt:${(Math.random() * 3 - 1.5).toFixed(1)}deg` },
      h('div', { class: 'cover' }, h('div', { class: 'cover-ph' }, '📖')),
      h('div', { class: 'card-title' }, b.title),
      h('div', { class: 'card-sub meta' }, h('span', { class: 'pgs' }, ''), h('span', { class: 'stars' }, '')),
      h('div', { class: 'bar' }, h('div', { class: 'barfill' })),
      h('div', { class: 'card-btns' },
        h('button', { class: 'btn go', onclick: () => { sfx.pop(); openBook(b); } }, '▶ ' + t('play')),
        pr.cert ? h('button', { class: 'btn gold', title: t('cert'), onclick: () => showCertificate(b, pr) }, '🏆') : null,
        !b.builtin ? h('button', { class: 'btn alt sm', title: t('delete'), onclick: () => delBook(b) }, '🗑') : null),
      h('div', { class: 'tag' }, b.builtin ? t('sample') : t('yours')));
    card.querySelector('.cover').addEventListener('click', () => openBook(b));
    shelf.append(card);
    return { b, card, pr };
  });
  // fill covers lazily, one at a time (keeps the UI snappy)
  (async () => {
    for (const { b, card, pr } of cards) {
      try {
        const m = await ensureMeta(b); if (!card.isConnected) return;
        const url = URL.createObjectURL(m.cover);
        card.querySelector('.cover').replaceChildren(h('img', { src: url, alt: b.title }));
        const done = Object.keys(pr.done).length;
        card.querySelector('.pgs').textContent = `${m.pages} ${t('pages')}`;
        card.querySelector('.stars').textContent = `⭐ ${Object.values(pr.done).reduce((s, v) => s + v, 0)}`;
        card.querySelector('.barfill').style.width = Math.round((done / m.pages) * 100) + '%';
      } catch (e) { console.warn('cover', b.id, e); }
    }
  })();

  const drop = h('div', { class: 'drop' }, h('div', {}, '📥'), h('h2', {}, t('dropHere')));
  root.replaceChildren(h('div', { class: 'home' }, bgLayer(),
    h('header', { class: 'h-top' },
      h('div', { class: 'logo' }, [...'Happy Pages'].map((c, i) => h('span', { style: `animation-delay:${i * 0.09}s` }, c === ' ' ? ' ' : c)), h('span', { class: 'logo-e' }, '✨')),
      h('div', { class: 'h-right' },
        h('div', { class: 'pill' }, `⭐ ${totalStars}`),
        h('button', { class: 'avatar', onclick: () => settingsDialog(false), title: t('settings') }, settings.avatar))),
    h('div', { class: 'hello' },
      h('div', { class: 'hello-e' }, '🦉'),
      h('div', { class: 'bubble' }, `${t('hi')} ${settings.name || '🙂'}! ${settings.ui === 'ta' ? 'இன்று என்ன விளையாடலாம்?' : 'What shall we play today?'}`)),
    h('h2', { class: 'sec' }, t('myBooks')), shelf, fileInput, drop));

  // drag & drop upload (web)
  const hv = (on) => document.body.classList.toggle('dragging', on);
  window.ondragover = (e) => { e.preventDefault(); hv(true); };
  window.ondragleave = (e) => { if (!e.relatedTarget) hv(false); };
  window.ondrop = (e) => { e.preventDefault(); hv(false); handleFiles([...e.dataTransfer.files]); };
}

/* ---------- upload ---------- */
async function handleFiles(files) {
  if (!files.length) return;
  const pdfs = files.filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
  const imgs = files.filter((f) => /^image\//.test(f.type));
  if (!pdfs.length && !imgs.length) { chip(t('onlyPdf'), false); return; }
  const loader = h('div', { class: 'overlay' }, h('div', { class: 'popup' }, h('div', { class: 'popup-mascot spin' }, '🪄'), h('h2', {}, t('magic')), h('div', { class: 'dots' }, '✨ ✨ ✨')));
  document.body.append(loader);
  speak(QUEST.magic[settings.ui], settings.ui);
  try {
    const made = [];
    for (const f of pdfs) made.push({ id: 'u-' + Date.now() + Math.random().toString(36).slice(2, 6), title: prettify(f.name), kind: 'pdf', blob: f, added: Date.now() });
    if (imgs.length) { imgs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); made.push({ id: 'u-' + Date.now() + 'i', title: prettify(imgs[0].name) + (imgs.length > 1 ? '…' : ''), kind: 'img', blobs: imgs, added: Date.now() }); }
    for (const b of made) { await ensureMeta(b); await store.putBook(b); }
    loader.remove(); sfx.tada(); confetti(120);
    await home();
    chip('🎉 ' + (settings.ui === 'ta' ? 'புத்தகம் தயார்!' : 'Your book is ready!'));
    speak(QUEST.ready[settings.ui], settings.ui);
  } catch (e) {
    console.error(e); loader.remove(); chip('😕 ' + t('onlyPdf'), false);
  }
}
const prettify = (n) => n.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\b(final|a4|pdf)\b/gi, '').replace(/\s+/g, ' ').trim() || 'My Book';

async function delBook(b) {
  if (!confirm(t('confirmDel') + '\n' + b.title)) return;
  await store.delBook(b.id); await store.del(progKey(b.id)); await store.del('meta:' + b.id); home();
}

/* ---------- open a book ---------- */
async function openBook(b) {
  const loader = h('div', { class: 'overlay' }, h('div', { class: 'popup' }, h('div', { class: 'popup-mascot spin' }, '📖'), h('h2', {}, t('loading'))));
  document.body.append(loader);
  try {
    const src = await openSource(b);
    const progress = await getProg(b.id);
    loader.remove();
    const start = Math.min(progress.last || 0, src.numPages - 1);
    window.ondragover = window.ondrop = window.ondragleave = null;
    studio = openStudio(root, {
      book: b, src, startPage: start, progress,
      onExit: () => { src.destroy(); home(); },
      onSaveProgress: (p) => store.set(progKey(b.id), p),
      onCertificate: () => showCertificate(b, progress),
    });
  } catch (e) { console.error(e); loader.remove(); chip('😕 ' + t('onlyPdf'), false); }
}

/* ---------- settings / onboarding ---------- */
function settingsDialog(first) {
  const name = h('input', { class: 'inp', type: 'text', maxlength: 18, value: settings.name, placeholder: t('yourName'), autocomplete: 'off' });
  let th = settings.theme || 'garden', av = settings.avatar, vc = settings.voice, ui = settings.ui, snd = settings.sound, tc = settings.teach || 'auto';
  const avRow = h('div', { class: 'avrow' });
  const draw = () => {
    avRow.replaceChildren(...AVATARS.map((a) => h('button', { class: 'av' + (a === av ? ' sel' : ''), onclick: () => { av = a; draw(); sfx.pop(); } }, a)));
    vbtns.replaceChildren(
      h('button', { class: 'seg' + (vc === 'girl' ? ' on' : ''), onclick: () => { vc = 'girl'; settings.voice = 'girl'; draw(); demo(); } }, '👧 ' + t('girl')),
      h('button', { class: 'seg' + (vc === 'boy' ? ' on' : ''), onclick: () => { vc = 'boy'; settings.voice = 'boy'; draw(); demo(); } }, '👦 ' + t('boy')));
    lbtns.replaceChildren(
      h('button', { class: 'seg' + (ui === 'en' ? ' on' : ''), onclick: () => { ui = 'en'; settings.ui = 'en'; draw(); } }, 'English'),
      h('button', { class: 'seg' + (ui === 'ta' ? ' on' : ''), onclick: () => { ui = 'ta'; settings.ui = 'ta'; draw(); } }, 'தமிழ்'));
    thbtns.replaceChildren(h('button', { class: 'seg' + (th === 'custom' ? ' on' : ''), onclick: () => pickOwn() }, '🖼️ My picture'), ...Object.entries(THEMES).map(([k, v]) => h('button', { class: 'seg' + (th === k ? ' on' : ''), onclick: () => { th = k; settings.theme = k; applyTheme(); draw(); sfx.pop(); } }, v.name)));
    tbtns.replaceChildren(...[['auto', t('auto')], ['en', 'English'], ['ta', 'தமிழ்'], ['both', t('both')]].map(([k, l]) => h('button', { class: 'seg' + (tc === k ? ' on' : ''), onclick: () => { tc = k; settings.teach = k; draw(); } }, l)));
    sbtn.replaceChildren(h('button', { class: 'seg' + (snd ? ' on' : ''), onclick: () => { snd = !snd; settings.sound = snd; draw(); } }, snd ? '🔊 ON' : '🔇 OFF'));
  };
  const pickOwn = () => {
    const f = h('input', { type: 'file', accept: 'image/*' });
    f.onchange = async () => {
      const file = f.files[0]; if (!file) return;
      const bmp = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      await store.set('themeimg', c.toDataURL('image/jpeg', 0.85));
      th = 'custom'; settings.theme = 'custom'; await applyTheme(); draw(); sfx.ding();
    };
    f.click();
  };
  const demo = () => speak(QUEST.hello[ui], ui);
  const vbtns = h('div', { class: 'segs' }), lbtns = h('div', { class: 'segs' }), tbtns = h('div', { class: 'segs' }), thbtns = h('div', { class: 'segs wrapsegs' }), sbtn = h('div', { class: 'segs' });
  draw();
  const close = () => ov.remove();
  const save = () => {
    settings.name = name.value.trim(); settings.avatar = av; settings.voice = vc; settings.ui = ui; settings.sound = snd; settings.teach = tc; settings.theme = th; saveSettings(); close(); sfx.ding(); home();
    if (first) speak(QUEST.hello[ui], ui);
  };
  const ov = h('div', { class: 'overlay' }, h('div', { class: 'popup form' },
    h('div', { class: 'popup-mascot' }, first ? '🦉' : settings.avatar),
    h('h2', {}, first ? 'Welcome to Happy Pages! 🎉' : t('settings')),
    name, avRow,
    h('label', {}, '🗣️'), vbtns, h('label', {}, '🌐 ' + t('language')), lbtns, h('label', {}, '🎓 ' + t('teachLang')), tbtns, h('label', {}, '🎨 Background'), thbtns, h('label', {}, '🔔 ' + t('sound')), sbtn,
    !first ? h('div', { class: 'grown' }, h('div', { class: 'gtitle' }, '👨‍👩‍👧 ' + t('grownups')),
      h('button', { class: 'btn alt sm', onclick: async () => { close(); const b = BUILTIN[0]; showCertificate(b, await getProg(b.id), true); } }, '🏆 ' + t('previewCert')),
      h('button', { class: 'btn alt sm', onclick: async () => { if (!confirm(t('resetProg') + '?')) return; for (const k of ['b-abc', 'b-vidya', 'b-chunnu', 'b-dream', 'b-tiny']) await store.del(progKey(k)); for (const b of await store.books()) await store.del(progKey(b.id)); close(); home(); } }, '♻️ ' + t('resetProg')),
      null) : null,
    h('div', { class: 'popup-btns' }, !first ? h('button', { class: 'btn alt', onclick: close }, t('cancel')) : null, h('button', { class: 'btn go', onclick: save }, (first ? t('start') : t('save')) + ' ▶'))));
  document.body.append(ov);
  setTimeout(() => name.focus(), 100);
}

/* ---------- certificate ---------- */
function drawCertificate(book, prog, stars) {
  const W = 1600, H = 1130, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const F = '"Baloo","Segoe UI","Nirmala UI",sans-serif';
  const bgG = g.createLinearGradient(0, 0, W, H); bgG.addColorStop(0, '#fff8e1'); bgG.addColorStop(1, '#ffeef8'); g.fillStyle = bgG; g.fillRect(0, 0, W, H);
  // rainbow border
  const cols = ['#ff6b6b', '#ff9f45', '#ffd93d', '#6bcb77', '#4d96ff', '#9b5de5'];
  cols.forEach((col, i) => { g.strokeStyle = col; g.lineWidth = 12; g.strokeRect(24 + i * 11, 24 + i * 11, W - 48 - i * 22, H - 48 - i * 22); });
  g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(100, 100, W - 200, H - 200);
  // scattered stars & balloons
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const dec = [['⭐', 170, 190, 70], ['🎈', 1430, 200, 90], ['🌈', 190, 760, 100], ['🦄', 1410, 760, 100], ['✨', 800, 150, 60], ['🎉', 1250, 120, 70], ['🌟', 350, 130, 56], ['🎈', 150, 560, 70], ['⭐', 1470, 560, 70]];
  for (const [e, x, y, s] of dec) { g.font = `${s}px "Segoe UI Emoji","Noto Color Emoji"`; g.fillText(e, x, y); }
  g.fillStyle = '#e11d74'; g.font = `800 92px ${F}`; g.fillText(t('certTitle') === 'Certificate of Achievement' ? 'Certificate of Achievement' : 'Certificate of Achievement', W / 2, 235);
  g.fillStyle = '#7c3aed'; g.font = `700 52px ${F}`; g.fillText('சாதனைச் சான்றிதழ்', W / 2, 308);
  g.fillStyle = '#555'; g.font = `600 38px ${F}`; g.fillText('This certificate is proudly given to  •  இந்தச் சான்றிதழ் வழங்கப்படுகிறது', W / 2, 380);
  const nm = settings.name || 'Little Star';
  g.fillStyle = '#2563eb'; g.font = `800 150px ${F}`; g.fillText(nm, W / 2, 505);
  g.strokeStyle = '#f59e0b'; g.lineWidth = 6; g.beginPath(); g.moveTo(400, 575); g.lineTo(W - 400, 575); g.stroke();
  g.fillStyle = '#555'; g.font = `600 44px ${F}`; g.fillText('for completing the book  •  புத்தகத்தை முடித்ததற்காக', W / 2, 640);
  g.fillStyle = '#16a34a'; g.font = `800 82px ${F}`;
  let title = book.title; while (g.measureText(title).width > W - 360 && title.length > 8) title = title.slice(0, -2); if (title !== book.title) title += '…';
  g.fillText('“' + title + '”', W / 2, 725);
  g.fillStyle = '#f59e0b'; g.font = `700 54px ${F}`; g.fillText(`${'⭐'.repeat(Math.min(5, Math.max(1, Math.ceil(stars / 3))))}  ${stars} ${t('certStars')}`, W / 2, 810);
  g.fillStyle = '#e11d74'; g.font = `700 46px ${F}`; g.fillText('We are so proud of you!  •  உன்னைப் பற்றி பெருமைப்படுகிறோம்!', W / 2, 885);
  // rosette
  g.font = '120px "Segoe UI Emoji","Noto Color Emoji"'; g.fillText('🏅', 800, 985);
  g.fillStyle = '#555'; g.font = `600 34px ${F}`; g.textAlign = 'left'; g.fillText(new Date(prog.cert || Date.now()).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }), 170, 1000);
  g.textAlign = 'right'; g.fillText('🦉 Happy Pages Owl', W - 170, 1000);
  return c;
}
async function showCertificate(book, prog, preview) {
  await document.fonts.load('800 40px Baloo').catch(() => {}); await document.fonts.load('700 40px Baloo', 'சாதனை').catch(() => {});
  const stars = Object.values(prog.done).reduce((s, v) => s + v, 0) || (preview ? 30 : 0);
  const c = drawCertificate(book, prog.cert ? prog : { ...prog, cert: Date.now() }, stars);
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
  applyTheme();
  await home();
  if (!settings.name) settingsDialog(true);
})();
