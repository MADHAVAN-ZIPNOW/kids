// explore.js — the Explore section: category grid → picture cards → one thing up close (sound, animation, info) → camera AR view.
import { h, store, settings, saveSettings, rnd } from './core.js';
import { speak, speakSeq, stopSpeaking } from './voice.js';
import { sfx, confetti, chip } from './fx.js';
import { EXPLORE } from './explore-data.js';

const ta = () => settings.ui === 'ta';
const nm = (x) => (ta() ? x.ta : x.en);
const tr = (en, tm) => (ta() ? tm : en);
let root = null, hooks = {}, leave = null, trail = [];

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const idOf = (c, x) => c.id + ':' + x.k;
const byId = (id) => { const [c, k] = id.split(':'), cat = EXPLORE.find((y) => y.id === c), item = cat && cat.items.find((y) => y.k === k); return item ? [cat, item] : null; };
const loadViewer = () => import('../vendor/model-viewer.min.js').catch((e) => console.warn('3d viewer', e));

/* ---------- line icons for the bars and round buttons ---------- */
const P = {
  back: '<path d="M15 5l-7 7 7 7"/>', home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" fill="currentColor"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z" fill="currentColor"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="currentColor"/><circle cx="12" cy="13" r="3.5" stroke="#8b7cf6" fill="none"/>',
  cup: '<path d="M8 4h8v5a4 4 0 01-8 0zM8 6H4c0 3 1.5 4.5 4.5 4.5M16 6h4c0 3-1.5 4.5-4.5 4.5M12 13v4M8 20h8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>',
  sound: '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>', info: '<path d="M12 11v7M12 6.5v.01" stroke-width="3.4"/>',
  star: '<path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.8 6.4 20l1.3-6.2L3 9.5l6.3-.7z"/>',
  help: '<path d="M9 9a3 3 0 115 2.2c-1.3.8-2 1.3-2 2.8M12 18v.01" stroke-width="3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>', cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
};
const ic = (n) => h('span', { class: 'x-ic', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${P[n]}</svg>` });

/* ---------- pictures ---------- */
const SHAPE = {
  circle: '<circle cx="50" cy="50" r="40"/>', square: '<rect x="12" y="12" width="76" height="76" rx="12"/>',
  triangle: '<path d="M50 12L90 84H10z"/>', rectangle: '<rect x="6" y="24" width="88" height="52" rx="10"/>',
  star: '<path d="M50 8l12 27 29 3-22 20 7 29-26-15-26 15 7-29L9 38l29-3z"/>',
  heart: '<path d="M50 88C9 58 8 26 29 17c11-4 18 2 21 10 3-8 10-14 21-10 21 9 20 41-21 71z"/>',
  oval: '<ellipse cx="50" cy="50" rx="44" ry="31"/>', diamond: '<path d="M50 6l40 44-40 44-40-44z"/>',
};
const SHADE = { circle: ['#8ee36a', '#2e9e2a'], square: ['#6ab8ff', '#1e62c8'], triangle: ['#ff7b72', '#d6231f'], rectangle: ['#ffc05c', '#e67610'], star: ['#ffe66b', '#eea400'], heart: ['#ff8fc0', '#e0256e'], oval: ['#c69bff', '#7a3ed0'], diamond: ['#6fe8e0', '#0f9a9a'] };
let uid = 0;
function shapeArt(kind) {   // a glossy solid: a darker copy underneath gives the thickness, a soft highlight on top
  const [a, b] = SHADE[kind], g = 'sg' + (++uid), body = SHAPE[kind];
  return h('span', { class: 'x-art', html: `<svg viewBox="0 0 100 106"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><g transform="translate(0 6)" fill="${b}" stroke="${b}" stroke-width="3" stroke-linejoin="round" style="filter:brightness(.72)">${body}</g><g fill="url(#${g})" stroke="${a}" stroke-width="2" stroke-linejoin="round">${body}</g><ellipse cx="38" cy="34" rx="12" ry="7" fill="#fff" opacity=".45" transform="rotate(-30 38 34)"/></svg>` });
}
function art(x) {
  if (x.shape) return shapeArt(x.shape);
  if (x.num) return h('span', { class: 'x-art x-num' }, h('b', {}, String(x.num)), h('span', { class: 'x-count', style: `--n:${x.num > 5 ? 5 : x.num}` }, Array.from({ length: x.num }, () => h('img', { src: x.thing, alt: '', loading: 'lazy' }))));
  if (x.hex) return h('span', { class: 'x-art x-blob' }, h('i', { style: `--h:${x.hex}` }), h('img', { src: x.thing, alt: '', loading: 'lazy' }));
  if (x.letter) return h('span', { class: 'x-art x-letter' }, h('b', {}, x.letter), h('img', { src: x.img, alt: '', loading: 'lazy' }));
  return h('span', { class: 'x-art' + (x.photo ? ' x-photo' : x.img.endsWith('.svg') ? ' x-flag' : '') }, h('img', { src: x.img, alt: '', loading: 'lazy' }));
}
// the flat picture stands in while a model loads (colours and shapes are tiny, so they need none)
const poster = (x) => (x.img && !x.hex ? { poster: x.img } : {});
const spin = (x) => (x.shape ? {} : { 'auto-rotate': '', 'auto-rotate-delay': '0', 'rotation-per-second': '24deg' });
// a card with a model shows the model itself, turning; the flat picture stands in while it loads
function cardArt(x) {
  if (!x.model) return art(x);
  const mv = viewer(x, { autoplay: '', loading: 'lazy', ...spin(x), ...poster(x) });
  mv.removeAttribute('camera-controls'); mv.removeAttribute('ar');
  return h('span', { class: 'x-art' + (x.shape ? '' : ' x-live') }, mv);
}
const soundLine = (x) => (x.letter ? `${x.letter}. ${x.letter} for ${x.en}.` : x.say ? `${nm(x)}. ${x.say[ta() ? 1 : 0]}` : nm(x));
const say = (text) => { if (settings.sound) speak(text, ta() ? 'ta' : 'en'); };

function viewer(x, extra = {}) {
  loadViewer();
  const mv = document.createElement('model-viewer');
  for (const [k, v] of Object.entries({ src: x.model, alt: x.en, 'camera-controls': '', 'touch-action': 'pan-y', 'shadow-intensity': '1', 'interaction-prompt': 'none', 'camera-orbit': x.orbit || '25deg 78deg auto', exposure: '1.05', ar: '', 'ar-modes': 'webxr scene-viewer quick-look', ...extra })) mv.setAttribute(k, v);
  if (x.anim) mv.setAttribute('animation-name', x.anim[0]);
  mv.className = 'x-mv';
  mv.append(h('span', { slot: 'ar-button' }));
  return mv;
}

/* ---------- the frame: coloured header, body, bottom bar ---------- */
function frame({ cls, color, title, back, right, body, tab, bare }) {
  if (leave) { leave(); leave = null; }
  stopSpeaking();
  const nav = (n, label, fn) => h('button', { class: 'x-nav' + (tab === n ? ' on' : ''), onclick: () => { sfx.pop(); fn(); } }, ic(n), h('span', {}, label));
  root.style.setProperty('--x', color || '#7c6cf2');
  root.replaceChildren(h('div', { class: 'x-page ' + (cls || '') },
    bare ? '' : h('header', { class: 'x-head' }, back ? h('button', { class: 'x-hb', title: tr('Back', 'பின்'), onclick: () => { sfx.pop(); back(); } }, ic('back')) : h('span'), h('h1', {}, title), right || h('span')),
    body,
    bare ? '' : h('nav', { class: 'x-bar' },
      nav('home', tr('Home', 'முகப்பு'), () => close(true)),
      nav('compass', tr('Explore', 'ஆராய்'), () => hub()),
      h('button', { class: 'x-arbtn', title: 'AR', onclick: () => { sfx.pop(); const last = byId(trail[0] || 'animals:elephant') || byId('animals:elephant'); arView(last[0], last[1], () => hub()); } }, 'AR'),
      nav('cup', tr('Rewards', 'பரிசுகள்'), () => rewards()),
      nav('user', tr('Profile', 'நான்'), () => hooks.profile && hooks.profile()))));
}

/* ---------- 1. category grid ---------- */
function hub() {
  const tile = (c) => h('button', { class: 'x-cat' + (c.id === 'wonders' ? ' wide' : ''), style: `--c:${c.card}`, onclick: () => { sfx.pop(); list(c); } }, h('img', { src: c.icon, alt: '' }), h('span', {}, nm(c)));
  frame({ cls: 'x-hub', color: '#fff', tab: 'compass', title: tr(`Hello, ${settings.name || 'Kids'}!`, `வணக்கம், ${settings.name || 'குழந்தைகளே'}!`), back: () => close(false),
    body: h('main', { class: 'x-body' }, h('p', { class: 'x-ask' }, tr('What do you want to learn?', 'என்ன கற்க விரும்புகிறாய்?')), h('div', { class: 'x-cats' }, EXPLORE.map(tile))) });
}

/* ---------- 2. picture cards of one category ---------- */
function list(c) {
  const all = () => speakSeq([{ text: nm(c) }, ...c.items.slice(0, 12).map((x) => ({ text: soundLine(x), keep: true }))], ta() ? 'ta' : 'en');
  const card = (x) => h('div', { class: 'x-card', role: 'button', onclick: () => { sfx.pop(); intro(c, x); } }, cardArt(x),
    h('div', { class: 'x-name' }, h('span', {}, nm(x)), h('button', { class: 'x-say', title: tr('Sound', 'ஒலி'), onclick: (e) => { e.stopPropagation(); say(soundLine(x)); } }, ic('sound'))));
  frame({ cls: 'x-list x-' + c.id, color: c.head, tab: 'compass', title: nm(c), back: hub, right: h('button', { class: 'x-hb', title: tr('Hear all', 'கேள்'), onclick: all }, ic('sound')),
    body: h('main', { class: 'x-body' }, h('div', { class: 'x-grid' }, c.items.map(card))) });
}

/* ---------- 3. the start screen of one card, like the start screen of a game ---------- */
function intro(c, x) {
  const id = idOf(c, x), lit = read('hp.x.seen').includes(id) ? (read('hp.x.fav').includes(id) ? 3 : 1) : 0;
  const ask = tr(`Meet ${x.en}. Look at it in 3D and hear about it.`, `${x.ta} — 3D-இல் பார்த்து, அதைப் பற்றிக் கேள்.`);
  frame({ cls: 'x-intro', color: c.head, tab: 'compass', title: nm(x), back: () => list(c),
    body: h('main', { class: 'x-body' }, h('div', { class: 'x-start' },
      h('div', { class: 'x-start-art', style: `--c:${c.card}` }, cardArt(x)),
      h('div', { class: 'x-start-r' }, h('p', { class: 'x-start-sub' }, ask),
        h('div', { class: 'x-stars' }, [1, 2, 3].map((i) => h('span', { class: i <= lit ? 'on' : '' }, ic('star')))),
        h('button', { class: 'x-go', onclick: () => { sfx.pop(); detail(c, x); } }, tr("Let's Play!", 'விளையாடுவோம்!'))))) });
  say(nm(x));
}

/* ---------- 4. one thing up close ---------- */
function detail(c, x) {
  const id = idOf(c, x);
  trail = [id, ...trail.filter((y) => y !== id)].slice(0, 30);
  const seen = read('hp.x.seen');
  if (!seen.includes(id)) { seen.push(id); write('hp.x.seen', seen); }
  const star = h('button', { class: 'x-hb x-fav' + (read('hp.x.fav').includes(id) ? ' on' : ''), title: tr('Favourite', 'பிடித்தது'), onclick: () => {
    const fav = read('hp.x.fav'), has = fav.includes(id);
    write('hp.x.fav', has ? fav.filter((y) => y !== id) : [...fav, id]); star.classList.toggle('on', !has); sfx.ding();
    if (!has) confetti(50);
  } }, ic('star'));
  const stage = h('div', { class: 'x-stage' }, x.model ? viewer(x, { autoplay: '', ...spin(x), ...poster(x) }) : art(x));
  let step = -1;
  const animate = () => {
    sfx.pop();
    if (x.model && x.anim) {   // the model has several moves of its own: take them in turn
      const mv = stage.querySelector('model-viewer');
      step = (step + 1) % x.anim.length; mv.setAttribute('animation-name', x.anim[step]); mv.play();
      return;
    }
    const el = stage.firstChild, moves = ['x-bounce', 'x-spin', 'x-wiggle'];
    el.classList.remove(...moves); void el.offsetWidth; step = (step + 1) % moves.length; el.classList.add(moves[step]);
  };
  const about = h('section', { class: 'x-about' }, h('h2', {}, tr('About ' + x.en, x.ta + ' பற்றி')), h('p', {}, ta() ? x.ft : x.fe), x.credit ? h('small', {}, (x.model ? '3D model: ' : 'Photo: ') + x.credit) : '');
  const act = (cls, icon, label, fn) => h('button', { class: 'x-act ' + cls, onclick: fn }, h('i', {}, ic(icon)), h('span', {}, label));
  frame({ cls: 'x-detail', color: c.head, tab: 'compass', title: nm(x), back: () => intro(c, x), right: star,
    body: h('main', { class: 'x-body' }, stage, h('div', { class: 'x-sheet' },
      h('div', { class: 'x-acts' },
        act('snd', 'sound', tr('Sound', 'ஒலி'), () => { sfx.pop(); say(soundLine(x)); }),
        act('ani', 'play', tr('Animation', 'அசைவு'), animate),
        act('inf', 'info', tr('Info', 'தகவல்'), () => { sfx.pop(); about.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); say(ta() ? x.ft : x.fe); }),
        act('arr', 'cube', 'AR', () => { sfx.pop(); arView(c, x, () => detail(c, x)); })),
      about)) });
  stage.addEventListener('click', () => { if (!x.model) say(soundLine(x)); });
  say(nm(x));
}

/* ---------- 4. AR: the thing placed in the live camera picture ---------- */
function arView(c, x, back) {
  const video = h('video', { class: 'x-cam', autoplay: true, playsinline: true });
  video.muted = true;
  const note = h('div', { class: 'x-note' }, tr('Starting the camera…', 'கேமரா தொடங்குகிறது…'));
  const obj = x.model ? viewer(x, { autoplay: '' }) : art(x);
  const holder = h('div', { class: 'x-obj' + (x.model ? ' model' : ' flat') }, obj);
  const thumb = h('button', { class: 'x-thumb', title: tr('Last photo', 'கடைசி படம்') }, h('img', { src: x.img || 'art/3di/star.png', alt: '' }));
  let stream = null, gone = false, shot = null;

  // a flat picture can be dragged, pinched and wheel-zoomed (a 3D model turns and zooms by itself)
  if (!x.model) {
    let dx = 0, dy = 0, sc = 1;
    const pts = new Map(), put = () => { holder.style.transform = `translate(${dx}px,${dy}px) scale(${sc})`; };
    const zoom = (f) => { sc = Math.min(3, Math.max(0.35, sc * f)); put(); };
    const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    holder.addEventListener('pointerdown', (e) => { holder.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    holder.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const before = pts.size === 2 ? dist() : 0;
      if (pts.size === 1) { dx += e.clientX - p.x; dy += e.clientY - p.y; put(); }
      p.x = e.clientX; p.y = e.clientY;
      if (before) zoom(dist() / before);
    });
    const up = (e) => pts.delete(e.pointerId);
    holder.addEventListener('pointerup', up); holder.addEventListener('pointercancel', up);
    holder.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.1 : 0.9); }, { passive: false });
  }

  const capture = async () => {
    sfx.pop();
    const page = root.querySelector('.x-ar'), R = page.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1);
    const cv = document.createElement('canvas'); cv.width = R.width * k; cv.height = R.height * k;
    const g = cv.getContext('2d'); g.scale(k, k);
    if (video.videoWidth) { const s = Math.max(R.width / video.videoWidth, R.height / video.videoHeight), w = video.videoWidth * s, hh = video.videoHeight * s; g.drawImage(video, (R.width - w) / 2, (R.height - hh) / 2, w, hh); }
    else { const gr = g.createLinearGradient(0, 0, 0, R.height); gr.addColorStop(0, '#bfe6ff'); gr.addColorStop(1, '#9fd67c'); g.fillStyle = gr; g.fillRect(0, 0, R.width, R.height); }
    try {
      const el = x.model ? obj : holder.querySelector('img,svg'), r = el.getBoundingClientRect();
      let img = el;
      if (x.model || el.tagName.toLowerCase() === 'svg') {
        img = new Image();
        img.src = x.model ? obj.toDataURL('image/png') : 'data:image/svg+xml;utf8,' + encodeURIComponent(new XMLSerializer().serializeToString(el));
        await img.decode();
      }
      let { width: w, height: hh } = r;
      if (!x.model && img.naturalWidth) { const s = Math.min(w / img.naturalWidth, hh / img.naturalHeight); w = img.naturalWidth * s; hh = img.naturalHeight * s; }
      g.drawImage(img, r.left - R.left + (r.width - w) / 2, r.top - R.top + (r.height - hh) / 2, w, hh);
    } catch (e) { console.warn('capture', e); }
    cv.toBlob((blob) => {
      if (!blob) return;
      if (shot) URL.revokeObjectURL(shot.url);
      shot = { blob, url: URL.createObjectURL(blob) };
      thumb.firstChild.src = shot.url;
      page.classList.add('x-flash'); setTimeout(() => page.classList.remove('x-flash'), 300);
      chip(tr('Photo taken! Tap it to save', 'படம் எடுக்கப்பட்டது! சேமிக்கத் தொடு'));
    }, 'image/png');
  };
  thumb.addEventListener('click', async () => {
    if (!shot) return;
    const file = new File([shot.blob], `${x.en}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = h('a', { href: shot.url, download: file.name }); document.body.append(a); a.click(); a.remove();
  });

  const round = (icon, label, fn) => h('button', { class: 'x-round', title: label, onclick: fn }, ic(icon));
  frame({ cls: 'x-arpage', color: c.head, bare: true,
    body: h('main', { class: 'x-ar' }, video, holder, note,
      h('header', { class: 'x-head' }, h('button', { class: 'x-hb', title: tr('Back', 'பின்'), onclick: () => { sfx.pop(); back(); } }, ic('back')), h('h1', {}, nm(x)), h('span')),
      h('div', { class: 'x-side' },
        round('camera', tr('Photo', 'படம்'), capture),
        round('sound', tr('Sound', 'ஒலி'), () => say(soundLine(x))),
        round('help', tr('Help', 'உதவி'), () => { const t = x.model ? tr('Drag to turn. Pinch to make it bigger or smaller.', 'திருப்ப இழு. பெரிதாக்க இரண்டு விரல்களால் விரி.') : tr('Drag to move. Pinch to make it bigger or smaller.', 'நகர்த்த இழு. பெரிதாக்க இரண்டு விரல்களால் விரி.'); chip(t); say(t); }),
        x.model ? h('button', { class: 'x-round x-real', title: tr('Put it on the floor', 'தரையில் வை'), onclick: () => { if (obj.canActivateAR) obj.activateAR(); else chip(tr('This device cannot place it on the floor', 'இந்த சாதனத்தில் தரையில் வைக்க முடியாது'), false); } }, ic('cube')) : ''),
      h('div', { class: 'x-bottom' }, thumb, h('button', { class: 'x-shutter', title: tr('Take photo', 'படம் எடு'), onclick: capture }, ic('camera')), h('span'))) });

  leave = () => { gone = true; stream?.getTracks().forEach((t) => t.stop()); if (shot) URL.revokeObjectURL(shot.url); };
  (async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (gone) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; video.srcObject = s; note.remove();
    } catch (e) {
      console.warn('camera', e);
      note.textContent = tr('No camera here, so this is a play garden.', 'கேமரா இல்லை; இது விளையாட்டுத் தோட்டம்.');
      setTimeout(() => note.remove(), 4000);
    }
  })();
  say(soundLine(x));
}

