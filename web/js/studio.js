// studio.js — the interactive page: colouring, drawing/tracing, find-games, voiceover, celebrations
import { h, $, store, settings, t, isTamil, rnd, sleep, noEmo , hpDevice, shuffle } from './core.js';
import { speak, speakSeq, react, reactLive, isSpeaking, stopSpeaking, langsFor, preloadSpeech, preloadSing, singLine, playMelody, stopMelody, startBeat, stopBeat } from './voice.js';
import { canListen, listenOnce, matchesWord, micOpen, micClose, listenForSinging, lastListenError } from './listen.js';
import { nameCrop, loadVocab } from './vision.js';
import { QUEST } from './phrases.js';
import { icon } from './icons.js';
import { avatar, piece, pieceURL } from './art.js';
import { sfx, sparkle, chip, smallPraise, oops, celebrate, confetti } from './fx.js';
import { analyzeVisual, classify, findPairs, findShadows, thumbDiff, PROMPTS } from './analyze.js';
import { ocrPage } from './source.js';

const COLORS = ['#ff4d4d', '#ff9f1c', '#ffd93d', '#7ed957', '#22b573', '#2ec4f1', '#3a7bd5', '#9b5de5', '#ff6bd6', '#ff9ec7', '#a0643c', '#222222', '#ffffff'];
const STICKERS = ['star', 'heart', 'flower', 'sun', 'cloud', 'balloon', 'leaf', 'fish', 'rocket', 'planet', 'paw', 'bubble'];
const stickImgs = {};
const stickImg = (k) => (stickImgs[k] || (stickImgs[k] = Object.assign(new Image(), { src: pieceURL(k) })));
STICKERS.forEach(stickImg);
const SIZES = [6, 12, 22, 38, 60];
const PENS = [['pencil', 'pencil', 'Pencil'], ['crayon', 'crayon', 'Crayon'], ['marker', 'marker', 'Marker'], ['glow', 'glow', 'Glow']];
const JUNK = /www|\.com|\.in\b|page \d|\bname\b|\bdate\b|©|practice makes|free printable|learn with|penciling|talentjr|vidyaplay|sheet \d/i;
const MODE_ICON = { free: '🖍️', color: '🎨', trace: '✏️', pair: '👯', shadow: '🌗', odd: '🔍', missing: '🔎', hunt: '🧭', quest: '🎯' };