/* ---------- rewards: what has been discovered, and the favourites ---------- */
function rewards() {
  const seen = read('hp.x.seen'), fav = read('hp.x.fav').map(byId).filter(Boolean);
  const row = (c) => { const n = c.items.filter((x) => seen.includes(idOf(c, x))).length; return h('button', { class: 'x-rw', style: `--c:${c.head}`, onclick: () => { sfx.pop(); list(c); } }, h('img', { src: c.icon, alt: '' }), h('span', {}, h('b', {}, nm(c)), h('em', {}, h('i', { style: `width:${(n / c.items.length) * 100}%` }))), h('small', {}, `${n} / ${c.items.length}`), n === c.items.length ? h('img', { class: 'cup', src: 'art/3di/trophy.png', alt: '' }) : h('span')); };
  frame({ cls: 'x-rewards', color: '#f5a623', tab: 'cup', title: tr('Rewards', 'பரிசுகள்'), back: hub,
    body: h('main', { class: 'x-body' },
      fav.length ? [h('h2', {}, tr('My favourites', 'எனக்குப் பிடித்தவை')), h('div', { class: 'x-grid' }, fav.map(([c, x]) => h('div', { class: 'x-card', role: 'button', onclick: () => { sfx.pop(); intro(c, x); } }, art(x), h('div', { class: 'x-name' }, h('span', {}, nm(x))))))] : h('p', { class: 'x-ask' }, tr('Tap the star on anything you love!', 'பிடித்தவற்றில் நட்சத்திரத்தைத் தொடு!')),
      h('h2', {}, tr('Discovered', 'கண்டுபிடித்தவை')), h('div', { class: 'x-rws' }, EXPLORE.map(row))) });
}

export function openExplore(catId, opts = {}) {
  hooks = opts;
  root?.remove();
  root = h('section', { class: 'hp-ex', 'aria-label': 'Explore' });
  document.body.append(root);
  const c = EXPLORE.find((y) => y.id === catId);
  if (c) list(c); else hub();
}
function close(home) {
  if (leave) { leave(); leave = null; }
  stopSpeaking(); root?.remove(); root = null;
  const fn = home ? hooks.home : hooks.back; if (fn) fn();
}
export const exploreCategory = (id) => EXPLORE.find((y) => y.id === id);