export function openStudio(root, { book, src, startPage = 0, progress, cat = '', onExit, onSaveProgress, onCertificate }) {
  let navDir = 1, revealTimer = 0;
  const reveal = () => { clearTimeout(revealTimer); stage.classList.remove('loading'); };
  const planKey = (idx) => `cl8:${book.id}:${src.phys ? src.phys(idx) : idx}`;
  let pageIdx = startPage, vis, info, items = [], cw = 1000, ch = 1414, baseLum;
  let tool = 'fill', color = COLORS[0], sticker = STICKERS[0], sizeI = 1, penI = 0, wrong = 0, completed = false, interacted = false;
  let inkLen = 0, filled = new Set(), found = new Set(), pending = [], rowsDone = new Set(), lines = [], pairs = [], shadows = [], hintPulse = null;
  let history = [], loadToken = 0, saveTimer = null;
  let claudeProg = null, goodInk = 0, nearMask = null, lastCoach = 0, coachAt = {}, okStrokes = 0, lastCheckAt = 0;   // Claude's verified progress, the child's on-target ink, live coaching state
  let pageT0 = 0, acts = 0, vetoes = 0;   // a page can only be finished after real work: some time on it AND several actions
  const canFinish = () => acts >= 1 && (measured() || performance.now() - pageT0 > 4000);   // one tap that fills the whole letter is real work; only a page nobody touched cannot finish
  let pageBase = null, ocrTried = false;   // the rendered page, so its printed words can be read when the text layer has none
  let wboxes = [], wInk = [], wTimer = 0;   // writing-practice boxes Claude found on this page, and how much the child has written in each
  let labels = new Map(), labelsReady = false, quest = { targets: [], i: 0 }, pageWord = null, wordDone = false, busy = false, nudged = false;
  let cover = null, rcount = {}, areaOf = {}, looseItems = [];
  const qlang = () => (settings.ui === 'ta' ? 'ta' : 'en');   // ONE language for the whole app: the one chosen in Settings (voice + words)
  /* ---- the voice reacts to what the child does (colour picked, shape coloured, line drawn ...) ---- */
  let fills = 0, strokes = 0, lastReact = 0;
  const RK = (k) => ({ text: QUEST[k][qlang()], lang: qlang() });
  const colEn = (c) => { const q = QUEST['col_' + String(c).slice(1).toLowerCase()]; return q ? q.en.toLowerCase() : 'a colour'; };
  const colPart = (c) => { const q = QUEST['col_' + String(c).slice(1).toLowerCase()]; return q ? { text: q[qlang()], lang: qlang() } : null; };
  let reactBusy = false, reactGen = 0;
  /** LIVE voice-over: Claude writes the reaction from what the child just did and it is voiced fresh; if Claude cannot be reached a short local line is voiced instead */
  async function reactNow(parts, did) {
    const t = performance.now(); if (t - lastReact < 1500 || reactBusy || isSpeaking()) return; lastReact = t;
    const fallback = parts.filter(Boolean), lang = qlang(), gen = ++reactGen, pg = loadToken;
    const still = () => gen === reactGen && pg === loadToken && !isSpeaking();
    if (did && claudeBase() !== null) {
      reactBusy = true;
      try {
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 9000);
        const res = await fetch(claudeBase() + '/api/react', { method: 'POST', signal: ctl.signal, headers: { 'x-hp-key': window.__hpKey || '', 'x-hp-device': hpDevice() },
          body: JSON.stringify({ name: settings.name, book: book.title, page: pageIdx + 1, shelf: cat, mode: info && info.mode, did, text: items.map((q) => q.str).join(' ').slice(0, 200), task: stepText }) }).finally(() => clearTimeout(to));
        if (res.ok) { const r = await res.json(), say = r && r.say && String(r.say[lang] || r.say.en || r.say.ta || '').trim(); if (say) { reactBusy = false; if (still()) { stepText = say; updateHud(); reactLive([{ text: say, lang: isTamil(say) ? 'ta' : lang }]); } return; } }
      } catch {}
      reactBusy = false;
    }
    if (still() && fallback.length) reactLive(fallback);
  }
  function labelAt(p) {
    if (!vis || !labels) return null; const fx = p.x / cw, fy = p.y / ch; let best = null, ba = 9;
    for (const o of vis.objects) if (fx >= o.x && fx <= o.x + o.w && fy >= o.y && fy <= o.y + o.h && o.w * o.h < ba) { ba = o.w * o.h; best = o; }
    const l = best && labels.get(best.id); return l && l.p >= 0.35 ? l : null;
  }
  function reactFill(p) {
    fills++; const lab = labelAt(p), cp = colPart(color);
    if (fills % 6 === 0) return reactNow([RK('rKeepColouring')], { action: 'keeps colouring', shapesColouredSoFar: fills, colour: colEn(color) });
    if (lab && cp && (lab.en || lab.ta)) return reactNow([RK('rYouMade'), { text: wordOf(lab), lang: qlang() }, cp], { action: 'coloured a picture', picture: lab.en || lab.ta, colour: colEn(color), shapesColouredSoFar: fills });
    reactNow([cp, RK('rBeautiful')], { action: 'coloured a shape', colour: colEn(color), shapesColouredSoFar: fills });
  }
  function reactStroke(len) {
    if (len < 40) return; strokes++;
    if (tool === 'erase') return reactNow([RK('rErase')], { action: 'rubbed something out with the eraser' });
    if (tool === 'rainbow') return strokes % 3 === 1 ? reactNow([RK('rRainbow')], { action: 'drew with the rainbow pen' }) : undefined;
    if (info && (info.mode === 'trace' || wboxes.length)) return;     // while tracing / writing, only real corrections from the live coach (no empty praise)
    if (strokes % 3 !== 0) return;
    reactNow([], { action: 'drew a line', colour: colEn(color), strokes });
  }
  function tellWithColor(c, key) {
    const lang = qlang(); stepText = QUEST[key][lang]; updateHud(); const cp = colPart(c);
    return speakSeq([cp, ...langsFor(lang).map((l) => ({ text: QUEST[key][l], lang: l }))].filter(Boolean));
  }
  function pickSwatch(c) {
    color = c; let told = false;
    if (!pickedColor && ['color', 'free'].includes(info && info.mode)) { pickedColor = true; if (tool === 'fill' || tool === 'draw') { tellWithColor(c, tool === 'draw' ? 'colorGoDraw' : 'colorGo'); told = true; } }
    if (info && info.mode === 'trace') { tool !== 'draw' ? setTool('draw') : drawPalette(); if (!pickedColor) { pickedColor = true; tellWithColor(c, 'traceGo'); told = true; } }
    else if (tool === 'erase' || tool === 'find' || tool === 'hear' || tool === 'rainbow' || tool === 'sticker') setTool(prevPaint()); else drawPalette();
    sfx.pop(); if (!told) reactNow([colPart(c), RK('rLovelyColour')], { action: 'picked a colour', colour: colEn(c) });
  }
  /* ---- step-by-step guidance: banner text + glowing targets + spoken instruction (EN / TA / both) ---- */
  let stepText = '', guideIds = null, guideRow = null, gRaf = 0, pickedColor = false;
  function setGuide(ids, row) {
    guideIds = ids && ids.length ? ids : null; guideRow = row == null ? null : row;
    if (guideIds && !gRaf) { const f = () => { if (!guideIds) { gRaf = 0; fxDraw(); return; } if (!ptr) fxDraw(guideIds, performance.now()); gRaf = requestAnimationFrame(f); }; gRaf = requestAnimationFrame(f); }
  }
  function tell(key, quiet) {   // quiet = show the line but do not speak it (the praise for the last answer is still playing)
    const lang = qlang(); stepText = QUEST[key][lang]; updateHud();
    if (quiet) return Promise.resolve();
    return speakSeq(langsFor(lang).map((l) => ({ text: QUEST[key][l], lang: l })));
  }
  function nextStep() {
    if (!vis || completed || busy || !info) return;
    const O = vis.objects, m = info.mode;
    if (m === 'read') return;
    if (m === 'shadow') {
      const left = shadows.filter((s) => !lines.some((l) => l.a === s.a)); if (!left.length) return;
      const f = pending[0] != null ? O[pending[0]] : null;
      if (f && f.cx < 0.5) { setGuide(left.map((s) => s.b)); return tell('shShadow'); }
      setGuide(left.map((s) => s.a)); return tell('tapGlow');
    }
    if (m === 'pair') { setGuide(null); return tell(pending.length ? 'pairSecond' : found.size ? 'pairNext' : 'pairFirst'); }
    if (m === 'odd') {
      const r = vis.rows.findIndex((row, k) => !rowsDone.has(k) && row.odd != null); if (r < 0) return;
      setGuide(O.filter((o) => o.row === r).map((o) => o.id), r); return tell(rowsDone.size ? 'oddNext' : 'oddRow', rowsDone.size > 0);
    }
    if (m === 'color' || m === 'free') { setGuide(null); return tell(pickedColor ? (tool === 'draw' ? 'colorGoDraw' : 'colorGo') : 'tapColour'); }
    if (m === 'trace') { setGuide(null); return tell('traceGo'); }
    if (m === 'hunt' || m === 'missing') { setGuide(null); return tell('circleIt'); }
  }
  const afterStep = async (pr) => { try { await Promise.race([pr, sleep(900)]); } catch {} await sleep(120); nextStep(); };   // the next step starts after at most ~1 s: the praise keeps playing over it
  const prog = progress; // {done:{}, last, cert}

  /* ---------- DOM ---------- */
  const cv = (cls) => h('canvas', { class: cls });
  const paintC = cv('l-paint'), baseC = cv('l-base'), inkC = cv('l-ink'), fxC = cv('l-fx');
  const pc = paintC.getContext('2d', { willReadFrequently: true }), bc = baseC.getContext('2d', { willReadFrequently: true }), ic = inkC.getContext('2d', { willReadFrequently: true }), fc = fxC.getContext('2d');
  const stage = h('div', { class: 's-stage' }, paintC, baseC, inkC, fxC, h('div', { class: 's-loading' }, h('div', { class: 'spinner' }, icon('spin')), h('div', {}, t('loading'))));
  const penbar = h('div', { class: 'penbar', style: 'display:none' });
  const wrap = h('main', { class: 's-wrap' }, stage, penbar);
  const titleEl = h('div', { class: 's-title' });
  const pageEl = h('div', { class: 's-page' });
  const starFill = h('div', { class: 's-barfill' });
  const hudText = h('div', { class: 's-hudtext' });
  const hudCount = h('div', { class: 's-hudcount' });
  const doneBtn = h('button', { class: 'donebtn', title: 'Done', onclick: () => onDone() }, icon('tick'));
  const langBtn = h('button', { class: 'langbtn', title: 'Language', onclick: () => { info.langOverride = qlang() === 'ta' ? 'en' : 'ta'; updateHud(); introSpeak(true); } }, 'EN');
  const wordBtn = h('button', { class: 'wordbtn', style: 'display:none', onclick: () => sayPageWord() });
  const mascot = h('button', { class: 'mascot', title: 'Listen', onclick: () => repeatCurrent() }, icon('owl'));
  const toolBtns = {};
  const mkTool = (id, ic, label) => (toolBtns[id] = h('button', { class: 'tool', 'data-tool': id, onclick: () => setTool(id) }, h('span', { class: 'ti' }, icon(ic)), h('span', { class: 'tl' }, label)));
  const toolbar = h('aside', { class: 's-tools' },
    mkTool('find', 'find', t('find')), mkTool('fill', 'bucket', t('fill')), mkTool('draw', 'crayon', t('draw')), mkTool('rainbow', 'rainbow', t('rainbow')),
    mkTool('sticker', 'star', t('stickers')), mkTool('erase', 'eraser', t('erase')), mkTool('hear', 'ear', t('hear')),
    h('button', { class: 'tool act', onclick: undo }, h('span', { class: 'ti' }, icon('undo')), h('span', { class: 'tl' }, t('undo'))),
    h('button', { class: 'tool act', onclick: () => hint() }, h('span', { class: 'ti' }, icon('bulb')), h('span', { class: 'tl' }, 'Hint')),
  );
  const palette = h('aside', { class: 's-palette' });
  const sizeBtn = h('button', { class: 'swatch size', title: 'Brush size', onclick: () => { sizeI = (sizeI + 1) % 3; drawPalette(); } });
  function drawPalette() {
    palette.replaceChildren();
    if (tool === 'sticker') STICKERS.forEach((s) => palette.append(h('button', { class: 'swatch emo' + (s === sticker ? ' sel' : ''), onclick: () => { sticker = s; drawPalette(); } }, piece(s))));
    else COLORS.forEach((c) => palette.append(h('button', { class: 'swatch' + (c === color ? ' sel' : ''), style: `background:${c}`, onclick: () => pickSwatch(c) })));
    penbar.style.display = tool === 'draw' || tool === 'rainbow' || tool === 'erase' ? '' : 'none';
    if (tool === 'draw' || tool === 'rainbow' || tool === 'erase') {
      const sizes = h('div', { class: 'pen-row' }, SIZES.map((_, i) => h('button', { class: 'swatch size' + (i === sizeI ? ' sel' : ''), title: 'Pen size', style: `--sz:${6 + i * 5}px`, onclick: () => { sizeI = i; drawPalette(); sfx.pop(); } }, h('i'))));
      const pens = tool === 'erase' ? null : h('div', { class: 'pen-row' }, PENS.map(([k, em, nm], i) => h('button', { class: 'swatch pen' + (i === penI ? ' sel' : ''), title: nm, onclick: () => { penI = i; drawPalette(); sfx.pop(); } }, icon(em))));
      penbar.replaceChildren(...(pens ? [pens, h('span', { class: 'pen-sep' }), sizes] : [sizes]));
    }
    try { fit(); } catch {}
  }
  let lastPaint = 'fill';
  const prevPaint = () => (lastPaint === 'draw' || lastPaint === 'fill' ? lastPaint : 'fill');

  const top = h('header', { class: 's-top' },
    h('button', { class: 'round', onclick: exit, title: t('home') }, icon('home')),
    h('div', { class: 's-tt' }, titleEl, h('div', { class: 's-bar' }, starFill)),
    h('div', { class: 's-nav' },
      h('button', { class: 'round sm', onclick: () => go(-1) }, '◀'),
      h('button', { class: 'pagebtn', onclick: pickPage }, pageEl),
      h('button', { class: 'round sm', onclick: () => go(1) }, '▶')),
    h('button', { class: 'round', title: 'Read to me', onclick: () => repeatCurrent() }, icon('speaker')));
  const gameBtn = h('button', { class: 'gamebtn', title: 'Games', onclick: () => pickGame() }, h('span', {}, icon('game')), h('b', {}, settings.ui === 'ta' ? 'விளையாட்டு' : 'Games'));
  const hud = h('div', { class: 's-hud' }, mascot, hudText, wordBtn, hudCount, gameBtn, langBtn);   // the green tick (Done) button is gone: pages finish by themselves when the work is really done
  const ui = h('div', { class: 'studio' }, top, hud, toolbar, wrap, palette);
  root.replaceChildren(ui);

  /* ---------- layout ---------- */
  function fit() {
    const r = wrap.getBoundingClientRect(); const pad = 8;
    const pb = penbar.style.display === 'none' ? 0 : penbar.offsetHeight + 6;
    const aw = Math.max(50, r.width - pad), ah = Math.max(50, r.height - pad - pb);
    const k = Math.min(aw / cw, ah / ch);
    stage.style.width = Math.floor(cw * k) + 'px'; stage.style.height = Math.floor(ch * k) + 'px';
  }
  const ro = new ResizeObserver(fit); ro.observe(wrap);
  addEventListener('resize', fit);

  /* ---------- page loading ---------- */
  async function loadPage(i) {
    const my = ++loadToken; readSeq++; readTaps = 0; flashBox = null; lesson = null; claudeInside = false; claudeProg = null; goodInk = 0; nearMask = null; okStrokes = 0; wboxes = []; wInk = []; guide = null; traceSt = null; clearInterval(wTimer); checks = 0; moreCount = 0; clearTimeout(checkTimer); lessonBar.replaceChildren(); claudeWait = claudeBase() !== null;
    await saveLayers();
    navDir = i >= pageIdx ? 1 : -1;
    if (cat !== 'rhymes' && claudeBase() !== null) {   // a cover / contents / credits page Claude already knows about is never shown: the child only ever sees activity pages
      const known = await store.get(planKey(i)); if (my !== loadToken) return;
      if (known && known.activity === false && await skipInfoPage(i)) return;
    }
    pageIdx = i; prog.last = i; onSaveProgress(prog);
    stage.classList.add('loading');
    stopSpeaking();
    completed = false; interacted = false; inkLen = 0; filled = new Set(); found = new Set(); pending = []; rowsDone = new Set(); lines = []; history = []; wrong = 0; hintPulse = null;
    looseItems = []; labels = new Map(); labelsReady = false; quest = { targets: [], i: 0 }; pageWord = null; wordDone = false; busy = false; nudged = false; closeQuestPanel();
    stepText = ''; setGuide(null); pickedColor = false;
    pageEl.textContent = `${i + 1}/${src.numPages}`; titleEl.textContent = book.title;
    const base = await src.render(i, 1000);
    if (my !== loadToken) return;
    cw = base.width; ch = base.height; pageBase = base; ocrTried = false; pageT0 = performance.now(); acts = 0; vetoes = 0;
    for (const c of [paintC, baseC, inkC, fxC]) { c.width = cw; c.height = ch; }
    pc.fillStyle = '#fff'; pc.fillRect(0, 0, cw, ch);
    bc.drawImage(base, 0, 0);
    const bd = bc.getImageData(0, 0, cw, ch).data; baseLum = new Uint8Array(cw * ch);
    for (let p = 0, k = 0; p < bd.length; p += 4, k++) baseLum[k] = (bd[p] * 0.299 + bd[p + 1] * 0.587 + bd[p + 2] * 0.114) | 0;
    fit();
    items = await src.text(i);
    if (my !== loadToken) return;
    vis = analyzeVisual(base, items);
    await restoreLayers(i);
    applyMode(classify(vis, items, '', { pending: !items.length }));
    recountPaint(); recountTrace();
    if (i === 0 && cat !== 'rhymes' && claudeBase() !== null && !(await store.get(planKey(i)))) { clearTimeout(revealTimer); revealTimer = setTimeout(reveal, 60000); }   // page 1 is usually the cover: stay on the spinner until Claude has looked at it
    else reveal();
    detectTextWord();
    fxDraw();
    introSpeak(false);
    startLabeling(my, base);
    if (info.mode === 'color' && interacted && ratio() >= 1 && !completed) { completed = true; setTimeout(() => { if (my === loadToken) finishPage(); }, 900); }
    if (!items.length) {
      // image-only page: read it in the background (Tamil + English) to learn what it is
      ocrPage(base, `${book.id}:p${src.phys ? src.phys(i) : i}`).then(async (res) => {
        if (my !== loadToken || !res) return;
        items = res.items; looseItems = res.loose || [];
        const c = classify(vis, items, res.text);
        if (!interacted) applyMode(c);
        else { info.lang = c.lang; if (['trace', 'color'].includes(c.mode)) info.mode = c.mode; recountTrace(); updateHud(); }
        info.ocr = true;
        await detectTextWord();
        if (!interacted) { if (!pageWord) introSpeak(false); if (labelsReady) onLabeled(); }
      });
    }
  }

  function applyMode(c) {
    info = c; pairs = []; shadows = []; guide = null;
    if (!items.length && !info.ocr) info.lang = settings.ui === 'ta' ? 'ta' : 'en';
    if (info.mode === 'hunt') { const p = findPairs(vis); if (p.length >= 2) { info.mode = 'pair'; } }
    if (info.mode === 'pair') { pairs = findPairs(vis); if (pairs.length < 1) info.mode = 'hunt'; }
    if (info.mode === 'shadow') { shadows = findShadows(vis); if (shadows.length < 2) info.mode = 'hunt'; }
    if ((info.mode === 'odd' || info.mode === 'hunt' || info.mode === 'missing') && vis.objects.length < 2) info.mode = vis.regions.length ? 'color' : 'trace';
    if (info.mode === 'color' && !sizable().length) info.mode = 'free';
    recountTrace();
    applyUi();
  }
  function applyUi() {
    const game = ['pair', 'shadow', 'odd', 'missing', 'hunt', 'quest'].includes(info.mode);
    toolBtns.find.style.display = game ? '' : 'none';
    if (info.mode === 'trace' && !interacted) { sizeI = 0; if (color === '#ffffff') color = COLORS[0]; }
    toolBtns.fill.style.display = info.mode === 'trace' || info.mode === 'read' ? 'none' : '';
    const cover = !!info.cover || (cat === 'rhymes' && info.mode === 'read');   // cover pages and rhyme pages: only listen and sing, no drawing tools
    toolbar.style.display = palette.style.display = cover ? 'none' : ''; starFill.parentElement.style.visibility = cover ? 'hidden' : '';
    setTool(cover ? 'hear' : game ? 'find' : info.mode === 'trace' ? 'draw' : info.mode === 'read' ? 'hear' : 'fill', true);
    if (cover) penbar.style.display = 'none';
    mascot.replaceChildren(rnd([0, 1, 2]) === 0 ? icon('owl') : avatar(rnd(['bear', 'dog', 'bunny', 'panda', 'cat'])));
    updateHud();
  }
  let claudeInside = false;
  const skipInside = () => claudeInside || ['alphabet', 'numbers'].includes(cat);
  const sizable = () => vis.regions.filter((r) => r.frac >= 0.004 && r.frac <= 0.35 && !(skipInside() && r.inside));

  /* ---------- game picker: the child can switch the game on any page ---------- */
  function availableGames() {
    const ta = settings.ui === 'ta', g = [];
    if (!vis) return g;
    g.push({ m: 'trace', e: 'pencil', n: ta ? 'எழுது' : 'Trace' });
    if (sizable().length) g.push({ m: 'color', e: 'palette', n: ta ? 'வண்ணம்' : 'Colour' });
    g.push({ m: 'free', e: 'crayon', n: ta ? 'வரை' : 'Free draw' });
    if (vis.objects.length >= 2) {
      g.push({ m: 'hunt', e: 'magnify', n: ta ? 'தேடு' : 'Find it' });
      if (findPairs(vis).length >= 1) g.push({ m: 'pair', e: 'pair', n: ta ? 'ஜோடி' : 'Match pair' });
      if (findShadows(vis).length >= 2) g.push({ m: 'shadow', e: 'shadow', n: ta ? 'நிழல்' : 'Shadow' });
      if (vis.rows.some((r) => r.items.length >= 3)) g.push({ m: 'odd', e: 'puzzle', n: ta ? 'வேறுபட்டது' : 'Odd one out' });
    }
    return g;
  }
  function switchGame(m) {
    stopSpeaking(); closeQuestPanel(); busy = false;
    found = new Set(); pending = []; rowsDone = new Set(); lines = []; hintPulse = null; guideRow = null; guideIds = null;
    quest = { targets: [], i: 0 }; completed = false; interacted = false; wrong = 0;
    info.mode = m; pairs = []; shadows = [];
    if (m === 'pair') pairs = findPairs(vis);
    if (m === 'shadow') shadows = findShadows(vis);
    applyUi(); fxDraw();
    if (m === 'odd') computeOdd();
    if (labelsReady && ['hunt', 'odd'].includes(m)) onLabeled();
    else introSpeak(true);
  }
  function pickGame() {
    const ta = settings.ui === 'ta';
    const grid = h('div', { class: 'pgrid' }, availableGames().map((g) => h('button', { class: 'btn' + (g.m === info.mode ? '' : ' alt'), onclick: () => { ov.remove(); switchGame(g.m); } }, h('div', { class: 'pg-ic' }, icon(g.e)), h('span', { class: 'pg-n' }, g.n))));
    const ov = h('div', { class: 'overlay', onclick: (e) => e.target === ov && ov.remove() }, h('div', { class: 'popup wide' }, h('h2', {}, ta ? 'விளையாட்டைத் தேர்ந்தெடு' : 'Pick a game'), grid, h('button', { class: 'btn alt', onclick: () => ov.remove() }, t('close'))));
    document.body.append(ov);
  }

  /* ---------- naming the pictures (offline AI) ---------- */
  /* ---------- Claude (via the Happy Pages server on the parent's PC): understands what the book is for ---------- */
  const claudeBase = () => { const u = (localStorage.getItem('hp.updurl') || '').replace(/\/$/, ''); return u || (location.port === '5190' ? '' : 'https://happy-pages-emyq.onrender.com'); };
  let notApprovedShown = false;
  async function claudeFetchPage(idx, base, textStr, silent) {
    const b = claudeBase(); if (b === null) return null;
    const key = planKey(idx); let r = await store.get(key); if (r) return r;
    const k = Math.min(1, 900 / base.width), c = document.createElement('canvas'); c.width = Math.round(base.width * k); c.height = Math.round(base.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(base, 0, 0, c.width, c.height);
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 150000);
    try {
      const res = await fetch(b + '/api/page', { method: 'POST', signal: ctl.signal, headers: { 'x-hp-key': window.__hpKey || '', 'x-hp-device': hpDevice() }, body: JSON.stringify({ title: book.title, cat, image: c.toDataURL('image/jpeg', 0.82).split(',')[1], text: textStr }) });
      if (res.status === 401) { if (!notApprovedShown && !silent) { notApprovedShown = true; chip((settings.ui === 'ta' ? 'இந்தச் சாதனத்தை நிர்வாகி அனுமதிக்க வேண்டும். குறியீடு: ' : 'Ask the admin to approve this phone for the Claude teacher. Code: ') + hpDevice(), false); } return null; }
      if (!res.ok) return null; r = await res.json(); if (!r || !r.mode) return null; store.set(key, r); return r;
    } catch { return null; } finally { clearTimeout(to); }
  }
  async function claudeAnalyze(base, my) {
    if (claudeBase() === null) return null;
    hudCount.textContent = '…';
    const r = await claudeFetchPage(pageIdx, base, textLines().map((l) => l.str).join(' / '));
    if (r && my === loadToken) setTimeout(() => prefetchPages(my), 1500);
    return r;
  }
  // while the child works on this page, the next two pages are already planned by Claude in the background
  async function prefetchPages(my) {
    for (const d of [1, 2]) {
      const i = pageIdx + d; if (i >= src.numPages || my !== loadToken) return;
      try { const c = await src.render(i, 900), tx = (await src.text(i)).map((q) => q.str).join(' / '); await claudeFetchPage(i, c, tx, true); } catch {}
    }
  }
  async function skipInfoPage(i) {   // jump to the next activity page in the direction the child was going (back at the start of the book: forwards)
    prog.done[i] = Math.max(prog.done[i] || 0, 1); onSaveProgress(prog);
    let n = i + navDir; if (n < 0 || n >= src.numPages) { navDir = -navDir; n = i + navDir; }
    if (n < 0 || n >= src.numPages) return false;
    chip('⏭️', false); await loadPage(n); return true;
  }
  async function infoPage(cl, lang, my) {
    wboxes = []; wInk = []; guide = null; traceSt = null; clearInterval(wTimer); fxDraw();
    applyMode({ mode: 'read', lang }); info.cover = true; info.lang = lang; applyUi();
    const steps = (cl.lesson && Array.isArray(cl.lesson.steps) ? cl.lesson.steps : []).filter((q) => q && q.say && ['tell', 'tap', 'choose'].includes(q.type)).slice(0, 3);
    if (steps.length) { lesson = { steps, i: 0 }; completed = false; updateHud(); runStep(); return; }
    const says = [cl.summary].filter(Boolean).map(String);
    prog.done[pageIdx] = Math.max(prog.done[pageIdx] || 0, 1); onSaveProgress(prog);
    stepText = QUEST.rNextPage[lang]; updateHud(); if (my === loadToken) await speakSeq([{ text: QUEST.rNextPage[lang], lang }]);
  }
  async function applyClaude(cl, my) {
    const iou = (a, b) => { const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), i = x * y; return i / (a.w * a.h + b.w * b.h - i || 1); };
    const used = new Set(), list = [];
    (cl.pictures || []).forEach((q, k) => {
      let bi = -1, bs = 0.12; vis.objects.forEach((o, i) => { if (used.has(i)) return; const sc = iou(o, q); if (sc > bs) { bs = sc; bi = i; } });
      if (bi < 0) return; used.add(bi);
      list.push({ id: bi, i: 5000 + k, p: 1, en: String(q.en || '').toLowerCase(), ta: q.ta || q.en, cat: '', cats: {}, alts: [], claude: true });
    });
    list.forEach((l) => labels.set(l.id, l)); labelsReady = true;
    claudeOdd = false;
    if (Array.isArray(cl.oddAnswers) && cl.oddAnswers.length) { vis.rows.forEach((row) => { row.odd = null; }); cl.oddAnswers.forEach((q) => { let bi = -1, bs = 0.1; vis.objects.forEach((o, i) => { const sc = iou(o, q); if (sc > bs) { bs = sc; bi = i; } }); if (bi >= 0 && vis.rows[vis.objects[bi].row]) vis.rows[vis.objects[bi].row].odd = bi; }); claudeOdd = true; }
    if (info.mode === 'odd') preDoneRows();
    const lang = cl.lang === 'ta' ? 'ta' : 'en';
    if (cl.activity === false && cat !== 'rhymes') { if (await skipInfoPage(pageIdx)) return; reveal(); await infoPage(cl, lang, my); return; }   // a cover / contents / credits page is skipped; only if it is the book's only page does it stay (with no tools)
    if (cl.ignoreInside) { claudeInside = true; updateHud(); }
    setupWriteBoxes(cl.writeBoxes, lang);
    if (cat === 'rhymes') { // Claude decides page by page: a rhyme is sung; a cover / name box / notes page gets a short friendly line and the book moves on by itself
      if (info.mode !== 'read') applyMode({ mode: 'read', lang }); info.lang = lang; interacted = true;
      const sing = (Array.isArray(cl.sing) ? cl.sing : []).map((x) => String((x && (x[lang] || x.en || x.ta)) || x || '').replace(/\s+/g, ' ').trim()).filter((x) => x.length > 1);
      if (sing.length) { readPage(my, sing); return; }
      if (book.rhymePages && book.rhymePages.length && textLines().filter((l) => /\p{L}{3}/u.test(l.str)).length >= 3) { readPage(my); return; }   // the book was already filtered: this IS a rhyme page
      const says = ((cl.lesson && cl.lesson.steps) || []).map((q) => q && q.say && (q.say[lang] || q.say.en || q.say.ta)).filter(Boolean).slice(0, 2);
      stepText = says[0] || ''; updateHud();
      if (says.length) await speakSeq(says.map((t) => ({ text: t, lang: isTamil(t) ? 'ta' : 'en' })));
      if (my !== loadToken) return;
      // a cover / name page is never skipped: the child taps the arrow when ready
      prog.done[pageIdx] = Math.max(prog.done[pageIdx] || 0, 1); onSaveProgress(prog);
      if (my === loadToken) { stepText = QUEST.rNextPage[lang]; updateHud(); await speakSeq([{ text: QUEST.rNextPage[lang], lang }]); } return;
    }
    const gameMode = ['odd', 'pair', 'shadow', 'missing', 'hunt', 'quest'].includes(cl.mode);   // a game page plays by its own rules (tap the odd one…), never as a drawing page
    const steps = gameMode || (cl.mode === 'read' && cat === 'rhymes') ? [] : cl.lesson && Array.isArray(cl.lesson.steps) ? cl.lesson.steps.filter((q) => q && q.type && q.say) : [];
    if (steps.length) {
      const m = ['color', 'trace', 'free', 'read'].includes(cl.mode) ? cl.mode : 'free';
      if (m !== info.mode) applyMode({ mode: m, lang }); info.lang = lang; lesson = { steps, i: 0 };
      if (m === 'read') { await readPage(my); if (my !== loadToken) return; }
      completed = false; updateHud(); runStep(); return;
    }
    const want = cl.mode === 'quest' ? 'hunt' : cl.mode;
    if (want && want !== info.mode) { applyMode({ mode: want, lang }); info.lang = lang; introSpeak(false); }
    if ((cl.mode === 'color' || cl.mode === 'trace') && cl.pictures && cl.pictures.length === 1 && !pageWord) { const q = cl.pictures[0]; pageWord = { id: -99, p: 1, i: -1, en: String(q.en).toLowerCase(), ta: q.ta || q.en, cat: '', cats: {}, alts: [], text: true }; }
    if (my !== loadToken) return;
    onLabeled();
  }
  async function startLabeling(my, base) {
    try {
      if (claudeWait) { stepText = QUEST.thinking[qlang()]; updateHud(); }
      const cl = await claudeAnalyze(base, my);
      if (my !== loadToken) return;
      claudeWait = false; stepText = '';
      if (!cl || cl.activity !== false || cat === 'rhymes') reveal();
      if (cl) { await applyClaude(cl, my); return; }
      if (cat === 'rhymes' && textLines().length >= 3) { stepText = ''; if (info.mode !== 'read') applyMode({ mode: 'read', lang: isTamil(items.map((q) => q.str).join('')) ? 'ta' : 'en' }); readPage(my); return; }
      introSpeak(false);
      const key = `lab5:${book.id}:${src.phys ? src.phys(pageIdx) : pageIdx}`;
      let list = await store.get(key);
      if (!list) {
        list = [];
        const lineArt = vis.colourFrac < 0.03;
        let cand = vis.objects.filter((o) => o.w > 0.06 && o.h > 0.04 && o.w * o.h < 0.5);
        if (info.mode === 'trace' || info.mode === 'free' || lineArt) cand = cand.filter((o) => o.w * o.h > 0.015).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 6);
        else cand = cand.filter((o) => o.y > 0.14 && o.y + o.h < 0.9 && (o.chroma > 22 || o.fill > 0.12)).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 26);
        hudCount.textContent = '…';
        for (const o of cand) {
          if (my !== loadToken) return;
          const pad = 0.12, sx = Math.max(0, (o.x - o.w * pad) * cw), sy = Math.max(0, (o.y - o.h * pad) * ch);
          const top = await nameCrop(base, sx, sy, Math.min(cw - sx, o.w * cw * (1 + 2 * pad)), Math.min(ch - sy, o.h * ch * (1 + 2 * pad)), 5);
          list.push(toLab(o.id, top));
          await sleep(0);
        }
        if (info.mode === 'trace' || info.mode === 'free' || lineArt) { // pictures that are not separate objects (line art in a frame): look at big windows too
          let k = 0;
          for (const w of WINS) { if (my !== loadToken) return; list.push(toLab(-(++k), await nameCrop(base, w[0] * cw, w[1] * ch, w[2] * cw, w[3] * ch, 5))); await sleep(0); }
        }
        store.set(key, list);
      }
      if (my !== loadToken) return;
      anchorCaptions(list); list.forEach((l) => labels.set(l.id, l)); labelsReady = true;
      onLabeled();
    } catch (e) { console.warn('labeling', e); labelsReady = false; updateHud(); }
  }

  const WINS = [[0, 0.08, 0.55, 0.42], [0.02, 0.14, 0.46, 0.34], [0.45, 0.08, 0.55, 0.42]];
  function thumbBox(lab) {
    if (lab.id >= 0 && vis.objects[lab.id]) return vis.objects[lab.id];
    if (lab.id < 0 && WINS[-lab.id - 1]) { const w = WINS[-lab.id - 1]; return { x: w[0], y: w[1], w: w[2], h: w[3] }; }
    return { x: 0.05, y: 0.1, w: 0.9, h: 0.72 };
  }
  /* ---------- the word PRINTED on the page beats any guess: a picture captioned "உரல்" is never called "இட்லி" ---------- */
  const capTok = (it) => { const t = String(it.str || '').replace(/[\u200c\u200d]/g, '').trim(); return /^[\p{L}\p{M}]{2,14}$/u.test(t) && !JUNK.test(t) && !/^(tamil|english|alphabet|letters?|vowels?|consonants?|trace|write|practice|worksheet|book|learn|activity|colou?r|draw|name|date|page|தமிழ்|ஆங்கிலம்)$/i.test(t) ? t : null; };
  function captionWord() {   // the biggest single printed word that sits directly UNDER a picture (a caption), not a heading
    let best = null;
    for (const it of items) {
      const t = capTok(it); if (!t || it.y < 0.12 || it.y > 0.75) continue; const icx = it.x + it.w / 2;
      const pic = vis.objects.some((o) => o.w * o.h > 0.012 && o.y + o.h <= it.y + 0.02 && it.y - (o.y + o.h) < 0.12 && Math.abs(icx - (o.x + o.w / 2)) < Math.max(0.1, o.w * 0.7));
      if (pic && (!best || it.fs > best.fs)) best = { t, fs: it.fs };
    }
    return best && best.fs >= 0.012 ? best.t : null;
  }
  async function setCaptionWordVocab(vocab) {   // OCR often drops a letter (உரல் -> ரல்): complete it from the known words when it is clearly the same word
    if (pageWord) return; const c = captionWord(); if (!c) return;
    const tn = c.replace(/[\u200c\u200d\s]/g, ''); let hit = vocab.find((w) => w.ta.replace(/\s/g, '') === tn || w.en.toLowerCase() === tn.toLowerCase()), bs = 0.7;
    if (!hit && isTamil(tn)) for (const w of vocab) { const v = w.ta.replace(/\s/g, ''), sc = 1 - lev(tn, v) / Math.max(tn.length, v.length); if (sc >= bs) { bs = sc; hit = w; } }
    if (hit && !pageWord) { pageWord = { id: -99, p: 1, i: -1, en: hit.en, ta: hit.ta, cat: hit.cat, cats: {}, alts: [], text: true, caption: true }; updateHud(); sayPageWord(); } else setCaptionWord();
  }
  function setCaptionWord() {
    if (pageWord) return true; const c = captionWord(); if (!c) return false;
    pageWord = { id: -99, p: 1, i: -1, en: c, ta: c, cat: '', cats: {}, alts: [], text: true, caption: true }; updateHud(); sayPageWord(); return true;
  }
  function anchorCaptions(list) {   // each picture takes the printed word right under it, if there is one
    for (const l of list) {
      if (l.id < 0) continue; const b = thumbBox(l), cx = b.x + b.w / 2; let best = null;
      for (const it of items) { const t = capTok(it); if (!t) continue; const icx = it.x + it.w / 2; if (Math.abs(icx - cx) <= Math.max(0.08, b.w * 0.7) && it.y >= b.y + b.h * 0.6 && it.y <= b.y + b.h + 0.12 && (!best || it.fs > best.fs)) best = { t, fs: it.fs }; }
      if (best) { l.en = best.t; l.ta = best.t; l.p = 1; l.caption = true; l.alts = []; }
    }
  }
  // a vocabulary word printed on the page itself ("A is for apple", "உரல்") beats the AI's guess
  async function detectTextWord() {
    if (pageWord || !(items.length || looseItems.length)) return;
    const vocab = await loadVocab(); const best = { fs: 0, w: null }; const seen = new Set();
    for (const it of items) {   // only confident words: blurry OCR guesses must never pick the page word
      if (JUNK.test(it.str)) continue;
      const raw = it.str.replace(/[‌‍]/g, '').toLowerCase();
      const toks = raw.split(/[^\p{L}\p{M}]+/u).filter(Boolean);
      for (const w of vocab) {
        const en = w.en.toLowerCase(), ta = w.ta.replace(/\s/g, '');
        const hit = toks.includes(en) || (en.includes(' ') && raw.includes(en)) || (isTamil(raw) && ta.length >= 2 && raw.replace(/\s/g, '').includes(ta));
        if (hit) seen.add(w.en); if (hit && it.fs >= best.fs) { best.fs = it.fs; best.w = w; }
      }
    }
    if (seen.size >= 3) best.w = null; // a list of words ("star, heart, oval, diamond") is not ONE word to learn
    if (!best.w) { await setCaptionWordVocab(vocab); return; }   // not a vocabulary word, but it is printed on the page: use it as it is
    if (best.w && !pageWord) {
      pageWord = { id: -99, p: 1, i: -1, en: best.w.en, ta: best.w.ta, cat: best.w.cat, cats: {}, alts: [], text: true };
      info.langOverride = isTamil(items.map((q) => q.str).join('')) ? 'ta' : info.langOverride; updateHud(); sayPageWord();
    }
  }
  function toLab(id, top) {
    const r = top[0], cats = {}; top.forEach((q) => (cats[q.word.cat] = (cats[q.word.cat] || 0) + q.p));
    return { id, i: r.i, p: r.p, en: r.word.en, ta: r.word.ta, cat: r.word.cat, cats, alts: top.slice(0, 4).map((q) => ({ i: q.i, p: q.p, en: q.word.en, ta: q.word.ta, cat: q.word.cat })) };
  }
  const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
  function pickWordForTrace(minP = 0) {
    const all = [...labels.values()];
    let best = all.filter((l) => l.p >= Math.max(minP, vis.colourFrac < 0.03 ? 0.7 : 0.5)).sort((a, b) => b.p - a.p)[0];
    if (!best) { // the page's own Tamil text (read by OCR) confirms one of the AI's guesses
      const ocr = items.map((i) => i.str.replace(/[‌‍\s]/g, '')).filter((x) => isTamil(x) && x.length >= 2);
      for (const l of all) for (const a of l.alts) {
        if (a.p < 0.08) continue; const w = a.ta.replace(/\s/g, '');
        if (ocr.some((o) => o.includes(w) || w.includes(o) || 1 - lev(o, w) / Math.max(o.length, w.length) >= 0.7)) { if (!best || a.p > best.p) best = { ...l, ...a }; }
      }
    }
    return best;
  }
  function onLabeled() {
    const L = [...labels.values()].filter((l) => info.mode === 'odd' || l.p >= 0.5);
    if (info.mode === 'odd') { computeOdd(); if (!interacted) setTimeout(() => nextStep(), 200); }
    else if ((info.mode === 'hunt' || info.mode === 'missing') && L.length >= (L.some((l) => l.claude) || ['alphabet', 'numbers', 'colors', 'shapes', 'stories'].includes(cat) ? 1 : 3) && !interacted) {
      const seen = new Set(), targets = [];
      for (const l of shuffle(L.filter((q) => q.p >= 0.5))) if (!seen.has(l.i)) { seen.add(l.i); targets.push({ lab: l }); }
      if (targets.length >= (L.some((l) => l.claude) || ['alphabet', 'numbers', 'colors', 'shapes', 'stories'].includes(cat) ? 1 : 2)) { quest = { targets: targets.slice(0, 5), i: 0 }; info.mode = 'quest'; applyUi(); askTarget(); }
    } else if (info.mode === 'trace' && !pageWord && labels.size) {
      if (setCaptionWord()) return updateHud();
      if (!ocrTried && !info.ocr && pageBase) {   // the caption under the picture is usually part of the page image: read it (OCR) before guessing from the picture
        ocrTried = true; const lt = loadToken;
        ocrPage(pageBase, `${book.id}:p${src.phys ? src.phys(pageIdx) : pageIdx}`).then(async (res) => {
          if (lt !== loadToken || !res) return;
          const have = new Set(items.map((q) => q.str)); for (const it of res.items || []) if (!have.has(it.str)) items.push(it); if (res.loose) looseItems = res.loose;
          await detectTextWord(); if (lt !== loadToken) return;
          if (!pageWord) { const g = pickWordForTrace(0.9); if (g) { pageWord = g; sayPageWord(); } }   // no printed word found: only a very sure guess is used
          updateHud();
        });
        return updateHud();
      }
      const best = pickWordForTrace(0.9);
      if (best) { pageWord = best; updateHud(); sayPageWord(); }
    }
    updateHud();
  }
  let claudeOdd = false;
  function preDoneRows() {   // a row the book already did for the child ("the first row is done for you") counts as done from the start
    if (!vis || !vis.rows.length) return;
    const txt = items.map((q) => q.str).join(' ').toLowerCase();
    if (/(first row|row 1)[^.]{0,40}(done|solved|circled)|done for you|\(done\)/.test(txt)) { rowsDone.add(0); const r0 = vis.rows[0]; if (r0 && r0.odd != null) found.add(r0.odd); updateHud(); }
  }
  function computeOdd() {
    if (claudeOdd) return;
    setTimeout(preDoneRows, 0);
    vis.rows.forEach((row) => {
      row.odd = null; const items2 = row.items.filter((o) => labels.get(o.id)); if (items2.length < 3) return;
      const catOf = (o) => { const l = labels.get(o.id); const k = Object.keys(l.cats).sort((a, b) => l.cats[b] - l.cats[a])[0]; return l.cats[k] >= 0.2 ? k : null; };
      const cnt = {}; items2.forEach((o) => { const c = catOf(o); if (c) cnt[c] = (cnt[c] || 0) + 1; });
      const maj = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      const out = items2.filter((o) => catOf(o) !== maj);
      if (maj && cnt[maj] >= 2 && out.length === 1 && items2.length >= row.items.length - 1) row.odd = out[0].id;
    });
  }
  const wordOf = (lab) => (qlang() === 'ta' ? lab.ta : lab.en);
  function letterOf(lab) { if (qlang() !== 'ta') return ''; return [...new Intl.Segmenter('ta', { granularity: 'grapheme' }).segment(lab.ta)][0].segment; }
  function sayPageWord() {
    if (!pageWord) return;
    const w = wordOf(pageWord), l = letterOf(pageWord);
    speakSeq(l ? [{ text: l, lang: 'ta' }, { text: w, lang: 'ta' }] : [{ text: w, lang: qlang() }]);
  }
  function askTarget() {
    const t0 = quest.targets[quest.i]; if (!t0) return;
    const lang = qlang(); updateHud(); fxDraw();
    const parts = [];
    for (const l of langsFor(lang)) {
      const w = l === 'ta' ? t0.lab.ta : t0.lab.en;
      if (l === 'ta') parts.push({ text: w, lang: l }, { text: QUEST.findPicTa.ta, lang: l });
      else parts.push({ text: QUEST.find.en, lang: l }, { text: w, lang: l });
    }
    speakSeq(parts);
  }

  /* ---------- tools ---------- */
  function setTool(id, silent) {
    tool = id; if (id === 'fill' || id === 'draw') lastPaint = id;
    for (const [k, b] of Object.entries(toolBtns)) b.classList.toggle('on', k === id);
    stage.dataset.tool = id; ui.dataset.tool = id;
    drawPalette(); fxDraw();
    if (!silent) sfx.pop();
    if (!silent && pickedColor && info && ['color', 'free'].includes(info.mode) && (id === 'fill' || id === 'draw') && !completed) { stepText = QUEST[id === 'draw' ? 'colorGoDraw' : 'colorGo'][qlang()]; updateHud(); }   // the line under the title always matches the tool in the child's hand
  }

  /* ---------- live coach: judges every stroke the moment the finger lifts and tells the child what to fix ---------- */
  function buildNear() {
    const S = 4, gw = Math.ceil(cw / S), gh = Math.ceil(ch / S), dark = new Uint8Array(gw * gh);
    for (let y = 0; y < ch; y++) { const row = y * cw, gy = (y / S) | 0; for (let x = 0; x < cw; x++) if (baseLum[row + x] < 150) dark[gy * gw + ((x / S) | 0)] = 1; }
    const R = 6, tmp = new Uint8Array(gw * gh), out = new Uint8Array(gw * gh);
    for (let y = 0; y < gh; y++) { let c = 0; for (let x = -R; x < gw; x++) { if (x + R < gw) c += dark[y * gw + x + R]; if (x - R - 1 >= 0) c -= dark[y * gw + x - R - 1]; if (x >= 0) tmp[y * gw + x] = c > 0 ? 1 : 0; } }
    for (let x = 0; x < gw; x++) { let c = 0; for (let y = -R; y < gh; y++) { if (y + R < gh) c += tmp[(y + R) * gw + x]; if (y - R - 1 >= 0) c -= tmp[(y - R - 1) * gw + x]; if (y >= 0) out[y * gw + x] = c > 0 ? 1 : 0; } }
    nearMask = { out, gw, S };
  }
  const nearInk = (p) => { if (!nearMask) buildNear(); const gx = Math.min(nearMask.gw - 1, Math.max(0, (p.x / nearMask.S) | 0)), gy = Math.max(0, (p.y / nearMask.S) | 0); return nearMask.out[gy * nearMask.gw + gx] === 1; };
  const COACH = {
    boxOut: { en: 'You went outside the box. Write inside the box!', ta: 'பெட்டிக்கு வெளியே போய்விட்டாய். பெட்டிக்கு உள்ளே எழுது!' },
    offLine: { en: 'You left the dotted line. Follow the dots slowly!', ta: 'புள்ளிக் கோட்டை விட்டு வெளியே போய்விட்டாய். புள்ளிகளின் மேலேயே மெதுவாக எழுது!' },
    scribble: { en: 'Slowly, slowly! Write one neat letter.', ta: 'மெதுவா, பொறுமையா எழுது! ஒரு அழகான எழுத்து எழுது.' },
    wrongBox: { en: 'Not that box. Write in box', ta: 'அந்தப் பெட்டி இல்லை. இந்தப் பெட்டியில் எழுது:' },
    good: { en: 'Yes, just like that! Keep going.', ta: 'ஆமா, அப்படித்தான்! தொடர்ந்து எழுது.' },
  };
  function coach(kind, extra) {
    const now = performance.now(), l = qlang(); if (now - lastCoach < 2200 || (coachAt[kind] && now - coachAt[kind] < 5000)) return false;
    lastCoach = coachAt[kind] = now; const text = COACH[kind][l] + (extra ? ' ' + extra : '');
    stepText = text; updateHud(); chip((kind === 'good' ? '👍 ' : '⚠️ ') + text, kind === 'good'); sfx[kind === 'good' ? 'pop' : 'oops'](); speakSeq([{ text, lang: l }], l, true); return true;
  }
  function judgeStroke(pp) {
    if (!(info.mode === 'trace' || wboxes.length) || pp.len < cw * 0.04 || completed) return;   // colouring and free drawing are never scolded: scribbling is normal there
    const pts = pp.pts; let verdict = null, extra = '';
    if (wboxes.length) {
      const inB = (p, b) => p.x / cw >= b.x - 0.006 && p.x / cw <= b.x + b.w + 0.006 && p.y / ch >= b.y - 0.006 && p.y / ch <= b.y + b.h + 0.006;
      const k0 = wboxes.findIndex((b) => inB(pts[0], b));
      if (k0 >= 0) { const b = wboxes[k0]; const out = pts.filter((p) => !inB(p, b)).length / pts.length; if (out > 0.25) verdict = 'boxOut'; else { const cur = wCur(); if (cur >= 0 && k0 > cur && !boxDone(k0)) { verdict = 'wrongBox'; extra = String(cur + 1); } } }
      else if (pts.filter((p) => !wboxes.some((b) => inB(p, b))).length / pts.length > 0.6) verdict = 'boxOut';
    } else if (info.mode === 'trace') { const off = pts.filter((p) => !nearInk(p)).length / pts.length; if (off > 0.45) verdict = 'offLine'; }
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), diag = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    if (!verdict && pp.len > Math.max(cw * 0.3, diag * 5)) verdict = 'scribble';
    if (verdict) { coach(verdict, extra); return; }
    goodInk += pp.len; okStrokes++; if (okStrokes % 4 === 0) coach('good');
  }

  /* ---------- tracing / writing pages: progress = how much of the printed guide really has the child's ink on it ---------- */
  let guide = null, traceSt = null;
  const TS = 4, ZONE_NEED = 0.98, ZONE_ALL = 0.99, BOX_NEED = 0.98, TR = 3;   // grid cell (canvas px); share of the guide that must be inked; how far (cells) ink may sit from the guide
  function buildGuide() {
    const gw = Math.ceil(cw / TS), gh = Math.ceil(ch / TS), N = gw * gh, dark = new Uint8Array(N), grey = new Uint8Array(N);
    for (let y = 0; y < ch; y++) { const row = y * cw, gy = ((y / TS) | 0) * gw; for (let x = 0; x < cw; x++) { const l = baseLum[row + x]; if (l < 215) { const k = gy + ((x / TS) | 0); grey[k] = 1; if (l < 150) dark[k] = 1; } } }
    const zone = Uint8Array.from(dark);
    const cut = (x0, y0, x1, y1, a) => { const A = a || zone; for (let y = Math.max(0, Math.floor(y0 * gh)); y < Math.min(gh, Math.ceil(y1 * gh)); y++) for (let x = Math.max(0, Math.floor(x0 * gw)); x < Math.min(gw, Math.ceil(x1 * gw)); x++) A[y * gw + x] = 0; };
    cut(0, 0, 1, 0.15); cut(0, 0.94, 1, 1); cut(0, 0, 0.05, 1); cut(0.95, 0, 1, 1);                      // header, footer, page border
    for (const o of vis.objects || []) if (o.chroma > 22) cut(o.x - 0.01, o.y - 0.01, o.x + o.w + 0.01, o.y + o.h + 0.01);   // pictures
    for (const it of items || []) if (it.str && it.str.trim()) cut(it.x - 0.005, it.y - 0.005, it.x + it.w + 0.005, it.y + it.h + 0.005);   // printed words
    for (const b of wboxes) if (!b.big) cut(b.x - 0.01, b.y - 0.01, b.x + b.w + 0.01, b.y + b.h + 0.01);   // the writing boxes are measured on their own
    const LONG = Math.round(gw * 0.22), kill = new Uint8Array(N);                                            // frames and ruled lines are long straight runs: letters are not
    for (let y = 0; y < gh; y++) { let x = 0; while (x < gw) { if (!zone[y * gw + x]) { x++; continue; } let e = x; while (e < gw && zone[y * gw + e]) e++; if (e - x >= LONG) for (let k = x; k < e; k++) kill[y * gw + k] = 1; x = e; } }
    for (let x = 0; x < gw; x++) { let y = 0; while (y < gh) { if (!zone[y * gw + x]) { y++; continue; } let e = y; while (e < gh && zone[e * gw + x]) e++; if (e - y >= LONG * 0.7) for (let k = y; k < e; k++) kill[k * gw + x] = 1; y = e; } }
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (kill[y * gw + x]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) zone[yy * gw + xx] = 0; }
    let zn = 0; for (let i = 0; i < N; i++) zn += zone[i];
    // the big-letter guide is only counted when it really is a dashed / dotted guide (lots of small dashes). A solid drawing, a caption or a frame is not something to trace, so a page like that is measured by its writing boxes alone.
    let dashFrac = 0;
    if (zn >= 40) {
      const seen = new Uint8Array(N); let dash = 0;
      for (let i0 = 0; i0 < N; i0++) { if (!zone[i0] || seen[i0]) continue; const st = [i0], comp = []; seen[i0] = 1; while (st.length) { const i = st.pop(); comp.push(i); const x = i % gw, y = (i / gw) | 0; for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < gw - 1], [i - gw, y > 0], [i + gw, y < gh - 1], [i - gw - 1, x > 0 && y > 0], [i - gw + 1, x < gw - 1 && y > 0], [i + gw - 1, x > 0 && y < gh - 1], [i + gw + 1, x < gw - 1 && y < gh - 1]]) if (ok && zone[j] && !seen[j]) { seen[j] = 1; st.push(j); } } if (comp.length <= 120) dash += comp.length; }
      dashFrac = dash / zn; if (dashFrac < 0.7) zn = 0;
    }
    let bigCells = null;   // the big dashed letter = the biggest cluster of dashes (not the Name / Date line, not a picture's outline)
    if (zn >= 40 && wboxes.length) {
      const R = 5, t1 = new Uint8Array(N), dil = new Uint8Array(N);
      for (let y = 0; y < gh; y++) { let c = 0; for (let x = -R; x < gw; x++) { if (x + R < gw) c += zone[y * gw + x + R]; if (x - R - 1 >= 0) c -= zone[y * gw + x - R - 1]; if (x >= 0) t1[y * gw + x] = c > 0 ? 1 : 0; } }
      for (let x = 0; x < gw; x++) { let c = 0; for (let y = -R; y < gh; y++) { if (y + R < gh) c += t1[(y + R) * gw + x]; if (y - R - 1 >= 0) c -= t1[(y - R - 1) * gw + x]; if (y >= 0) dil[y * gw + x] = c > 0 ? 1 : 0; } }
      const lab = new Int32Array(N); let nl = 0; const cnt = [0];
      for (let i0 = 0; i0 < N; i0++) { if (!dil[i0] || lab[i0]) continue; nl++; cnt[nl] = 0; const st = [i0]; lab[i0] = nl; while (st.length) { const i = st.pop(); if (zone[i]) cnt[nl]++; const x = i % gw, y = (i / gw) | 0; for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < gw - 1], [i - gw, y > 0], [i + gw, y < gh - 1]]) if (ok && dil[j] && !lab[j]) { lab[j] = nl; st.push(j); } } }
      let best = 1; for (let k = 2; k <= nl; k++) if (cnt[k] > cnt[best]) best = k;
      bigCells = []; let x0 = gw, y0 = gh, x1 = 0, y1 = 0;
      for (let i = 0; i < N; i++) if (zone[i] && lab[i] === best) { bigCells.push(i); const x = i % gw, y = (i / gw) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (bigCells.length < 40) bigCells = null;
      else if (!wboxes[0].big) {   // the big dashed letter is where the page starts: it becomes box 1, the practice boxes follow
        const pad = 0.012, bx = Math.max(0, x0 / gw - pad), by = Math.max(0, y0 / gh - pad);
        wboxes.unshift({ x: bx, y: by, w: Math.min(1, (x1 + 1) / gw + pad) - bx, h: Math.min(1, (y1 + 1) / gh + pad) - by, big: true }); wInk.unshift(0);
        stepText = boxText(); fxDraw(); updateHud();
      }
    }
    const boxes = wboxes.map((b) => {   // each writing box: its own printed (grey) letter, not counting the box's border
      if (b.big && bigCells) return { big: true, huge: true, cells: bigCells, gc: bigCells.length };
      const x0 = Math.floor(b.x * gw) + 3, y0 = Math.floor(b.y * gh) + 3, x1 = Math.ceil((b.x + b.w) * gw) - 3, y1 = Math.ceil((b.y + b.h) * gh) - 3, cells = []; let gc = 0;
      for (let y = Math.max(0, y0); y < Math.min(gh, y1); y++) for (let x = Math.max(0, x0); x < Math.min(gw, x1); x++) if (grey[y * gw + x]) { cells.push(y * gw + x); gc++; }
      return { x0, y0, x1, y1, cells, gc, huge: !!b.big };
    });
    guide = { gw, gh, N, zone, zn: wboxes.some((b) => b.big) ? 0 : zn, boxes, nb: wboxes.length, dashFrac };   // once the big letter is box 1 it is not counted twice
  }
  function recountTrace() {
    if (!cw || !baseLum || !baseLum.length || !vis || !info || !(info.mode === 'trace' || wboxes.length)) { traceSt = null; return; }   // only tracing / writing pages need this
    if (!guide || guide.nb !== wboxes.length) buildGuide();
    const { gw, gh, N } = guide, d = ic.getImageData(0, 0, cw, ch).data, ink = new Uint8Array(N);
    for (let y = 0; y < ch; y++) { const row = y * cw, gy = ((y / TS) | 0) * gw; for (let x = 0; x < cw; x++) if (d[(row + x) * 4 + 3] > 40) ink[gy + ((x / TS) | 0)] = 1; }
    const tmp = new Uint8Array(N), near = new Uint8Array(N);   // ink spread by TR cells: "the pen went over / right next to this part of the guide"
    for (let y = 0; y < gh; y++) { let c = 0; for (let x = -TR; x < gw; x++) { if (x + TR < gw) c += ink[y * gw + x + TR]; if (x - TR - 1 >= 0) c -= ink[y * gw + x - TR - 1]; if (x >= 0) tmp[y * gw + x] = c > 0 ? 1 : 0; } }
    for (let x = 0; x < gw; x++) { let c = 0; for (let y = -TR; y < gh; y++) { if (y + TR < gh) c += tmp[(y + TR) * gw + x]; if (y - TR - 1 >= 0) c -= tmp[(y - TR - 1) * gw + x]; if (y >= 0) near[y * gw + x] = c > 0 ? 1 : 0; } }
    let near5 = null;
    if (guide.boxes.some((b) => b.huge)) {
      const R = 5, t5 = new Uint8Array(N); near5 = new Uint8Array(N);
      for (let y = 0; y < gh; y++) { let c = 0; for (let x = -R; x < gw; x++) { if (x + R < gw) c += ink[y * gw + x + R]; if (x - R - 1 >= 0) c -= ink[y * gw + x - R - 1]; if (x >= 0) t5[y * gw + x] = c > 0 ? 1 : 0; } }
      for (let x = 0; x < gw; x++) { let c = 0; for (let y = -R; y < gh; y++) { if (y + R < gh) c += t5[(y + R) * gw + x]; if (y - R - 1 >= 0) c -= t5[(y - R - 1) * gw + x]; if (y >= 0) near5[y * gw + x] = c > 0 ? 1 : 0; } }
    }
    let zc = 0; if (guide.zn >= 40) for (let i = 0; i < N; i++) if (guide.zone[i] && near[i]) zc++;
    const boxes = guide.boxes.map((b) => {
      if (b.gc >= 10) { const nr = b.huge && near5 ? near5 : near; let c = 0; for (const k of b.cells) if (nr[k]) c++; const cov = c / b.gc, p = Math.min(1, cov / (b.huge ? ZONE_NEED : BOX_NEED)); return { cov, p: p >= 1 ? 1 : Math.min(0.95, p), done: p >= 1 }; }
      let n = 0, mx0 = 1e9, my0 = 1e9, mx1 = -1, my1 = -1;   // a blank box: a real letter-sized piece of writing, not a straight line across it
      for (let y = Math.max(0, b.y0); y < Math.min(gh, b.y1); y++) for (let x = Math.max(0, b.x0); x < Math.min(gw, b.x1); x++) if (ink[y * gw + x]) { n++; if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; }
      const bw = Math.max(1, b.x1 - b.x0), bh = Math.max(1, b.y1 - b.y0), p = n ? Math.min(1, n / (0.04 * bw * bh), (mx1 - mx0 + 1) / (0.3 * bw), (my1 - my0 + 1) / (0.3 * bh)) : 0;
      return { cov: p, p: p >= 1 ? 1 : Math.min(0.95, p), done: p >= 1 };
    });
    traceSt = { zone: guide.zn >= 40 ? zc / guide.zn : null, boxes };
  }
  function traceRatio() {   // null = this page has nothing the app can measure
    const st = traceSt; if (!st) return null; if (traceComplete()) return 1; const parts = [];
    if (wboxes.length && st.boxes.length === wboxes.length) parts.push(st.boxes.reduce((a, b) => a + b.p, 0) / wboxes.length);
    if (st.zone !== null) parts.push(Math.min(1, st.zone / ZONE_ALL));
    return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null;
  }
  function traceComplete() {   // every writing box really written AND the big letter really traced (when the page has one): then the page is done, whatever step a lesson is on
    const st = traceSt; if (!st || !(info.mode === 'trace' || wboxes.length > 0) || !((wboxes.length && st.boxes.length === wboxes.length) || st.zone !== null)) return false;
    const boxesOk = !wboxes.length || (st.boxes.length === wboxes.length && st.boxes.every((b) => b.done));
    return boxesOk && (st.zone === null || st.zone >= ZONE_ALL);
  }
  async function finishTraceNow() {
    if (completed) return; completed = true; lesson = null; lessonBar.replaceChildren(); stepText = ''; claudeProg = 1; updateHud(); fxDraw(); confetti(60);
    await sleep(700); finishPage();   // finishPage plays the celebration and the praise itself
  }
  const traceMeasured = () => (info.mode === 'trace' || wboxes.length > 0) && traceRatio() !== null;
  const measuredRatio = () => (info.mode === 'color' || (info.mode === 'free' && sizable().length >= 1)) ? colourRatio() : traceMeasured() ? traceRatio() : null;   // null = nothing to count on this page
  const measured = () => info.mode === 'color' || traceMeasured() || (info.mode === 'free' && sizable().length >= 1);   // the app itself can count how much of the page is done

  /* ---------- writing boxes: Claude shows exactly which boxes to write in, numbers them, and the page ends when the last one is filled ---------- */
  const boxDone = (i) => !!(traceSt && traceSt.boxes[i] && traceSt.boxes[i].done);
  const wCount = () => wboxes.filter((_, i) => boxDone(i)).length;
  const wCur = () => wboxes.findIndex((_, i) => !boxDone(i));
  const boxText = () => { const n = wCount(), N = wboxes.length, l = qlang(); if (n < N && wboxes[wCur()] && wboxes[wCur()].big) return l === 'ta' ? 'முதலில் பெரிய எழுத்தின் மேல் எழுது' : 'First trace the big letter'; return n >= N ? '' : l === 'ta' ? `${N} பெட்டிகளில் ${n + 1}-வது பெட்டியில் எழுது` : `Write in box ${n + 1} of ${N}`; };
  function setupWriteBoxes(raw, lang) {
    const wb = (Array.isArray(raw) ? raw : []).map((b) => ({ x: +b.x, y: +b.y, w: +b.w, h: +b.h })).filter((b) => b.w > 0.02 && b.h > 0.01 && b.w < 0.6 && b.h < 0.3 && b.x >= 0 && b.y >= 0 && b.x + b.w <= 1.02 && b.y + b.h <= 1.02).slice(0, 60);
    for (const b of wb) { const ex = b.h * 0.22; b.y = Math.max(0, b.y - ex); b.h = Math.min(1 - b.y, b.h + 2 * ex); if (b.w * b.h > 0.035) b.big = true; }   // taller boxes; the biggest (the big letter to trace) is flagged
    if (wb.length < 2) return;
    const rows = []; for (const b of [...wb].sort((a, c) => a.y - c.y)) { const r = rows.find((q) => Math.abs(q.y - b.y) < Math.max(b.h, q.h) * 0.5); if (r) r.items.push(b); else rows.push({ y: b.y, h: b.h, items: [b] }); }
    wboxes = rows.flatMap((r) => r.items.sort((a, c) => a.x - c.x)); wInk = wboxes.map(() => 0); guide = null; recountTrace();
    stepText = boxText(); updateHud(); fxDraw();
    clearInterval(wTimer); wTimer = setInterval(() => { if (!wboxes.length || !stage.isConnected) return clearInterval(wTimer); if (!ptr) fxDraw(); }, 140);
    const N = wboxes.length, my = loadToken;
    setTimeout(() => { if (my === loadToken && !isSpeaking()) reactLive([{ text: lang === 'ta' ? `எழுதுவதற்கு ${N} பெட்டிகள் உள்ளன. முதல் பெட்டியில் எழுது!` : `There are ${N} boxes to fill. Write in the first box!`, lang }]); }, 700);
  }
  function writeTally(pts) {
    if (!wboxes.length || completed) return; const before = wCount();
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], mx = (a.x + b.x) / (2 * cw), my = (a.y + b.y) / (2 * ch), i = wboxes.findIndex((q) => mx >= q.x - 0.004 && mx <= q.x + q.w + 0.004 && my >= q.y - 0.004 && my <= q.y + q.h + 0.004);
      if (i >= 0) wInk[i] += Math.hypot(b.x - a.x, b.y - a.y);
    }
    recountTrace(); updateHud(); const now = wCount(); if (now <= before) return;
    const N = wboxes.length, left = N - now, l = qlang(); sfx.ding(); chip('✍️ ' + now + '/' + N);
    if (left === 0) {
      if (!traceComplete()) { stepText = l === 'ta' ? 'இப்போது பெரிய எழுத்தின் மேலும் எழுது!' : 'Now trace the big letter too!'; updateHud(); fxDraw(); return; }   // every box is done but the big letter is not
      finishTraceNow(); return;
    }
    stepText = boxText(); updateHud(); fxDraw(); lastReact = 0;
    reactNow([{ text: l === 'ta' ? `${now}-வது பெட்டி முடிந்தது! இன்னும் ${left} மீதம்.` : `Box ${now} done! ${left} more to go.`, lang: l }], { action: 'finished writing in a box', boxNumber: now, boxesTotal: N, boxesLeft: left });
  }

  /* ---------- progress / HUD ---------- */
  function need() {
    switch (info.mode) {
      case 'color': return Math.max(1, Math.min(14, Math.ceil(sizable().length * 0.9)));
      case 'trace': return 1;
      case 'free': return sizable().length >= 1 ? Math.min(14, sizable().length) : 3;
      case 'pair': return pairs.length;
      case 'shadow': return shadows.length;
      case 'quest': return quest.targets.length;
      case 'odd': return Math.max(1, vis.rows.filter((r) => r.items.length >= 3).length);
      default: return Math.max(1, Math.min(6, vis.objects.length));
    }
  }
  function have() {
    switch (info.mode) {
      case 'color': case 'free': return sizable().filter((r) => areaOf[r.id] && (rcount[r.id] || 0) / areaOf[r.id] >= 0.8).length;
      case 'trace': return Math.min(1, inkLen / 3000);
      case 'pair': return found.size / 2;
      case 'shadow': return lines.length;
      case 'quest': return quest.i;
      case 'odd': return rowsDone.size;
      default: return found.size;
    }
  }
  function areaRatio() { // share of all colourable area that is REALLY coloured: counted from the painted pixels themselves (fills, brush, rainbow), never from "this shape was tapped"
    if (!vis) return 0;
    let tot = 0, got = 0;
    for (const r of sizable()) { const a = areaOf[r.id]; if (!a) continue; tot += a; got += Math.min(a, rcount[r.id] || 0); }
    return tot ? got / tot : 0;
  }
  function colourRatio() { const r = Math.min(1, areaRatio() / 0.995); return maxHole > 3 ? Math.min(r, 0.99) : r; }   // 100%: every shape painted all the way. Any white patch bigger than ~6 px keeps the bar below full and the page open (edge pixels next to the outline are ignored)
  /** the bar and the finish line: while Claude is reachable, a colouring / tracing / writing page can only be finished by Claude's own check of the real work */
  function ratio() { const r = rawRatio(); return manual() && info.mode !== 'color' && !lesson && !completed && claudeBase() !== null && !measured() ? Math.min(r, 0.95) : r; }   // colouring is counted by the app itself (every bit of the letter is either coloured or not); tracing / writing need Claude's eyes
  async function verifyDone() {
    if (checking || completed) return; clearTimeout(checkTimer); const lt = loadToken, r = await claudeCheck(true);
    if (r === 'more' && info.mode === 'color' && rawRatio() >= 1 && vetoes++ >= 1) { if (lt === loadToken && !completed) { completed = true; updateHud(); await sleep(900); finishPage(); } return; }   // the whole picture is coloured: Claude may ask once, not forever
    if (r === 'err' && lt === loadToken && !completed && rawRatio() >= 1 && canFinish()) { completed = true; updateHud(); await sleep(900); finishPage(); }   // Claude unreachable: the app's own count decides
  }
  function rawRatio() {
    if (info.mode === 'color') return colourRatio();   // the bar is the share of the page's colourable area that is really coloured: the whole letter / picture has to be filled
    if (lesson) return Math.min(1, lesson.i / lesson.steps.length);
    if (info.mode === 'read') return Math.min(1, readTaps / 3);
    if (info.mode !== 'color' && (info.mode === 'trace' || wboxes.length)) { const tr = traceRatio(); if (tr !== null) return tr; }   // measured from the real ink on the real guide
    if (wboxes.length && info.mode !== 'color') return wCount() / wboxes.length;
    if (info.mode === 'trace') return claudeProg !== null ? claudeProg : Math.min(0.85, goodInk / (cw * 5));   // only ink that stays on the letter counts, and only Claude's check can fill the bar
    if (info.mode === 'free' && claudeProg !== null && !sizable().length) return claudeProg;
    if (info.mode === 'free') return Math.min(1, sizable().length >= 1 ? colourRatio() : Math.max(have() / need(), inkLen / 6000));
    return Math.min(1, have() / need());
  }
  const manual = () => ['color', 'trace', 'free'].includes(info.mode);
  function updateHud() {
    const lang = qlang();
    let txt = stepText || (PROMPTS[info.mode] || PROMPTS.color)[lang];
    if (info.mode === 'quest' && quest.targets[quest.i]) txt = `${QUEST.find[lang]} ${wordOf(quest.targets[quest.i].lab)} !`;
    hudText.textContent = txt;
    langBtn.textContent = lang === 'ta' ? 'தமிழ்' : 'EN';
    langBtn.style.display = 'none';   // the language is set once in Settings
    wordBtn.style.display = pageWord ? '' : 'none';
    if (pageWord) wordBtn.textContent = `${letterOf(pageWord) ? letterOf(pageWord) + ' · ' : ''}${wordOf(pageWord)}`;
    doneBtn.style.display = manual() ? '' : 'none';
    doneBtn.classList.toggle('ready', manual() && ratio() >= (measured() ? 1 : 0.85));
    const n = need(), hv = Math.floor(have());
    hudCount.textContent = lesson ? `★ ${Math.min(lesson.i, lesson.steps.length)} / ${lesson.steps.length}` : info.mode === 'trace' || info.mode === 'free' || info.mode === 'read' ? '' : labelsReady || info.mode !== 'hunt' ? `★ ${Math.min(hv, n)} / ${n}` : '…';
    starFill.style.width = Math.round(ratio() * 100) + '%';
    titleEl.dataset.hud = hudText.textContent + (hudCount.textContent ? '  ' + hudCount.textContent : '');
  }
  async function afterAction() {
    interacted = true; acts++; updateHud(); scheduleSave(); scheduleCheck();
    if (info.mode === 'color' && !completed && rawRatio() >= 1 && !canFinish()) { const w = Math.max(300, 4200 - (performance.now() - pageT0)), lt0 = loadToken; setTimeout(() => { if (lt0 === loadToken && !completed) afterAction(); }, w); return; }
    if (info.mode === 'color' && !completed && rawRatio() >= 1 && canFinish()) { completed = true; updateHud(); await sleep(900); finishPage(); return; }
    if (traceMeasured() && !completed && traceComplete() && canFinish()) { finishTraceNow(); return; }   // the guide is really covered: the popup comes, even in the middle of a lesson
    if (manual()) { if (!nudged && ratio() >= (measured() ? 1 : 0.85) && info.mode !== 'color') { nudged = true; chip('✅ ' + (qlang() === 'ta' ? 'முடிந்ததும் ✅ தொடு!' : 'Tap ✅ when you are finished!')); tell('traceDone'); } return; }
    if (!completed && ratio() >= 1 && (!manual() || canFinish())) { completed = true; await sleep(450); finishPage(); }
  }
  async function onDone() {
    if (completed) return;
    if (!lesson && claudeBase() !== null && moreCount < 2) { const r = await claudeCheck(true); if (r === 'done') return; if (r === 'more') { moreCount++; return; } }
    if (ratio() < (measured() ? 1 : info.mode === 'trace' ? 0.85 : 0.5)) { sfx.oops(); chip('🖍️ ' + (qlang() === 'ta' ? 'இன்னும் கொஞ்சம் வண்ணம் தீட்டு!' : 'A little more first!'), false); speakSeq([{ text: QUEST.keep[qlang()], lang: qlang() }]); return; }
    completed = true; finishPage();
  }
  async function finishPage() {
    if (pageWord && !wordDone && ['trace', 'color', 'free'].includes(info.mode)) { wordDone = true; await wordQuest(pageWord); }
    const stars = wrong >= 4 ? 2 : 3;
    prog.done[pageIdx] = Math.max(prog.done[pageIdx] || 0, stars);
    const doneN = Object.keys(prog.done).length, N = src.numPages, enough = doneN >= Math.ceil(N * 0.7);
    const last = pageIdx >= N - 1;
    const wantCert = enough && !prog.cert;
    if (wantCert) prog.cert = Date.now();
    onSaveProgress(prog);
    const nextIdx = pageIdx + 1 < N ? pageIdx + 1 : nextTodo();   // pages always go in order
    const sub = info.mode === 'trace' ? QUEST.subtrace[qlang()] : info.mode === 'color' ? QUEST.subcolor[qlang()] : '';
    celebrate({
      lang: qlang(), stars, sub, big: wantCert,
      nextLabel: wantCert ? t('cert') : t('next'),
      onNext: wantCert ? () => onCertificate(true) : nextIdx != null && !(last && !wantCert && doneN >= N) ? () => loadPage(nextIdx) : undefined,
      onAgain: () => resetPage(),
    });
    if (doneN >= N && !wantCert && prog.cert) { /* final page of a finished book */ setTimeout(() => {}, 0); }
  }
  // a clear little "page finished" card (not a blocking popup): stars + how far the book is, then the next page opens by itself
  function doneCard(stars, doneN, N) {
    const ta = qlang() === 'ta', need = Math.ceil(N * 0.7);
    const card = h('div', { class: 'donecard' }, h('div', { class: 'dc-stars' }, '★'.repeat(stars) + '☆'.repeat(3 - stars)), h('div', { class: 'dc-t' }, ta ? 'அருமை! பக்கம் முடிந்தது' : 'Well done! Page finished'),
      h('div', { class: 'dc-s' }, ta ? `${doneN} / ${N} பக்கங்கள் · சான்றிதழுக்கு ${need}` : `${doneN} / ${N} pages · certificate at ${need}`));
    document.body.append(card); setTimeout(() => card.classList.add('out'), 1900); setTimeout(() => card.remove(), 2400);
  }
  function nextTodo() {
    const N = src.numPages;
    for (let k = 1; k <= N; k++) { const j = (pageIdx + k) % N; if (!prog.done[j]) return j; }
    return pageIdx + 1 < N ? pageIdx + 1 : null;
  }
  function resetPage() {
    pc.fillStyle = '#fff'; pc.fillRect(0, 0, cw, ch); ic.clearRect(0, 0, cw, ch);
    inkLen = 0; filled = new Set(); found = new Set(); pending = []; rowsDone = new Set(); lines = []; history = []; completed = false; wrong = 0; cover = null; rcount = {}; quest.i = 0; wordDone = false; nudged = false; claudeProg = null; goodInk = 0; okStrokes = 0; wInk = wboxes.map(() => 0); recountPaint(); recountTrace(); if (wboxes.length) stepText = boxText();
    updateHud(); fxDraw(); scheduleSave(); if (lesson) { lesson.i = 0; lesson.done = false; runStep(); } else if (info.mode === 'quest') askTarget();
  }

  /* ---------- voice ---------- */
  function keyPhrases(lang) {
    const cand = items.filter((i) => !JUNK.test(i.str) && i.str.length <= 40 && (lang === 'ta' ? isTamil(i.str) : !isTamil(i.str) && /[a-z]/i.test(i.str)));
    cand.sort((a, b) => b.fs - a.fs);
    const out = []; for (const c of cand) { if (!out.includes(c.str)) out.push(c.str); if (out.length >= 2) break; }
    return out;
  }
  /** the speaker button: say the CURRENT instruction again (or hush the voice if it is talking). It never restarts the page, a lesson, a game or a song. */
  function repeatCurrent() {
    if (isSpeaking()) { stopSpeaking(); return; }
    const txt = (hudText.textContent || '').replace(/\s+/g, ' ').trim(), lang = qlang();
    if (txt) speakSeq([{ text: txt, lang }], lang);
  }
  async function introSpeak(force) {
    const my = loadToken, lang = qlang();
    if (lesson) { if (force) runStep(); return; }
    if (claudeWait && !force) return;
    if (info.mode === 'quest' && quest.targets.length) { if (force) askTarget(); else { await speakSeq([{ text: PROMPTS.quest[lang], lang }]); if (my === loadToken) askTarget(); } return; }
    if (info.mode === 'read') { if (!force) await speakSeq([{ text: PROMPTS.read[lang === 'ta' ? 'ta' : 'en'], lang: lang === 'ta' ? 'ta' : 'en' }]); if (my === loadToken) readPage(my); return; }
    if (pageWord && force) { sayPageWord(); return; }
    const parts = langsFor(lang).map((l) => ({ text: (PROMPTS[info.mode] || PROMPTS.color)[l], lang: l }));
    if (info.mode === 'trace' || (force && info.mode !== 'odd' && info.mode !== 'pair' && info.mode !== 'shadow')) keyPhrases(lang).forEach((k) => parts.push({ text: k, lang }));
    await speakSeq(parts);
    if (my === loadToken) nextStep();
  }

  /* ---------- history / save ---------- */
  function snap(layers) {
    history.push(layers.map((l) => ({ l, d: (l === 'paint' ? pc : ic).getImageData(0, 0, cw, ch) })));
    if (history.length > 12) history.shift();
  }
  function undo() {
    const s = history.pop(); if (s) reactNow([RK('rUndo')], { action: 'pressed undo' });
    if (!s) { if (interacted && ['color', 'free', 'trace'].includes(info.mode)) { resetPage(); sfx.pop(); chip('↩️ ' + (qlang() === 'ta' ? 'புதிதாக!' : 'Fresh page!')); } else chip('↩️', false); return; }
    for (const { l, d } of s) (l === 'paint' ? pc : ic).putImageData(d, 0, 0);
    if (['color', 'free'].includes(info.mode)) recountPaint();
    recountTrace();
    const a = ic.getImageData(0, 0, cw, ch).data; let n = 0; for (let i = 3; i < a.length; i += 40) if (a[i] > 40) n++;
    inkLen = Math.min(inkLen, n * 10 / 6);
    sfx.pop(); updateHud(); fxDraw(); scheduleSave();
  }
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveLayers, 1200); }
  const toBlob = (c) => new Promise((r) => c.toBlob(r, 'image/png'));
  async function saveLayers() {
    clearTimeout(saveTimer);
    if (!interacted || !baseC.width) return;
    try { await store.set(`paint:${book.id}:${pageIdx}`, { paint: await toBlob(paintC), ink: await toBlob(inkC) }); } catch {}
  }
  // after reopening a page: work out again which shapes are already coloured
  function recountPaint() {
    if (!vis || !vis.regions || !cw) return;
    const W = vis.regW, H = vis.regH, d = pc.getImageData(0, 0, cw, ch).data, dk = ic.getImageData(0, 0, cw, ch).data;
    cover = new Uint8Array(W * H); rcount = {}; areaOf = {};
    const M = vis.regionMap, E = 2; // ignore the thin edge next to the outline: only the inside of a shape must be coloured
    const aE = {}, cE = {}, aF = {}, cF = {};
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const idx = y * W + x, id = M[idx]; if (!id) continue;
      const q = (Math.floor(((y + 0.5) / H) * ch) * cw + Math.floor(((x + 0.5) / W) * cw)) * 4;
      const got = d[q] < 245 || d[q + 1] < 245 || d[q + 2] < 245 || (dk[q + 3] > 40 && (dk[q] < 245 || dk[q + 1] < 245 || dk[q + 2] < 245));
      aF[id] = (aF[id] || 0) + 1; if (got) cF[id] = (cF[id] || 0) + 1;
      if (x < E || y < E || x >= W - E || y >= H - E || M[idx - E] !== id || M[idx + E] !== id || M[idx - E * W] !== id || M[idx + E * W] !== id) continue;
      aE[id] = (aE[id] || 0) + 1; if (got) { cE[id] = (cE[id] || 0) + 1; cover[idx] = 1; } else cover[idx] = 2;
    }
    for (const id in aF) { if ((aE[id] || 0) >= 12) { areaOf[id] = aE[id]; rcount[id] = cE[id] || 0; } else { areaOf[id] = aF[id]; rcount[id] = cF[id] || 0; } }
    filled = new Set(); for (const id in areaOf) if (areaOf[id] && rcount[id] / areaOf[id] >= 0.8) filled.add(+id);
    // the biggest connected patch of white still left inside a colourable shape: one visible white streak must stop a page from finishing even when the total looks high
    const ok = new Set(sizable().map((r) => r.id)); maxHole = 0; holeTot = 0;
    for (const id of ok) holeTot += areaOf[id] || 0;
    const seen = new Uint8Array(W * H);
    for (let i0 = 0; i0 < W * H; i0++) {
      if (cover[i0] !== 2 || seen[i0] || !ok.has(M[i0])) continue;
      let n = 0; const st = [i0]; seen[i0] = 1;
      while (st.length) { const i = st.pop(); n++; const x = i % W, y = (i / W) | 0; for (const [j, g] of [[i - 1, x > 0], [i + 1, x < W - 1], [i - W, y > 0], [i + W, y < H - 1], [i - W - 1, x > 0 && y > 0], [i - W + 1, x < W - 1 && y > 0], [i + W - 1, x > 0 && y < H - 1], [i + W + 1, x < W - 1 && y < H - 1]]) if (g && cover[j] === 2 && !seen[j] && M[j] === M[i0]) { seen[j] = 1; st.push(j); } }
      if (n > maxHole) maxHole = n;
    }
  }
  async function restoreLayers(i) {
    try {
      if (prog.done[i]) { store.del(`paint:${book.id}:${i}`); return; } // finished pages start fresh
      const s = await store.get(`paint:${book.id}:${i}`); if (!s) return;
      const [a, b] = await Promise.all([createImageBitmap(s.paint), createImageBitmap(s.ink)]);
      pc.drawImage(a, 0, 0, cw, ch); ic.drawImage(b, 0, 0, cw, ch); interacted = true; recountPaint();
    } catch {}
  }

  /* ---------- fill ---------- */
  function floodFill(sx, sy, hex) {
    sx = Math.round(sx); sy = Math.round(sy);
    if (sx < 0 || sy < 0 || sx >= cw || sy >= ch) return false;
    const THR = 135, N = cw * ch;
    if (baseLum[sy * cw + sx] < THR) { chip('👆 ' + t('tapWhite'), false); return false; }
    const mask = new Uint8Array(N); const stack = [sy * cw + sx]; let count = 0;
    while (stack.length) {
      let p = stack.pop(); let x = p % cw; const y = (p / cw) | 0;
      while (x > 0 && baseLum[p - 1] >= THR && !mask[p - 1]) { x--; p--; }
      let up = false, dn = false;
      while (x < cw && baseLum[p] >= THR && !mask[p]) {
        mask[p] = 1; count++;
        if (y > 0) { const q = p - cw; if (baseLum[q] >= THR && !mask[q]) { if (!up) { stack.push(q); up = true; } } else up = false; }
        if (y < ch - 1) { const q = p + cw; if (baseLum[q] >= THR && !mask[q]) { if (!dn) { stack.push(q); dn = true; } } else dn = false; }
        x++; p++;
      }
    }
    const maxFrac = info.mode === 'color' ? 0.6 : 0.45;
    if (count / N > maxFrac) { chip('✏️ ' + t('wide'), false); sfx.oops(); return false; }
    snap(['paint']);
    const id = pc.getImageData(0, 0, cw, ch), d = id.data;
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    for (let p = 0; p < N; p++) if (mask[p]) { d[p * 4] = r; d[p * 4 + 1] = g; d[p * 4 + 2] = b; d[p * 4 + 3] = 255; }
    pc.putImageData(id, 0, 0);
    recountPaint();   // progress = what is really painted now (a fill that spills over several shapes counts for all of them)
    return true;
  }

  /* ---------- pointer handling ---------- */
  let ptr = null;
  const toXY = (e) => { const r = fxC.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * cw, y: ((e.clientY - r.top) / r.height) * ch, sx: e.clientX, sy: e.clientY }; };
  fxC.addEventListener('pointerdown', (e) => {
    e.preventDefault(); if (busy) return; if (info && (info.cover || (cat === 'rhymes' && info.mode === 'read')) && tool !== 'hear') setTool('hear', true); fxC.setPointerCapture(e.pointerId);
    const p = toXY(e); ptr = { pts: [p], len: 0, hue: Math.random() * 360, t0: performance.now() };
    if ((tool === 'draw' || tool === 'rainbow') && (info.mode === 'color' || (info.mode === 'free' && sizable().length >= 1)) && vis && vis.regions.length) {
      ptr.mask = buildMask(p.x, p.y);
      if (!ptr.mask) { ptr.skip = true; chip('👆 ' + (qlang() === 'ta' ? 'வடிவத்துக்கு உள்ளே தொடங்கு!' : 'Start inside a shape!'), false); reactNow([RK('rStartInside')], { action: 'tried to colour outside any shape' }); return; }
    }
    if (tool === 'draw' || tool === 'rainbow' || tool === 'erase') {
      snap(tool === 'erase' ? ['ink', 'paint'] : ['ink']);
      dot(p);
    }
  });
  fxC.addEventListener('pointermove', (e) => {
    if (!ptr) return; e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      const p = toXY(ev), a = ptr.pts[ptr.pts.length - 1];
      const dd = Math.hypot(p.x - a.x, p.y - a.y); if (dd < 1.5) continue;
      ptr.pts.push(p); ptr.len += dd;
      if (ptr.skip) continue;
      if (tool === 'draw' || tool === 'rainbow') { brushSeg(); liveRecount(); }
      else if (tool === 'erase') seg(a, p);
      else if (tool === 'find') fxDraw();
    }
  });
  const end = (e) => {
    if (!ptr) return; const pp = ptr; ptr = null;
    const last = pp.pts[pp.pts.length - 1];
    const tapMax = Math.max(14, (14 * cw) / Math.max(1, fxC.getBoundingClientRect().width));   // ~14 screen px of finger wobble still counts as a tap
    if (tool === 'fill' && pp.len < tapMax) { if (floodFill(pp.pts[0].x, pp.pts[0].y, color)) { sfx.splash(); sparkle(last.sx, last.sy, ['✨', '💦', '🌟']); reactFill(pp.pts[0]); afterAction(); } }
    else if (tool === 'sticker' && pp.len < tapMax) { snap(['ink']); { const S = Math.round(cw * 0.13), im = stickImg(sticker); ic.drawImage(im, last.x - S / 2, last.y - S / 2, S, S); } inkLen += 700; sfx.pop(); reactNow([RK('rSticker')], { action: 'put a sticker on the page' }); sparkle(last.sx, last.sy); afterAction(); }
    else if (tool === 'draw' || tool === 'rainbow' || tool === 'erase') { if (tool !== 'erase') brushEnd(); if (tool !== 'erase') { writeTally(pp.pts); judgeStroke(pp); } reactStroke(pp.len); inkLen += tool === 'erase' ? 0 : pp.len; if (['color', 'free'].includes(info.mode)) recountPaint(); recountTrace(); if (tool !== 'erase' && pp.len > 20 && Math.random() < 0.25) sparkle(last.sx, last.sy, ['✨', '⭐']); afterAction(); }
    else if (tool === 'find') findGesture(pp);
    else if (tool === 'hear') hearAt(pp.pts[0]);
    fxDraw();
  };
  fxC.addEventListener('pointerup', end); fxC.addEventListener('pointercancel', end);

  const lw = () => SIZES[sizeI] * (cw / 1000) * (info && info.mode === 'trace' ? 0.6 : 1);
  function dot(p) {
    const c = tool === 'erase' ? null : tool === 'rainbow' ? `hsl(${ptr.hue},95%,55%)` : color;
    if (tool === 'erase') { ic.save(); ic.globalCompositeOperation = 'destination-out'; ic.beginPath(); ic.arc(p.x, p.y, lw() * 0.9, 0, 7); ic.fill(); ic.restore(); pc.fillStyle = '#fff'; pc.beginPath(); pc.arc(p.x, p.y, lw() * 0.9, 0, 7); pc.fill(); }
    else if (ptr && ptr.mask) { const g = sctx(), pad = lw() + 4, bb = [Math.max(0, p.x - pad), Math.max(0, p.y - pad), pad * 2, pad * 2]; g.clearRect(...bb); g.fillStyle = c; g.beginPath(); g.arc(p.x, p.y, lw() / 2, 0, 7); g.fill(); mergeMasked(bb); }
    else { ic.fillStyle = c; ic.beginPath(); ic.arc(p.x, p.y, lw() / 2, 0, 7); ic.fill(); }
  }
  function seg(a, b) {
    ic.lineCap = 'round'; ic.lineJoin = 'round';
    if (tool === 'erase') {
      ic.save(); ic.globalCompositeOperation = 'destination-out'; ic.lineWidth = lw() * 1.8; ic.beginPath(); ic.moveTo(a.x, a.y); ic.lineTo(b.x, b.y); ic.stroke(); ic.restore();
      pc.strokeStyle = '#fff'; pc.lineCap = 'round'; pc.lineWidth = lw() * 1.8; pc.beginPath(); pc.moveTo(a.x, a.y); pc.lineTo(b.x, b.y); pc.stroke();
      return;
    }
    if (tool === 'rainbow') { ptr.hue = (ptr.hue + 6) % 360; ic.strokeStyle = `hsl(${ptr.hue},95%,55%)`; } else ic.strokeStyle = color;
    ic.lineWidth = lw(); ic.beginPath(); ic.moveTo(a.x, a.y); ic.lineTo(b.x, b.y); ic.stroke();
  }
  let maskC = null, scratch = null;
  function sctx() { if (!scratch || scratch.width !== cw || scratch.height !== ch) { scratch = document.createElement('canvas'); scratch.width = cw; scratch.height = ch; } return scratch.getContext('2d'); }
  function mergeMasked(bb) {
    const g = sctx(); g.save(); g.globalCompositeOperation = 'destination-in'; g.drawImage(maskC, ...bb, ...bb); g.restore();
    ic.drawImage(scratch, ...bb, ...bb);
  }
  // colour only INSIDE the outline the finger started in (like a real colouring book)
  function buildMask(x, y) {
    let sx = Math.round(x), sy = Math.round(y); const THR = 135, N = cw * ch;
    if (sx < 0 || sy < 0 || sx >= cw || sy >= ch) return null;
    if (baseLum[sy * cw + sx] < THR) {
      let f = false;
      for (let r = 1; r <= 7 && !f; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) { const a = sx + dx, b = sy + dy; if (a >= 0 && b >= 0 && a < cw && b < ch && baseLum[b * cw + a] >= THR) { sx = a; sy = b; f = true; break; } }
      if (!f) return null;
    }
    const mask = new Uint8Array(N), stack = [sy * cw + sx]; let count = 0;
    while (stack.length) {
      let q = stack.pop(); let xx = q % cw; const yy = (q / cw) | 0;
      while (xx > 0 && baseLum[q - 1] >= THR && !mask[q - 1]) { xx--; q--; }
      let up = false, dn = false;
      while (xx < cw && baseLum[q] >= THR && !mask[q]) {
        mask[q] = 1; count++;
        if (yy > 0) { const u = q - cw; if (baseLum[u] >= THR && !mask[u]) { if (!up) { stack.push(u); up = true; } } else up = false; }
        if (yy < ch - 1) { const u = q + cw; if (baseLum[u] >= THR && !mask[u]) { if (!dn) { stack.push(u); dn = true; } } else dn = false; }
        xx++; q++;
      }
    }
    if (count / N > 0.55) return null; // the big white background is not a shape
    for (let pass = 0; pass < 2; pass++) { // let colour reach the middle of the outline
      const add = [];
      for (let q = 0; q < N; q++) if (!mask[q] && baseLum[q] < THR && ((q % cw && mask[q - 1]) || (q % cw < cw - 1 && mask[q + 1]) || (q >= cw && mask[q - cw]) || (q < N - cw && mask[q + cw]))) add.push(q);
      for (const q of add) mask[q] = 1;
    }
    if (!maskC || maskC.width !== cw || maskC.height !== ch) { maskC = document.createElement('canvas'); maskC.width = cw; maskC.height = ch; }
    const mg = maskC.getContext('2d'), id = mg.createImageData(cw, ch);
    for (let q = 0; q < N; q++) if (mask[q]) id.data[q * 4 + 3] = 255;
    mg.putImageData(id, 0, 0);
    const rx = Math.min(vis.regW - 1, Math.floor((sx / cw) * vis.regW)), ry = Math.min(vis.regH - 1, Math.floor((sy / ch) * vis.regH));
    return { rid: vis.regionMap[ry * vis.regW + rx] };
  }
  // smooth brush: curves through the midpoints of the finger path
  function brushSeg() {
    const P = ptr.pts, n = P.length; if (n < 2) return;
    const m = ptr.mask, g = m ? sctx() : ic, pad = lw() * 3 + 4;
    let bb = null;
    if (m) { const q = P.slice(-3); const x0 = Math.max(0, Math.min(...q.map((u) => u.x)) - pad), y0 = Math.max(0, Math.min(...q.map((u) => u.y)) - pad), x1 = Math.min(cw, Math.max(...q.map((u) => u.x)) + pad), y1 = Math.min(ch, Math.max(...q.map((u) => u.y)) + pad); bb = [x0, y0, x1 - x0, y1 - y0]; g.clearRect(...bb); }
    if (tool === 'rainbow') { ptr.hue = (ptr.hue + 5) % 360; g.strokeStyle = `hsl(${ptr.hue},95%,55%)`; } else g.strokeStyle = color;
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = lw(); g.globalAlpha = 1; g.shadowBlur = 0;
    const pen = PENS[penI][0];
    if (pen === 'crayon') { g.globalAlpha = 0.72; g.lineWidth = lw() * 1.25; g.setLineDash([lw() * 0.9, lw() * 0.25]); } else if (pen === 'marker') { g.globalAlpha = 0.55; g.lineCap = 'square'; g.lineWidth = lw() * 1.4; g.setLineDash([]); } else if (pen === 'glow') { g.shadowColor = g.strokeStyle; g.shadowBlur = lw() * 1.2; g.setLineDash([]); } else g.setLineDash([]);
    g.beginPath();
    if (n === 2) { g.moveTo(P[0].x, P[0].y); g.lineTo(P[1].x, P[1].y); }
    else { const a = P[n - 3], b = P[n - 2], c = P[n - 1]; g.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2); g.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2); }
    g.stroke(); g.globalAlpha = 1; g.shadowBlur = 0; g.setLineDash([]);
    if (m) mergeMasked(bb);
  }
  function brushEnd() { const P = ptr ? ptr.pts : null; }
  let lastLive = 0, maxHole = 0, holeTot = 0;
  function liveRecount() { // the yellow bar moves while the child paints, from the real pixels (throttled)
    const n = performance.now(); if (n - lastLive < 350 || !['color', 'free'].includes(info.mode) || !vis) return;
    lastLive = n; recountPaint(); updateHud();
  }
  /* ---------- find-game gestures ---------- */
  function inPoly(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; }
  function selectObjects(pp) {
    const O = vis.objects, toN = (p) => ({ x: p.x / cw, y: p.y / ch });
    if (pp.len < 14) {
      const q = toN(pp.pts[0]); const slack = 0.012;
      const hit = O.filter((o) => q.x >= o.x - slack && q.x <= o.x + o.w + slack && q.y >= o.y - slack && q.y <= o.y + o.h + slack);
      hit.sort((a, b) => Math.hypot(a.cx - q.x, a.cy - q.y) - Math.hypot(b.cx - q.x, b.cy - q.y));
      return hit.slice(0, 1);
    }
    const poly = pp.pts.map(toN);
    let sel = O.filter((o) => inPoly({ x: o.cx, y: o.cy }, poly));
    if (!sel.length) { // scribbles / underlines: choose the object the stroke covers most
      const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y), bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
      let best = null, bs = 0.4;
      for (const o of O) { const ix = Math.max(0, Math.min(bx1, o.x + o.w) - Math.max(bx0, o.x)), iy = Math.max(0, Math.min(by1, o.y + o.h) - Math.max(by0, o.y)); const s = (ix * iy) / (o.w * o.h); if (s > bs) { bs = s; best = o; } }
      if (best) sel = [best];
    }
    return sel;
  }
  function pulseAt(ids) { const t0 = performance.now(); (function f() { fxDraw(ids, performance.now() - t0); if (performance.now() - t0 < 900) requestAnimationFrame(f); else fxDraw(); })(); }

  function findGesture(pp) {
    if (!vis.objects.length) return;
    const sel = selectObjects(pp);
    const last = pp.pts[pp.pts.length - 1];
    if (!sel.length) { if (pp.len >= 14) chip('⭕ ' + (qlang() === 'ta' ? 'படத்தைச் சுற்றி வட்டமிடு' : 'Circle a picture!'), false); return; }
    const mode = info.mode;
    if (sel.length > (mode === 'pair' ? 2 : 1)) { chip('⭕ ' + (qlang() === 'ta' ? 'ஒரு படத்தை மட்டும் சுற்று' : 'Circle just one picture!'), false); sfx.oops(); return; }
    const lang = qlang();
    if (mode === 'pair') {
      for (const o of sel) { if (found.has(o.id)) continue; const k = pending.indexOf(o.id); if (k >= 0) pending.splice(k, 1); else pending.push(o.id); }
      sfx.pop();
      if (pending.length >= 2) {
        const [a, b] = pending.splice(0, 2);
        const ok = pairs.some((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a)) || thumbDiff(vis.objects[a].thumb, vis.objects[b].thumb) < 30;
        if (ok) { found.add(a); found.add(b); sparkle(last.sx, last.sy, ['🎉', '⭐', '💖']); afterStep(smallPraise(lang)); pulseAt([a, b]); }
        else { wrong++; afterStep(oops(lang)); pulseAt([a, b]); }
      } else if (pending.length === 1) nextStep();
      afterAction();
    } else if (mode === 'shadow') {
      const o = sel[0]; if (lines.some((l) => l.a === o.id || l.b === o.id)) return;
      const first = pending[0] != null ? vis.objects[pending[0]] : null;
      if (!first || (first.cx < 0.5) === (o.cx < 0.5)) { pending = [o.id]; sfx.pop(); nextStep(); }
      else {
        const [l, r] = first.cx < 0.5 ? [first, o] : [o, first];
        const m = shadows.find((s) => s.a === l.id);
        pending = [];
        if (m && m.b === r.id) { lines.push({ a: l.id, b: r.id }); sparkle(last.sx, last.sy, ['🎉', '🌗', '⭐']); afterStep(smallPraise(lang)); }
        else { wrong++; afterStep(oops(lang)); }
      }
      afterAction();
    } else if (mode === 'quest') {
      const o = sel[0], tg = quest.targets[quest.i]; if (!tg || found.has(o.id)) return;
      const lab = labels.get(o.id);
      if (lab && lab.i === tg.lab.i && lab.p >= 0.35) {
        found.add(o.id); sfx.ding(); sparkle(last.sx, last.sy, ['🎉', '⭐', '🌈']); fxDraw();
        busy = true; const myTok = loadToken; (async () => { await smallPraise(lang); if (myTok !== loadToken) return; await wordQuest(lab, o); if (myTok !== loadToken) return; busy = false; quest.i++; await afterAction(); if (quest.i < quest.targets.length) askTarget(); })();
      } else { wrong++; oops(lang); if (wrong % 2 === 0) { const ids = [...labels.values()].filter((l) => l.i === tg.lab.i).map((l) => l.id); pulseAt(ids); } }
    } else if (mode === 'odd') {
      const o = sel[0]; if (rowsDone.has(o.row)) return;
      const row = vis.rows[o.row];
      if (!row || row.odd == null || row.odd !== o.id) { wrong++; afterStep(oops(lang)); return; }
      rowsDone.add(o.row); found.add(o.id);
      const hype = lang === 'ta' ? ['அருமை!', 'சூப்பர்!', 'புத்திசாலி!', 'கலக்கல்!', 'மேதை!'] : ['Great thinking!', 'You are on fire!', 'Super brain!', 'Unstoppable!', 'Genius!'], icons = ['🧠', '🔥', '🌟', '🚀', '👑'], k = (rowsDone.size - 1) % 5;
      sfx.ding(); sparkle(last.sx, last.sy, ['🌟', '🧠', '✨', '🎈', '🦄']); confetti(40 + rowsDone.size * 15, { x: last.sx, y: last.sy }); chip(icons[k] + ' ' + hype[k] + (rowsDone.size > 1 ? '  ×' + rowsDone.size : ''));
      const lab = labels.get(o.id);
      afterStep(speakSeq(row && row.odd != null ? [{ text: QUEST.oddyes[lang], lang }, ...(lab && lab.p >= 0.5 ? [{ text: wordOf(lab), lang }] : [])] : [{ text: QUEST.smart[lang], lang }]));
      afterAction();
    } else {
      const o = sel[0]; if (found.has(o.id)) return;
      found.add(o.id); sparkle(last.sx, last.sy, ['🎉', '⭐', '🌈']); smallPraise(lang); afterAction();
    }
  }



  /* ---------- teacher lesson: Claude's custom steps for THIS page (tell / tap / choose / do / speak / spell) ---------- */
  let lesson = null, claudeWait = false;
  const lessonBar = h('div', { class: 'lesson-bar' }); wrap.append(lessonBar);
  const sayOf = (o) => (o && (o[qlang()] || o.en || o.ta)) || '';
  const stepSpeak = (st) => { const lang = qlang(); stepText = sayOf(st.say); updateHud(); return speakSeq(langsFor(lang).map((l) => ({ text: (st.say && (st.say[l] || st.say.en || st.say.ta)) || '', lang: l }))); };
  const lbtn = (label, fn, cls = '') => h('button', { class: 'btn lb ' + cls, onclick: fn }, label);
  function lessonNext(praise = true) {
    if (!lesson) return;
    lessonBar.replaceChildren(); lesson.i++;
    (async () => { if (praise) { try { await smallPraise(qlang()); } catch {} } if (lesson) runStep(); })();
  }
  async function runStep() {
    if (!lesson || completed) return;
    const st = lesson.steps[lesson.i], ta = qlang() === 'ta';
    if (!st && (measuredRatio() ?? 1) < 1) {   // the steps are over but the page is not: keep it open until all of it is done
      lesson = null; lessonBar.replaceChildren(); setGuide(null); stepText = ta ? 'முழுவதும் செய்து முடி!' : 'Now finish all of it!'; updateHud(); return;
    }
    if (!st) { completed = true; interacted = true; lessonBar.replaceChildren(); lesson.done = true; updateHud(); await sleep(300); finishPage(); return; }
    lessonBar.replaceChildren(); updateHud(); setGuide(null);
    if (st.type === 'tap') setTool('hear', true); else if (tool === 'hear') setTool(info.mode === 'trace' ? 'draw' : 'fill', true);
    const sp = stepSpeak(st), my = loadToken;
    if (st.type === 'tell') { await sp; if (my === loadToken && lesson) { await sleep(500); if (my === loadToken && lesson) lessonNext(false); } }   // no Next button: the teacher just moves on
    else if (st.type === 'choose') {
      const opts = shuffle((st.options || []).slice(0, 4), true);   // the right answer is not always first
      lessonBar.replaceChildren(...opts.map((o) => lbtn(sayOf(o), (e) => { if (o.correct) { e.target.classList.add('ok'); lessonNext(); } else { e.target.classList.add('no'); wrong++; oops(qlang()); } })));
    }
    else if (st.type === 'tap') { /* handled in hearAt */ }
    else if (st.type === 'do') {
      const ink0 = inkLen, fill0 = filled.size, m0 = measuredRatio();
      lessonBar.replaceChildren(lbtn(ta ? 'முடிந்தது' : "I'm done!", async (e) => {
        const m1 = measuredRatio();   // the page itself must show the work: more of the letter / guide really covered than when the step began
        const worked = (inkLen - ink0 > cw * 0.4 || filled.size > fill0) && (m0 === null || m1 === null || m1 - m0 >= 0.03 || m1 >= 0.9);
        if (!worked) { wrong++; oops(qlang()); chip(ta ? 'முதலில் செய்து பார்!' : 'Try it first!', false); return; }
        const btn = e.currentTarget; btn.disabled = true;
        const r = await claudeCheck(true, true, sayOf(st.say));   // Claude looks at the real work before the lesson moves on
        btn.disabled = false; if (r === 'more') return;
        lessonNext();
      }, 'go'));
    }
    else if (st.type === 'speak' || st.type === 'spell') {
      await sp; if (my !== loadToken || !lesson) return;
      const w = st.word || {}; lessonBar.replaceChildren(); await wordQuest({ id: -99, p: 1, i: -1, en: w.en || '', ta: w.ta || w.en || '', cat: '', cats: {}, alts: [] }); if (my === loadToken && lesson) lessonNext(false);
    }
    else lessonNext(false);
  }
  function lessonTap(p) {
    const st = lesson && lesson.steps[lesson.i]; if (!st || st.type !== 'tap' || !st.target) return false;
    const nx = p.x / cw, ny = p.y / ch, t = st.target, pad = 0.03;
    if (nx >= t.x - pad && nx <= t.x + t.w + pad && ny >= t.y - pad && ny <= t.y + t.h + pad) { flashBox = { ...t, t: performance.now() }; fxDraw(); lessonNext(); } else { wrong++; oops(qlang()); }
    return true;
  }


  /* ---------- the teacher watches the child's work: Claude looks at the page and says if it is done, or what is left ---------- */
  let checks = 0, checkTimer = 0, checking = false, moreCount = 0;
  function compositeWork() {
    const k = Math.min(1, 900 / cw), c = document.createElement('canvas'); c.width = Math.round(cw * k); c.height = Math.round(ch * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(paintC, 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'multiply'; g.drawImage(baseC, 0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; g.drawImage(inkC, 0, 0, c.width, c.height); return c;
  }
  async function claudeCheck(manual, step, task) { // -> 'done' | 'more' | 'err'   (step = checking one lesson step, not the whole page)
    const b = claudeBase(); if (b === null || completed || checking || (lesson && !step)) return 'err';
    if (!manual && (checks >= 60 || ptr)) return 'err';
    checking = true; checks++; lastCheckAt = Date.now(); const lt = loadToken, lang = qlang(), inkAt = inkLen;
    if (manual) chip(lang === 'ta' ? 'ஆசிரியர் பார்க்கிறார்…' : 'Teacher is looking…');
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 120000);
    try {
      const res = await fetch(b + '/api/check', { method: 'POST', signal: ctl.signal, headers: { 'x-hp-key': window.__hpKey || '', 'x-hp-device': hpDevice() }, body: JSON.stringify({ title: book.title, cat, task: task || stepText || (PROMPTS[info.mode] || PROMPTS.color).en, boxes: wboxes.length ? { total: wboxes.length, done: wCount() } : undefined, text: items.map((i) => i.str).join(' ').slice(0, 300), image: compositeWork().toDataURL('image/jpeg', 0.8).split(',')[1] }) });
      if (!res.ok) return 'err'; const r = await res.json(); if (lt !== loadToken || !r) return 'err';
      if (step) { const sy = r.say && String(r.say[lang] || r.say.en || '').trim(); if (sy) speakSeq([{ text: sy, lang }], lang, true); return r.done ? 'done' : 'more'; }
      if (typeof r.progress === 'number') { claudeProg = Math.max(0, Math.min(r.done ? 1 : 0.95, r.progress / 100)); updateHud(); }   // the yellow bar now shows what Claude saw, not how much ink there is
      const say = r.say && String(r.say[lang] || r.say.en || '').trim();
      if (r.done && ((!canFinish() && !manual) || (!step && measured() && rawRatio() < 1) || (!step && !measured() && (info.mode === 'trace' ? goodInk < cw * 2 : info.mode === 'free' && inkLen < cw * 3)))) r.done = false;   // Claude's 'done' never beats the page: measurable pages need the real coverage, the rest need real writing   // Claude cannot end a colouring page before the letter / picture is really filled   // too early: never finish a page the child has barely touched
      if (r.done) { completed = true; claudeProg = 1; updateHud(); await sleep(900); if (say) { stepText = say; updateHud(); await speakSeq([{ text: say, lang }], lang, true); } if (lt === loadToken) finishPage(); return 'done'; }
      if (say && (manual || (!ptr && performance.now() - lastCoach > 2500))) { stepText = say; updateHud(); speakSeq([{ text: say, lang }], lang, true); }
      return 'more';
    } catch { return 'err'; } finally { clearTimeout(to); checking = false; if (lt === loadToken && !completed && inkLen > inkAt + cw * 0.15) scheduleCheck(); }
  }
  function scheduleCheck() {   // Claude watches after every pause in the child's drawing
    clearTimeout(checkTimer);
    if (!['color', 'free', 'trace'].includes(info.mode) || lesson || completed || claudeBase() === null || inkLen < cw * 0.2) return;
    const wait = Math.max(2500, 9000 - (Date.now() - lastCheckAt));
    checkTimer = setTimeout(() => claudeCheck(false), wait);
  }

  /* ---------- reading mode: text pages (rhymes, stories) read aloud line by line ---------- */
  let readTaps = 0, readSeq = 0;
  function textLines() {
    const its = items.filter((i) => i.str && i.str.trim());
    const rows = [];
    for (const it of its.slice().sort((a, b) => a.y - b.y)) {
      const cy = it.y + it.h / 2, R = rows.find((r) => Math.abs(r.cy - cy) < Math.min(r.h, it.h) * 0.5);
      if (R) { R.its.push(it); R.cy = (R.cy * (R.its.length - 1) + cy) / R.its.length; } else rows.push({ cy, h: it.h, its: [it] });
    }
    const lines = [];
    for (const R of rows) {
      R.its.sort((a, b) => a.x - b.x);
      let cur = null;
      for (const it of R.its) {
        const fs = it.fs || it.h * 0.8;
        if (cur && it.x - (cur.x + cur.w) < fs * 3) {
          const gap = it.x - (cur.x + cur.w), raw = it.str, sp = /^\s/.test(raw) || /\s$/.test(cur.raw) || gap > fs * 0.22;
          cur.str += (sp ? ' ' : '') + raw.trim(); cur.raw = raw;
          const x1 = Math.max(cur.x + cur.w, it.x + it.w), y0 = Math.min(cur.y, it.y), y1 = Math.max(cur.y + cur.h, it.y + it.h);
          cur.w = x1 - cur.x; cur.y = y0; cur.h = y1 - y0;
        } else { cur = { str: it.str.trim(), raw: it.str, x: it.x, y: it.y, w: it.w, h: it.h }; lines.push(cur); }
      }
    }
    return lines.map((l) => ({ ...l, str: l.str.replace(/\s+/g, ' ').trim() })).filter((l) => /[A-Za-z஀-௿]{2}/.test(l.str)).sort((a, b) => a.y - b.y || a.x - b.x);
  }
  // a simple cheerful tune for any line: one note per syllable, rising, rising higher, falling, then home
  function autoMelody(str, idx) {
    const sy = Math.max(2, Math.min(14, str.split(/\s+/).reduce((n, w) => n + Math.max(1, (w.toLowerCase().replace(/e$/, '').match(/[aeiouy]+|[஀-௿]/g) || []).length), 0)));
    const scale = [60, 62, 64, 67, 69, 72], [a0, a1] = [[0, 3], [1, 4], [4, 2], [3, 0]][idx % 4];
    return Array.from({ length: sy }, (_, k) => [scale[Math.max(0, Math.min(5, Math.round(a0 + (a1 - a0) * (k / Math.max(1, sy - 1))) + (k % 3 === 1 ? 1 : 0)))], k === sy - 1 ? 2 : 1]);
  }
  async function speakLine(L, idx = 0) {
    flashBox = { ...L, t: performance.now() }; fxDraw();
    const t0 = performance.now(), mel = autoMelody(L.str, idx);
    await Promise.all([speak(L.str, isTamil(L.str) ? 'ta' : 'en'), playMelody(mel)]);
    if (performance.now() - t0 < 900) await sleep(900 - (performance.now() - t0));
  }
  // printed headings (I TERM ENGLISH, RHYME TIME) and bare numbers are not part of the song
  const isHeading = (t) => { const w = t.replace(/\(\s*\d+\s*\)/g, '').trim().split(/\s+/).filter((x) => /\p{L}/u.test(x)); return !w.length || (w.length <= 5 && w.every((x) => x === x.toUpperCase() && x !== x.toLowerCase())) || /^(page|pg)/i.test(t); };
  async function readPage(my, sung) {
    const id = ++readSeq, ql = qlang(); let L;
    if (sung && sung.length) { // lines chosen by Claude; find each one on the page so it can be highlighted
      const tl = textLines(), tok = (x) => new Set(x.toLowerCase().replace(/[^\p{L}\p{M}\s]/gu, ' ').split(/\s+/).filter(Boolean));
      const usedL = new Set();   // every sung line gets its OWN line on the page, so the orange box never goes missing or doubles up
      L = sung.map((str, k) => { const A = tok(str); let best = null, bs = 0.3; for (const l of tl) { if (usedL.has(l)) continue; const B = tok(l.str), n = [...A].filter((w) => B.has(w)).length / Math.max(1, Math.min(A.size, B.size)); if (n > bs) { bs = n; best = l; } } if (!best && tl.length === sung.length && !usedL.has(tl[k])) best = tl[k]; if (best) usedL.add(best); return best ? { ...best, str } : { str, x: 0, y: 0, w: 0, h: 0 }; });
    } else L = textLines().filter((l) => l.w * l.h > 0 && !isHeading(l.str));
    const alive = () => id === readSeq && my === loadToken;
    if (!L.length) return;   // nothing to read on this page: no confetti, no microphone
    const lang = (l) => (isTamil(l.str) ? 'ta' : 'en');
    stepText = ql === 'ta' ? 'பாடத் தயாராகிறேன்…' : 'Getting ready to sing…'; updateHud();
    const micOk = await micOpen();
    const prompts = ['singTurn', 'singAgain', 'singGood', 'singKeep', 'singNow'].map((k) => ({ text: QUEST[k][ql], lang: ql }));
    const items4 = L.map((l, i) => ({ text: l.str, lang: lang(l), tune: i }));
    await Promise.all([preloadSing(items4.slice(0, 3), 20000), preloadSpeech(prompts)]);   // start as soon as the first lines are ready ...
    preloadSing(items4.slice(3), 120000);                                                  // ... the rest is made while the first lines are sung
    stepText = ''; updateHud(); if (!alive()) { if (id === readSeq) micClose(); return; }
    const sing = async (l, i) => {
      if (l.w * l.h > 0) flashBox = { ...l, t: performance.now() }; fxDraw();   // a line the page can't place keeps the last box instead of hiding it
      const t0 = performance.now(), beat = startBeat(); let ok = false;
      try { ok = await singLine(l.str, lang(l), i); } finally { beat(); }   // singLine already speaks the line itself when the sung clip is not available
      if (performance.now() - t0 < 700) await sleep(700 - (performance.now() - t0));
    };
    // two lines at a time: Claude sings them, then it is the child's turn (kept short, so a whole page takes minutes, not half an hour)
    for (let g = 0; g < L.length; g += 2) {
      const grp = L.slice(g, g + 2), words = grp.reduce((n, l) => n + l.str.split(/\s+/).length, 0), win = Math.min(10000, 1500 + words * 480);
      for (let k = 0; k < grp.length; k++) { if (!alive()) { if (id === readSeq) micClose(); return; } await sing(grp[k], g + k); }
      if (!alive()) { if (id === readSeq) micClose(); return; }
      if (!micOk) { await sleep(win * 0.7); continue; }   // no microphone: the child still gets a turn
      let sang = false, lastMs = 0;
      for (let tries = 0; tries < 2 && !sang && alive(); tries++) {
        stepText = ql === 'ta' ? 'உன் முறை! பாடு!' : 'Your turn! Sing!'; updateHud(); sfx.pop();
        if (g === 0 && !tries) await speakSeq([{ text: QUEST.singTurn[ql], lang: ql }]);
        if (tries) { await speakSeq([{ text: QUEST.singAgain[ql], lang: ql }]); for (let k = 0; k < grp.length && alive(); k++) await sing(grp[k], g + k); if (!alive()) break; }
        const r = await listenForSinging(win); sang = r.heard; lastMs = r.ms || 0;
      }
      stepText = ''; updateHud(); if (!alive()) break;
      const sungText = grp.map((l) => l.str).join(' / ');
      if (sang) { sfx.ding(); lastReact = 0; await reactNow([{ text: QUEST.singGood[ql], lang: ql }], 'sang "' + sungText + '" out loud for about ' + Math.max(1, Math.round(lastMs / 1000)) + ' seconds (a live voice reaction: praise exactly this, e.g. the words or the effort; never say you recorded anything)'); }
      else { lastReact = 0; await reactNow([{ text: QUEST.singKeep[ql], lang: ql }], 'was asked to sing "' + sungText + '" but stayed quiet / sang too softly (cheer them on gently to sing louder with you)'); }
      await sleep(200);
    }
    if (id === readSeq) micClose();   // a newer page may already be using the microphone
    if (!alive()) return;
    flashBox = null; fxDraw(); interacted = true; readTaps = Math.max(readTaps, 3);
    if (!completed && !lesson) { completed = true; finishPage(); }
  }
  function hearAt(p) {
    if (lesson && lessonTap(p)) { interacted = true; return; }
    const nx = p.x / cw, ny = p.y / ch, lang = qlang();
    if (info.mode === 'read') return; // rhymes: tapping words does nothing
    const hit = items.filter((i) => nx >= i.x - 0.01 && nx <= i.x + i.w + 0.01 && ny >= i.y - 0.01 && ny <= i.y + i.h + 0.01).sort((a, b) => a.w * a.h - b.w * b.h)[0];
    if (hit) { const fb = flashBox = { ...hit, t: performance.now() }; speak(hit.str, isTamil(hit.str) ? 'ta' : 'en'); sfx.pop(); (function f() { fxDraw(); if (flashBox === fb && performance.now() - fb.t < 900) requestAnimationFrame(f); else if (flashBox === fb) { flashBox = null; fxDraw(); } })(); }
    else introSpeak(true);
    interacted = true;
  }
  let flashBox = null;

  function hint() {
    sfx.pop();
    if (!vis) return;
    if (info.mode === 'color') {
      const left = vis.regions.filter((r) => !filled.has(r.id)); if (!left.length) return;
      const r = rnd(left); let sx = 0, sy = 0, n = 0;
      const m = vis.regionMap; for (let y = 0; y < vis.regH; y += 2) for (let x = 0; x < vis.regW; x += 2) if (m[y * vis.regW + x] === r.id) { sx += x; sy += y; n++; }
      if (n) { const cx = (sx / n / vis.regW) * cw, cy = (sy / n / vis.regH) * ch; const t0 = performance.now(); (function f() { fxDraw(null, performance.now() - t0, { x: cx, y: cy }); if (performance.now() - t0 < 1600) requestAnimationFrame(f); else fxDraw(); })(); }
    } else if (info.mode === 'pair') { const p = pairs.find((q) => !found.has(q.a)); if (p) pulseAt([p.a, p.b]); }
    else if (info.mode === 'shadow') { const s = shadows.find((q) => !lines.some((l) => l.a === q.a)); if (s) pulseAt([s.a, s.b]); }
    else introSpeak(true);
  }

  /* ---------- fx layer drawing ---------- */
  function rr(g, x, y, w, hh, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + hh, r); g.arcTo(x + w, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function fxDraw(pulseIds, pulseT, pulsePoint) {
    fc.clearRect(0, 0, cw, ch);
    if (!vis) return;
    const box = (o, col, glow) => { fc.save(); fc.strokeStyle = col; fc.lineWidth = cw * 0.008; fc.shadowColor = col; fc.shadowBlur = glow; rr(fc, o.x * cw - 6, o.y * ch - 6, o.w * cw + 12, o.h * ch + 12, 22); fc.stroke(); fc.restore(); };
    const badge = (o) => { const bx = o.x * cw + o.w * cw, by = o.y * ch, R = cw * 0.026; fc.save(); fc.fillStyle = '#22c55e'; fc.strokeStyle = '#fff'; fc.lineWidth = R * 0.2; fc.beginPath(); fc.arc(bx, by, R, 0, 7); fc.fill(); fc.stroke(); fc.strokeStyle = '#fff'; fc.lineWidth = R * 0.32; fc.lineCap = 'round'; fc.lineJoin = 'round'; fc.beginPath(); fc.moveTo(bx - R * 0.45, by); fc.lineTo(bx - R * 0.1, by + R * 0.38); fc.lineTo(bx + R * 0.5, by - R * 0.35); fc.stroke(); fc.restore(); };
    if (guideRow != null && info.mode === 'odd') { const ro = vis.objects.filter((o) => o.row === guideRow); if (ro.length) { const x0 = Math.min(...ro.map((o) => o.x)), x1 = Math.max(...ro.map((o) => o.x + o.w)), y0 = Math.min(...ro.map((o) => o.y)), y1 = Math.max(...ro.map((o) => o.y + o.h)); fc.save(); fc.fillStyle = 'rgba(255,225,0,.22)'; fc.strokeStyle = '#facc15'; fc.lineWidth = cw * 0.007; rr(fc, x0 * cw - 14, y0 * ch - 14, (x1 - x0) * cw + 28, (y1 - y0) * ch + 28, 26); fc.fill(); fc.stroke(); fc.restore(); } }
    for (const id of found) { const o = vis.objects[id]; if (o) { box(o, '#22c55e', 16); badge(o); } }
    for (const id of pending) { const o = vis.objects[id]; if (o) box(o, '#38bdf8', 22); }
    for (const l of lines) {
      const a = vis.objects[l.a], b = vis.objects[l.b]; if (!a || !b) continue;
      box(a, '#22c55e', 12); box(b, '#22c55e', 12);
      fc.save(); fc.strokeStyle = '#22c55e'; fc.lineWidth = cw * 0.01; fc.lineCap = 'round'; fc.shadowColor = '#22c55e'; fc.shadowBlur = 10; fc.beginPath();
      const x1 = (a.x + a.w) * cw, y1 = a.cy * ch, x2 = b.x * cw, y2 = b.cy * ch; fc.moveTo(x1, y1); fc.bezierCurveTo(x1 + (x2 - x1) * 0.4, y1, x1 + (x2 - x1) * 0.6, y2, x2, y2); fc.stroke(); fc.restore();
    }
    if (!pulseIds && guideIds) { pulseIds = guideIds; pulseT = performance.now(); }
    if (pulseIds) { const k = 0.5 + 0.5 * Math.sin((pulseT || 0) / 90); for (const id of pulseIds) { const o = vis.objects[id]; if (o) box(o, `rgba(255,170,0,${0.4 + 0.6 * k})`, 30 * k + 6); } }
    if (pulsePoint) { const k = 0.5 + 0.5 * Math.sin((pulseT || 0) / 100); fc.save(); fc.strokeStyle = '#f97316'; fc.lineWidth = cw * 0.01; fc.beginPath(); fc.arc(pulsePoint.x, pulsePoint.y, cw * (0.035 + 0.03 * k), 0, 7); fc.stroke(); fc.fillStyle = '#fb923c'; fc.beginPath(); fc.arc(pulsePoint.x, pulsePoint.y, cw * 0.012, 0, 7); fc.fill(); fc.restore(); }
    if (flashBox) { fc.save(); fc.strokeStyle = '#f97316'; fc.lineWidth = cw * 0.006; rr(fc, flashBox.x * cw - 8, flashBox.y * ch - 8, flashBox.w * cw + 16, flashBox.h * ch + 16, 14); fc.stroke(); fc.restore(); }
    if (wboxes.length) { // numbered writing boxes: done = green tick, the one to write in now = glowing orange, the rest = teal dashes
      const cur = wCur(), k = 0.5 + 0.5 * Math.sin(performance.now() / 260), R = cw * 0.014;
      wboxes.forEach((b, i) => {
        const d = boxDone(i), c = i === cur, col = d ? '#22c55e' : c ? '#f97316' : 'rgba(20,150,150,.9)';
        fc.save(); fc.lineWidth = cw * (c ? 0.007 : 0.004); fc.strokeStyle = c ? `rgba(249,115,22,${0.55 + 0.45 * k})` : col; if (!d && !c) fc.setLineDash([cw * 0.01, cw * 0.008]); if (c) { fc.shadowColor = '#f97316'; fc.shadowBlur = 18 * k + 4; }
        rr(fc, b.x * cw - 3, b.y * ch - 3, b.w * cw + 6, b.h * ch + 6, 10); fc.stroke(); fc.restore();
        fc.save(); fc.fillStyle = col; fc.beginPath(); fc.arc(b.x * cw + R * 0.4, b.y * ch + R * 0.4, R, 0, 7); fc.fill(); fc.fillStyle = '#fff'; fc.font = `bold ${R * 1.15}px sans-serif`; fc.textAlign = 'center'; fc.textBaseline = 'middle'; fc.fillText(d ? '\u2713' : String(i + 1), b.x * cw + R * 0.4, b.y * ch + R * 0.4 + 1); fc.restore();
      });
    }
    if (ptr && tool === 'find' && ptr.pts.length > 1) { // glowing lasso trail
      fc.save(); fc.strokeStyle = '#ff6bd6'; fc.lineWidth = cw * 0.009; fc.lineCap = 'round'; fc.lineJoin = 'round'; fc.shadowColor = '#ff6bd6'; fc.shadowBlur = 18; fc.beginPath();
      ptr.pts.forEach((p, i) => (i ? fc.lineTo(p.x, p.y) : fc.moveTo(p.x, p.y))); fc.stroke(); fc.restore();
    }
  }

  /* ---------- say it, then spell it ---------- */
  let qpanel = null;
  let qResolve = null;   // the open word game is finished (not left hanging) when the page changes
  function closeQuestPanel() { if (qpanel) { qpanel.remove(); qpanel = null; } if (qResolve) { const r = qResolve; qResolve = null; r(); } }
  function wordQuest(lab, obj) {
    return new Promise(async (resolve) => {
      closeQuestPanel(); busy = true; qResolve = resolve;
      const lang = qlang(), word = lang === 'ta' ? lab.ta : lab.en;
      if (!word) { qResolve = null; resolve(); return; }   // no word to spell
      const letters = [...new Intl.Segmenter(lang === 'ta' ? 'ta' : 'en', { granularity: 'grapheme' }).segment(word)].map((g) => g.segment).filter((g) => g.trim()).map((g) => (lang === 'en' ? g.toUpperCase() : g));
      // picture thumbnail
      const tc = document.createElement('canvas'); tc.className = 'q-pic';
      const bx = obj || thumbBox(lab);
      const sw = bx.w * cw, sh = bx.h * ch, k = 160 / Math.max(sw, sh); tc.width = Math.round(sw * k); tc.height = Math.round(sh * k);
      const g = tc.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, tc.width, tc.height);
      g.drawImage(paintC, bx.x * cw, bx.y * ch, sw, sh, 0, 0, tc.width, tc.height); g.drawImage(inkC, bx.x * cw, bx.y * ch, sw, sh, 0, 0, tc.width, tc.height); g.globalCompositeOperation = 'multiply'; g.drawImage(baseC, bx.x * cw, bx.y * ch, sw, sh, 0, 0, tc.width, tc.height);
      const status = h('div', { class: 'q-status' });
      const body = h('div', { class: 'q-body' });
      const finish = () => { closeQuestPanel(); busy = false; resolve(); };
      qpanel = h('div', { class: 'q-overlay' }, h('div', { class: 'q-card' }, h('button', { class: 'q-close', onclick: () => { stopSpeaking(); finish(); } }, icon('close')), tc, h('div', { class: 'q-word' }, word, h('button', { class: 'q-say', onclick: () => speakSeq([{ text: word, lang }]) }, icon('speaker'))), status, body));
      ui.append(qpanel);
      const say = (key) => speakSeq([{ text: QUEST[key][lang], lang }]);
      const setStatus = (t2) => (status.textContent = noEmo(t2));

      /* step 1 — say the word */
      const mic = await canListen();
      let tries = 0;
      const spell = async () => {
        body.replaceChildren(); setStatus(QUEST.spell[lang]);
        const slots = h('div', { class: 'q-slots' }, letters.map(() => h('span', { class: 'q-slot' })));
        const tiles = h('div', { class: 'q-tiles' });
        let pos = 0;
        const order = shuffle(letters.map((l, i) => ({ l, i })), true);   // never shown in the right order
        order.forEach(({ l }) => {
          const b = h('button', { class: 'q-tile', onclick: async () => {
            if (b.disabled) return;
            if (l === letters[pos]) {
              b.disabled = true; b.classList.add('used'); slots.children[pos].textContent = l; slots.children[pos].classList.add('ok'); pos++; sfx.pop(); sparkle(b.getBoundingClientRect().x + 20, b.getBoundingClientRect().y, ['✨', '⭐']);
              if (pos >= letters.length) {
                sfx.tada(); confetti(110); setStatus('🎉 ' + QUEST.spelled[lang]);
                await speakSeq([{ text: l, lang }, { text: QUEST.spelled[lang], lang }, { text: word, lang }]);
                await sleep(300); finish();
              } else speakSeq([{ text: l, lang }]);
            } else { b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); sfx.oops(); speakSeq([{ text: QUEST.wrongletter[lang], lang }]); }
          } }, l);
          tiles.append(b);
        });
        body.append(slots, tiles);
        await speakSeq([{ text: QUEST.spell[lang], lang }]);
      };
      const heardIt = async () => { setStatus(QUEST.heard[lang]); sfx.ding(); confetti(50); await speakSeq([{ text: QUEST.heard[lang], lang }]); spell(); };
      const micBtn = h('button', { class: 'q-mic', onclick: async () => {
        micBtn.classList.add('live'); setStatus(QUEST.listening[lang]); stopSpeaking();
        await sleep(250);   // let the voice stop first so the microphone does not hear the app itself
        const r = await listenOnce(lang, (tr) => matchesWord(tr, word)); micBtn.classList.remove('live');
        if (r.length && matchesWord(r, word)) return heardIt();
        tries++;
        if (!r.length && lastListenError === 'not-allowed') { setStatus(lang === 'ta' ? 'மைக்ரோஃபோனை அனுமதி' : 'Please allow the microphone'); chip('🎤 ' + (lang === 'ta' ? 'மைக்ரோஃபோனை அனுமதி' : 'Please allow the microphone'), false); skipBtn.style.display = ''; return; }
        if (!r.length) { setStatus(QUEST.noreco[lang]); await say('noreco'); } else { setStatus(QUEST.retry[lang]); await say('retry'); }
        if (tries >= 3) { skipBtn.style.display = ''; skipBtn.classList.add('pulse'); }
      } }, icon('mic'));
      let asked = false;
      const skipBtn = h('button', { class: 'q-skip', onclick: () => { if (!mic && !asked) { asked = true; setStatus(QUEST.saywith[lang]); say('saywith'); return; } heardIt(); } }, icon('tick', 'sm'), (lang === 'ta' ? 'சொல்லிவிட்டேன்' : 'I said it'));
      if (mic) skipBtn.style.display = 'none'; // the child has to really say it (button appears after 3 tries)
      body.append(mic ? micBtn : '', skipBtn);
      setStatus(QUEST.saywith[lang]);
      const other = langsFor(lang).filter((l) => l !== lang)[0];
      if (other) await speakSeq([{ text: QUEST.thisis[other], lang: other }, { text: other === 'ta' ? lab.ta : lab.en, lang: other }]);
      await speakSeq([{ text: QUEST.thisis[lang], lang }, { text: word, lang }, { text: QUEST.saywith[lang], lang }, { text: word, lang }]);
    });
  }

  /* ---------- navigation ---------- */
  async function go(d) { const n = pageIdx + d; if (n < 0 || n >= src.numPages) { sfx.oops(); return; } await loadPage(n); }
  const halt = () => { loadToken++; readSeq++; lesson = null; completed = true; flashBox = null; guideIds = null; guideRow = null; try { lessonBar.replaceChildren(); } catch {} stopSpeaking(); stopMelody(); stopBeat(); micClose(); }; // leaving the page: nothing may keep reading, singing or planning
  async function exit() { halt(); await saveLayers(); ro.disconnect(); removeEventListener('resize', fit); onExit(); }
  function pickPage() {
    const N = src.numPages, per = innerHeight < 560 ? 8 : innerWidth < 600 ? 12 : 15;
    let pg = Math.floor(pageIdx / per); const pages = Math.ceil(N / per);
    const grid = h('div', { class: 'pgrid pg-fixed' }), dots = h('span', { class: 'pgdots' });
    const prev = h('button', { class: 'btn alt', onclick: () => { pg--; draw(); } }, '◀'), next = h('button', { class: 'btn go', onclick: () => { pg++; draw(); } }, '▶');
    const ov = h('div', { class: 'overlay', onclick: (e) => e.target === ov && ov.remove() }, h('div', { class: 'popup wide' }, h('h2', {}, t('pickPage')), grid,
      h('div', { class: 'popup-btns', style: 'justify-content:space-between;align-items:center' }, prev, dots, pages > 1 ? next : h('button', { class: 'btn alt', onclick: () => ov.remove() }, '✖'))));
    document.body.append(ov);
    const draw = () => {
      grid.replaceChildren(); prev.disabled = pg === 0; next.disabled = pg >= pages - 1;
      dots.replaceChildren(...[...Array(pages).keys()].map((k) => h('i', { class: k === pg ? 'on' : '' })));
      (async () => {
        const my = pg;
        for (let i = my * per; i < Math.min(N, (my + 1) * per); i++) {
          const cell = h('button', { class: 'pcell' + (prog.done[i] ? ' done' : '') + (i === pageIdx ? ' cur' : ''), onclick: () => { ov.remove(); loadPage(i); } }, h('span', { class: 'pn' }, String(i + 1)), prog.done[i] ? h('span', { class: 'pd' }, icon('star')) : null);
          grid.append(cell);
          try { const c = await src.render(i, 180); if (!ov.isConnected || my !== pg) return; c.className = 'pthumb'; cell.prepend(c); } catch {}
        }
      })();
    };
    draw();
  }

  window.__hp = () => ({ dbg: { area: areaRatio(), rcount, areaOf, regions: vis && vis.regions.map((r) => [r.id, +r.frac.toFixed(3)]) }, pageWord: pageWord && pageWord.en + ':' + pageWord.ta, labels: [...labels.values()].map((l) => l.id + ':' + l.en + ':' + l.p.toFixed(2)), odd: vis && vis.rows.map((r) => r.odd), quest: quest.targets.map((q) => q.lab.en), info, vis: vis && { objects: vis.objects.map((o) => ({ id: o.id, row: o.row, x: +o.x.toFixed(3), y: +o.y.toFixed(3), w: +o.w.toFixed(3), h: +o.h.toFixed(3) })), regions: vis.regions.length, rows: vis.rows.length }, pairs, shadows, tool, have: have(), need: need(), items: items.length });
  loadPage(startPage);
  return { exit, destroy() { halt(); ro.disconnect(); removeEventListener('resize', fit); } };
}
