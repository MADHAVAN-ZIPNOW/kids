// games2.js — creative games for every shelf (letters, numbers, shapes, colours, drawing, games, stories).
// Each engine gets the "kit" from activities.js (helpers + the play shell) and runs a list of rounds.
// Nothing here repeats: every list is served through rot() — every item once before any item comes back (remembered on this device).

/** n different ids from `ids`; each id is used once before any id is used again, across plays and visits */
export function rot(key, ids, n) {
  const k = 'hp.rot.' + key; let q = []; try { q = JSON.parse(localStorage.getItem(k) || '[]').filter((x) => ids.includes(x)); } catch { /* private mode */ }
  const out = [];
  while (out.length < Math.min(n, ids.length)) {
    if (!q.length) { q = ids.filter((x) => !out.includes(x)); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } }
    out.push(q.pop());
  }
  try { localStorage.setItem(k, JSON.stringify(q)); } catch { /* ignore */ }
  return out;
}

/** runs `total` rounds; round(i, ctx) draws into ctx.area and resolves true when done without a mistake */
async function rounds(K, c, a, total, round, unit) {
  const t0 = performance.now(); let good = 0, slips = 0;
  for (let i = 0; i < total; i++) {
    const { area, foot } = K.shell(c, a, `${i + 1} / ${total}`, (i / total) * 100);
    if (a.__sess !== K.sess()) return;
    const msg = K.h('div', { class: 'a-msg' }, ' ');
    const ctx = { area, foot, msg, i, mistake: () => { slips++; K.sfx.oops(); msg.textContent = K.rnd(K.TRY[K.ui()]); msg.className = 'a-msg try'; }, praise: () => { K.sfx.ding(); msg.textContent = K.rnd(K.GOOD[K.ui()]); msg.className = 'a-msg ok'; } };
    foot.append(K.h('button', { class: 'a-btn', onclick: () => { K.sfx.pop(); K.play(c, a); } }, K.icon('undo'), K.h('span', {}, K.t('again'))));
    const ok = await round(i, ctx);
    if (a.__sess !== K.sess()) return;
    if (ok) good++;
    await K.sleep(900);
  }
  const ratio = good / total, stars = ratio >= 0.85 ? 3 : ratio >= 0.6 ? 2 : 1;
  await K.saveP(a.id, stars, good);
  K.endScreen(c, a, { stars, line: `${K.t('right')}: ${good} ${K.t('of')} ${total}`, extra: `${K.t('time')}: ${Math.round((performance.now() - t0) / 1000)}s · ${K.t('tries')}: ${total + slips}` });
}
const inst = (K, a) => K.h('p', { class: 'a-inst' }, K.L(a.inst));
const waitFor = () => { let done; const p = new Promise((r) => { done = r; }); return [p, done]; };

/* ===== ALPHABET: Pop the Letter — bubbles float up, pop only the asked letter ===== */
async function popLetter(K, c, a) {
  const ci = K.clsIdx(), A = K.P().alphabet.split(''), targets = rot('pop.' + ci, A, 6);
  await rounds(K, c, a, targets.length, async (i, x) => {
    const want = targets[i], need = ci === 0 ? 2 : ci === 1 ? 3 : 4, total = need + (ci === 0 ? 3 : ci === 1 ? 4 : 5), lower = ci >= 2;
    const sea = K.h('div', { class: 'pl-sea' }); let left = need, wrong = 0;
    const [done, finish] = waitFor();
    const letters = K.shuffle([...Array(need).fill(want), ...K.pick(A.filter((l) => l !== want), total - need)]);
    letters.forEach((l, k) => {
      const b = K.h('button', { class: 'pl-b', style: `left:${6 + (k % 4) * 23 + K.ri(-2, 2)}%;animation-duration:${9 + (k % 3) * 2}s;animation-delay:${-k * 1.4}s;--hue:${(k * 47) % 360}` }, lower && k % 2 ? l.toLowerCase() : l);
      b.onclick = () => {
        if (b.classList.contains('pop')) return;
        if (b.textContent.toUpperCase() === want) { b.classList.add('pop'); K.sfx.pop(); left--; x.msg.textContent = ' '; if (!left) { x.praise(); K.confetti(40); finish(wrong === 0); } }
        else { wrong++; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); x.mistake(); }
      };
      sea.append(b);
    });
    x.area.append(K.h('p', { class: 'a-inst' }, K.ui() === 'ta' ? `${need} “${want}” குமிழ்களைத் தொடு!` : `Pop ${need} bubble${need > 1 ? 's' : ''} with the letter ${want}!`), x.msg, sea);
    x.foot.append(K.h('button', { class: 'a-btn', onclick: () => { K.sfx.pop(); K.speak(want, 'en'); } }, K.icon('speaker'), K.h('span', {}, K.t('hear'))));
    setTimeout(() => K.speak(want, 'en'), 300);
    return done;
  });
}

/* ===== ALPHABET: Build the Word — letter tiles, spell the picture ===== */
async function buildWord(K, c, a) {
  const ci = K.clsIdx(), len = [[2, 3], [3, 4], [3, 5], [4, 6]][ci];
  const pool = K.P().pictures.filter((p) => p.en.length >= len[0] && p.en.length <= len[1] && /^[a-z]+$/.test(p.en)).map((p) => p.k);
  const keys = rot('word.' + ci, pool, Math.min(6, pool.length));
  await rounds(K, c, a, keys.length, async (i, x) => {
    const p = K.P().pictures.find((q) => q.k === keys[i]), word = p.en.toUpperCase();
    const slots = [...word].map(() => K.h('div', { class: 'bw-slot' })), tiles = [];
    let next = 0, wrong = 0; const [done, finish] = waitFor();
    const fill = (tile, ch) => { const s = slots[next]; s.textContent = ch; s.classList.add('on'); tile.classList.add('used'); tile.disabled = true; next++; K.sfx.pop(); if (next === word.length) { x.praise(); K.speak(p.en, 'en'); K.confetti(40); finish(wrong === 0); } };
    const extra = K.pick('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((l) => !word.includes(l)), ci < 2 ? 0 : 2);
    K.shuffle([...word, ...extra]).forEach((ch) => { const tl = K.h('button', { class: 'bw-tile' }, ch); tl.onclick = () => { if (ch === word[next]) fill(tl, ch); else { wrong++; tl.classList.add('shake'); setTimeout(() => tl.classList.remove('shake'), 400); x.mistake(); } }; tiles.push(tl); });
    x.area.append(K.h('p', { class: 'a-inst' }, K.L({ en: 'Spell the word. Tap the letters in order.', ta: 'சொல்லை எழுத்துக்கூட்டு. எழுத்துகளை வரிசையாகத் தொடு.' })), x.msg, K.h('div', { class: 'bw-pic' }, K.artNode(p.k)), K.h('div', { class: 'bw-slots' }, ...slots), K.h('div', { class: 'bw-tiles' }, ...tiles));
    x.foot.append(K.h('button', { class: 'a-btn', onclick: () => { K.sfx.pop(); K.speak(p.en, 'en'); } }, K.icon('speaker'), K.h('span', {}, K.t('hear'))));
    return done;
  });
}

/* ===== NUMBERS: Number Train — put the carriages in order ===== */
async function numTrain(K, c, a) {
  const ci = K.clsIdx(), plans = [
    () => { const s = K.ri(1, 5); return Array.from({ length: 4 }, (_, i) => s + i); },
    () => { const s = K.ri(1, 15); return Array.from({ length: 5 }, (_, i) => s + i); },
    () => { const st = K.rnd([2, 5, 10]), s = st * K.ri(0, 5); return Array.from({ length: 5 }, (_, i) => s + i * st); },
    () => { const st = K.rnd([10, 20, 25, 50]), s = st * K.ri(0, 4); return Array.from({ length: 5 }, (_, i) => s + i * st); }];
  const seen = new Set(), seqs = []; for (let g = 0; g < 60 && seqs.length < 6; g++) { const s = plans[ci](); const k = s.join(','); if (!seen.has(k)) { seen.add(k); seqs.push(s); } }
  await rounds(K, c, a, seqs.length, async (i, x) => {
    const seq = seqs[i], big = K.rnd([false, true]); const order = big ? [...seq].reverse() : [...seq]; let next = 0, wrong = 0; const [done, finish] = waitFor();
    const cars = K.shuffle(seq).map((n, k) => { const b = K.h('button', { class: 'nt-car', style: `--hue:${(k * 61 + n * 17) % 360}` }, K.h('b', {}, String(n)), K.h('i', {}), K.h('i', {})); b.onclick = () => { if (b.classList.contains('on')) return; if (n === order[next]) { b.classList.add('on'); b.dataset.pos = next + 1; next++; K.sfx.pop(); if (next === order.length) { x.praise(); K.confetti(40); finish(wrong === 0); } } else { wrong++; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); x.mistake(); } }; return b; });
    x.area.append(K.h('p', { class: 'a-inst' }, big ? K.L({ en: 'Tap the numbers from the BIGGEST to the smallest.', ta: 'பெரிய எண்ணிலிருந்து சிறிய எண்ணுக்கு வரிசையாகத் தொடு.' }) : K.L({ en: 'Tap the numbers from the smallest to the BIGGEST.', ta: 'சிறிய எண்ணிலிருந்து பெரிய எண்ணுக்கு வரிசையாகத் தொடு.' })), x.msg, K.h('div', { class: 'nt-train' }, K.h('div', { class: 'nt-engine' }, '🚂'), ...cars));
    return done;
  });
}

/* ===== NUMBERS: Give Me N — put exactly N things in the basket ===== */
async function giveN(K, c, a) {
  const ci = K.clsIdx(), max = [5, 10, 15, 20][ci], nums = rot('give.' + ci, Array.from({ length: max }, (_, k) => String(k + 1)), 6).map(Number);
  const names = rot('give.t', K.P().countThings.filter((k) => K.P().things[k] || K.P().pictures.find((p) => p.k === k)), nums.length);
  await rounds(K, c, a, nums.length, async (i, x) => {
    const n = nums[i], th = names[i], nm = (K.P().things[th] || K.P().pictures.find((p) => p.k === th) || { en: th, ta: th }); let inB = 0, wrong = 0; const [done, finish] = waitFor();
    const basket = K.h('div', { class: 'gn-basket' }, K.h('span', { class: 'gn-count' }, '0')), pile = K.h('div', { class: 'gn-pile' });
    const upd = () => { basket.firstChild.textContent = String(inB); };
    const items = Array.from({ length: n + K.ri(2, 4) }, () => { const it = K.h('button', { class: 'gn-item' }, K.artNode(th)); it.onclick = () => { if (it.dataset.in) { delete it.dataset.in; inB--; pile.append(it); } else { it.dataset.in = 1; inB++; basket.append(it); } K.sfx.pop(); upd(); }; return it; });
    pile.append(...items);
    const check = K.h('button', { class: 'a-btn big go', onclick: () => { if (inB === n) { x.praise(); K.speak(String(n), 'en'); K.confetti(40); finish(wrong === 0); } else { wrong++; x.mistake(); x.msg.textContent += ' ' + (inB < n ? K.L({ en: 'Add more.', ta: 'இன்னும் போடு.' }) : K.L({ en: 'Too many. Take some out.', ta: 'அதிகம். சிலவற்றை எடு.' })); } } }, K.h('span', {}, K.L({ en: 'Done', ta: 'முடிந்தது' })));
    x.area.append(K.h('p', { class: 'a-inst' }, K.ui() === 'ta' ? `கூடையில் ${n} ${nm.ta} போடு!` : `Put ${n} ${nm.en}${n > 1 && !/s$/.test(nm.en) ? 's' : ''} in the basket!`), x.msg, pile, basket, check);
    return done;
  });
}

/* ===== SORTING (shapes, colours, groups, odd/even, vowels): drag or tap each thing to its basket ===== */
const SORTS = {
  shapeSort: (K) => { const P = K.P(), ci = K.clsIdx(), kinds = rot('ss.k.' + ci, ['circle', 'square', 'triangle', 'star', 'rectangle', 'oval', 'diamond', 'hexagon', 'heart'], ci < 2 ? 2 : 3), cols = rot('ss.c', P.shapeColors, 12); return { bins: kinds.map((k) => ({ id: k, label: P.shapeNames[k] || { en: k, ta: k } })), items: K.shuffle(kinds.flatMap((k, j) => [0, 1, 2, 3].slice(0, ci < 2 ? 3 : 4).map((m) => ({ bin: k, d: { shape: k, color: cols[(j * 4 + m) % cols.length], size: 58 } })))) }; },
  colourSort: (K) => { const P = K.P(), ci = K.clsIdx(), cs = rot('cs.c' + ci, P.colours.map((x) => x.en), ci < 2 ? 2 : 3), ks = rot('cs.t', Object.keys(P.paintThings), 12); return { bins: cs.map((n) => ({ id: n, label: P.colours.find((x) => x.en === n), swatch: P.colours.find((x) => x.en === n).c })), items: K.shuffle(cs.flatMap((n, j) => [0, 1, 2, 3].slice(0, ci < 2 ? 3 : 4).map((m) => ({ bin: n, d: { paint: [ks[(j * 4 + m) % ks.length], P.colours.find((x) => x.en === n).c] } })))) }; },
  groupSort: (K) => { const P = K.P(), ci = K.clsIdx(), G = P.oddCategories, gs = rot('gs.g' + ci, Object.keys(G), ci < 2 ? 2 : 3); return { bins: gs.map((g) => ({ id: g, label: G[g] })), items: K.shuffle(gs.flatMap((g) => K.pick(G[g].items.filter((k) => P.things[k] || P.pictures.find((p) => p.k === k)), ci < 2 ? 3 : 4).map((k) => ({ bin: g, d: { things: [k, 1] } })))) }; },
  oddEven: (K) => { const ci = K.clsIdx(), max = [10, 20, 50, 100][ci], ns = K.pick(Array.from({ length: max }, (_, k) => k + 1), 10); return { bins: [{ id: 'odd', label: { en: 'Odd', ta: 'ஒற்றை' } }, { id: 'even', label: { en: 'Even', ta: 'இரட்டை' } }], items: ns.map((n) => ({ bin: n % 2 ? 'odd' : 'even', d: { text: String(n), cls: 'big' } })), tip: { en: 'Even numbers end in 0, 2, 4, 6 or 8.', ta: 'இரட்டை எண்கள் 0, 2, 4, 6, 8 இல் முடியும்.' } }; },
  vowelSort: (K) => { const ci = K.clsIdx(), V = 'AEIOU'.split(''), C = 'BCDFGHJKLMNPQRSTVWXYZ'.split(''), nv = rot('vs.v' + ci, V, ci < 2 ? 3 : 5), nc = rot('vs.c' + ci, C, ci < 2 ? 4 : 6); return { bins: [{ id: 'v', label: { en: 'Vowels  A E I O U', ta: 'உயிர் எழுத்துகள்' } }, { id: 'c', label: { en: 'Other letters', ta: 'மற்ற எழுத்துகள்' } }], items: K.shuffle([...nv.map((l) => ({ bin: 'v', d: { text: ci >= 2 && Math.random() < 0.5 ? l.toLowerCase() : l, cls: 'big' } })), ...nc.map((l) => ({ bin: 'c', d: { text: ci >= 2 && Math.random() < 0.5 ? l.toLowerCase() : l, cls: 'big' } }))]) }; },
};
async function sorter(K, c, a) {
  const total = 3;
  await rounds(K, c, a, total, async (i, x) => {
    const S = SORTS[a.sort](K), bins = S.bins; let left = S.items.length, wrong = 0, sel = null; const [done, finish] = waitFor();
    const lab = (b) => K.nm(b.label);
    const binEls = bins.map((b) => K.h('div', { class: 'so-bin', 'data-drop': '1', 'data-id': b.id, style: b.swatch ? `--sw:${b.swatch}` : '' }, K.h('b', { class: K.ui() === 'ta' ? 'ta' : '' }, lab(b)), K.h('div', { class: 'so-in' })));
    const put = (it, el, bin) => {
      if (it.bin === bin.dataset.id) { bin.lastChild.append(el); el.classList.add('placed'); el.onclick = null; K.sfx.ding(); left--; sel = null; if (!left) { x.praise(); K.confetti(60); finish(wrong === 0); } }
      else { wrong++; el.classList.remove('sel'); sel = null; el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 400); x.mistake(); }
    };
    const itemEls = S.items.map((it) => { const el = K.h('div', { class: 'so-item' }, K.render(it.d)); K.dragify(el, { onTap: () => { if (sel) sel.classList.remove('sel'); sel = el; el.classList.add('sel'); }, onDrop: (tg) => { if (tg && tg.classList.contains('so-bin')) put(it, el, tg); } }); return el; });
    binEls.forEach((b) => b.addEventListener('click', () => { if (!sel) return; const idx = itemEls.indexOf(sel); if (idx >= 0 && !sel.classList.contains('placed')) put(S.items[idx], sel, b); }));
    x.area.append(inst(K, a), x.msg, K.h('div', { class: 'so-bins' }, ...binEls), K.h('div', { class: 'so-pile' }, ...itemEls));
    return done;
  });
}

/* ===== SHAPES: Shape Hunt — tap every shape of the asked kind hidden among the others ===== */
async function shapeHunt(K, c, a) {
  const P = K.P(), ci = K.clsIdx(), all = ['circle', 'square', 'triangle', 'star', 'rectangle', 'oval', 'diamond', 'hexagon', 'heart'], targets = rot('hunt.' + ci, all, 6);
  await rounds(K, c, a, targets.length, async (i, x) => {
    const want = targets[i], need = K.ri(2, ci < 2 ? 3 : 5), distract = K.pick(all.filter((k) => k !== want), ci === 0 ? 2 : ci === 1 ? 3 : 4), cols = K.pick(P.shapeColors, 14);
    const list = K.shuffle([...Array(need).fill(want), ...distract.flatMap((d, j) => Array(2).fill(d))]); let left = need, wrong = 0; const [done, finish] = waitFor();
    const field = K.h('div', { class: 'sh-field' });
    list.forEach((k, j) => { const b = K.h('button', { class: 'sh-it', style: `left:${(j % 5) * 19 + K.ri(0, 4)}%;top:${Math.floor(j / 5) * 30 + K.ri(0, 6)}%;transform:rotate(${K.ri(-18, 18)}deg)` }, K.shapeSvg(k, cols[j % cols.length], 64)); b.onclick = () => { if (b.dataset.on) return; if (k === want) { b.dataset.on = 1; b.classList.add('got'); K.sfx.pop(); left--; if (!left) { x.praise(); K.confetti(50); finish(wrong === 0); } } else { wrong++; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); x.mistake(); } }; field.append(b); });
    const nmx = P.shapeNames[want];
    x.area.append(K.h('p', { class: 'a-inst' }, K.ui() === 'ta' ? `எல்லா ${nmx.ta} வடிவங்களையும் தொடு!` : `Find all the ${nmx.en}s!`), x.msg, field);
    return done;
  });
}

/* ===== COLOURS: Mix the Colours — which colour do these two make? ===== */
const MIXES = [['red', 'yellow', 'orange', '#ef4444', '#facc15', '#f97316'], ['blue', 'yellow', 'green', '#3b82f6', '#facc15', '#22c55e'], ['red', 'blue', 'purple', '#ef4444', '#3b82f6', '#a855f7'], ['red', 'white', 'pink', '#ef4444', '#ffffff', '#f9a8d4'], ['blue', 'white', 'light blue', '#3b82f6', '#ffffff', '#93c5fd'], ['black', 'white', 'grey', '#111827', '#ffffff', '#9ca3af'], ['red', 'green', 'brown', '#ef4444', '#22c55e', '#92400e']];
const TAMIL = { red: 'சிவப்பு', yellow: 'மஞ்சள்', blue: 'நீலம்', green: 'பச்சை', purple: 'ஊதா', orange: 'ஆரஞ்சு', pink: 'இளஞ்சிவப்பு', white: 'வெள்ளை', 'light blue': 'வெளிர் நீலம்', black: 'கருப்பு', grey: 'சாம்பல்', brown: 'பழுப்பு' };
async function mixColours(K, c, a) {
  const ci = K.clsIdx(), ids = MIXES.map((m) => m[2]), order = rot('mix.' + ci, ids, ids.length), nameC = (n) => (K.ui() === 'ta' ? TAMIL[n] : n);
  await rounds(K, c, a, order.length, async (i, x) => {
    const m = MIXES.find((q) => q[2] === order[i]), rev = ci >= 2 && i % 2 === 1; let wrong = 0; const [done, finish] = waitFor();
    const blob = (col) => K.h('span', { class: 'mx-blob', style: `background:${col}` });
    const res = K.h('span', { class: 'mx-blob big q', style: 'background:#fff' }, '?');
    const opts = K.shuffle(rev ? [[m[0], m[1]], ...K.pick(MIXES.filter((q) => q !== m), 3).map((q) => [q[0], q[1]])] : [m, ...K.pick(MIXES.filter((q) => q !== m), 3)]);
    const row = K.h('div', { class: 'mx-eq' }, blob(rev ? m[5] : m[3]), K.h('b', {}, rev ? '=' : '+'), rev ? res : blob(m[4]), K.h('b', {}, rev ? '' : '='), rev ? K.h('span') : res);
    const buttons = opts.map((o) => { const right = rev ? o[0] === m[0] && o[1] === m[1] : o[2] === m[2]; const b = K.h('button', { class: 'a-opt mx-opt' }, rev ? K.h('span', { class: 'mx-pair' }, blob(MIXES.find((q) => q[0] === o[0])[3] || '#ccc'), K.h('b', {}, '+'), blob(MIXES.find((q) => q[1] === o[1])[4] || '#ccc')) : K.h('span', { class: 'a-text mid' + (K.ui() === 'ta' ? ' ta' : '') }, nameC(o[2]))); b.onclick = () => { if (b.classList.contains('right')) return; if (right) { b.classList.add('right'); res.style.background = rev ? res.style.background : m[5]; res.textContent = ''; x.praise(); K.confetti(40); finish(wrong === 0); } else { wrong++; b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 450); x.mistake(); } }; return b; });
    x.area.append(K.h('p', { class: 'a-inst' }, rev ? K.L({ en: `Which two colours make ${m[2]}?`, ta: `எந்த இரண்டு நிறங்கள் ${TAMIL[m[2]]} நிறமாகும்?` }) : K.L({ en: 'What colour do they make together?', ta: 'இவை சேர்ந்தால் என்ன நிறம்?' }), x.msg, K.h('div', { class: 'mx-eqwrap' }, rev ? K.h('div', { class: 'mx-eq' }, K.h('span', { class: 'mx-blob big', style: `background:${m[5]}` }), K.h('b', {}, '=  ?')) : row), K.h('div', { class: 'a-opts n2' }, ...buttons)));
    return done;
  });
}

/* ===== DRAWING: Magic Sketch — free drawing with colours, brushes and stamps ===== */
async function sketch(K, c, a) {
  const { area, foot } = K.shell(c, a, '', 0); if (a.__sess !== K.sess()) return;
  const P = K.P(), cols = P.shapeColors.slice(0, 12).concat(['#ffffff']), stamps = ['star', 'heart', 'flower', 'butterfly', 'fish', 'sun'];
  const cv = K.h('canvas', { class: 'sk-cv', width: 900, height: 560 }), g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 560); g.lineCap = g.lineJoin = 'round';
  let col = cols[0], size = 10, stamp = null, drawing = false, last = null, rainbow = false, hue = 0; const undo = [];
  const snap = () => { try { undo.push(g.getImageData(0, 0, 900, 560)); if (undo.length > 12) undo.shift(); } catch { /* ignore */ } };
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 900, ((e.clientY - r.top) / r.height) * 560]; };
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); snap(); const p = pos(e); if (stamp) { const im = new Image(); im.onload = () => g.drawImage(im, p[0] - size * 3, p[1] - size * 3, size * 6, size * 6); im.src = K.pieceURL(stamp); K.sfx.pop(); return; } drawing = true; last = p; g.beginPath(); g.fillStyle = col; g.arc(p[0], p[1], size / 2, 0, 7); g.fill(); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pos(e); g.strokeStyle = rainbow ? `hsl(${(hue += 4) % 360} 90% 55%)` : col; g.lineWidth = size; g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); g.stroke(); last = p; });
  const end = () => { drawing = false; }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  const sw = cols.map((cc) => { const b = K.h('button', { class: 'sk-sw', style: `background:${cc}`, 'aria-label': cc, onclick: () => { col = cc; stamp = null; rainbow = false; mark(b); K.sfx.pop(); } }); return b; });
  const rb = K.h('button', { class: 'sk-sw rb', title: 'rainbow', onclick: () => { rainbow = true; stamp = null; mark(rb); K.sfx.pop(); } }, '🌈'); const all = [...sw, rb];
  const mark = (b) => { [...all, ...st].forEach((x) => x.classList.remove('on')); b.classList.add('on'); };
  const st = stamps.map((k) => { const b = K.h('button', { class: 'sk-st', onclick: () => { stamp = k; mark(b); K.sfx.pop(); } }, K.artNode(k)); return b; });
  const sizes = [5, 10, 20, 34].map((s) => K.h('button', { class: 'sk-sz', onclick: () => { size = s; K.sfx.pop(); } }, K.h('i', { style: `width:${6 + s / 2}px;height:${6 + s / 2}px` })));
  mark(sw[0]);
  area.append(K.h('p', { class: 'a-inst' }, K.L(a.inst)), K.h('div', { class: 'sk-wrap' }, cv), K.h('div', { class: 'sk-bar' }, ...all), K.h('div', { class: 'sk-bar' }, ...sizes, ...st));
  foot.append(K.h('button', { class: 'a-btn', onclick: () => { const s = undo.pop(); if (s) g.putImageData(s, 0, 0); K.sfx.pop(); } }, K.icon('undo'), K.h('span', {}, K.t('back'))),
    K.h('button', { class: 'a-btn', onclick: () => { snap(); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 560); K.sfx.pop(); } }, K.h('span', {}, K.L({ en: 'Clear', ta: 'அழி' }))),
    K.h('button', { class: 'a-btn go', onclick: async () => { await K.saveP(a.id, 3, 1); K.confetti(120); K.sfx.tada(); const l = document.createElement('a'); l.download = 'my-drawing.png'; l.href = cv.toDataURL('image/png'); l.click(); } }, K.h('span', {}, K.L({ en: 'Save my picture', ta: 'படத்தைச் சேமி' }))));
}

/* ===== DRAWING: Trace It — follow the dotted line with your finger ===== */
const TRACES = {
  shapes: { circle: 'M50 8 A42 42 0 1 1 49.9 8', square: 'M14 14 H86 V86 H14 Z', triangle: 'M50 10 L90 88 H10 Z', diamond: 'M50 6 L92 50 L50 94 L8 50 Z', heart: 'M50 88 C10 58 8 26 28 18 C40 14 48 22 50 30 C52 22 60 14 72 18 C92 26 90 58 50 88 Z', star: 'M50 6 L62 38 L96 38 L68 58 L78 92 L50 72 L22 92 L32 58 L4 38 L38 38 Z', hexagon: 'M27 10 H73 L96 50 L73 90 H27 L4 50 Z', cross: 'M36 8 H64 V36 H92 V64 H64 V92 H36 V64 H8 V36 H36 Z' },
  numbers: { 1: 'M38 26 L52 12 V90', 2: 'M24 30 C24 6 76 6 76 32 C76 52 24 72 22 90 H80', 3: 'M26 14 H72 L46 46 C80 42 84 92 24 86', 4: 'M64 90 V10 L18 64 H86', 5: 'M74 12 H30 L26 48 C56 36 82 52 74 74 C66 96 34 92 24 80', 6: 'M70 10 C30 20 22 60 28 78 C36 100 78 92 76 66 C74 42 36 46 28 66', 7: 'M20 12 H80 L42 90', 8: 'M50 48 C18 40 28 8 50 8 C72 8 82 40 50 48 C14 56 24 92 50 92 C76 92 86 56 50 48', 9: 'M72 34 C70 6 28 8 28 32 C28 56 70 56 72 34 L66 90' },
  letters: { A: 'M14 90 L50 10 L86 90 M28 62 H72', B: 'M22 10 V90 M22 10 H56 C84 10 84 48 56 48 H22 M56 48 C88 48 88 90 56 90 H22', C: 'M82 24 C50 -4 14 24 18 54 C22 90 62 98 84 74', D: 'M22 10 V90 H46 C92 90 92 10 46 10 Z', E: 'M80 10 H22 V90 H80 M22 48 H68', F: 'M80 10 H22 V90 M22 48 H66', H: 'M22 10 V90 M78 10 V90 M22 50 H78', I: 'M30 10 H70 M50 10 V90 M30 90 H70', L: 'M24 10 V90 H80', M: 'M16 90 V10 L50 56 L84 10 V90', O: 'M50 8 C-2 8 -2 92 50 92 C102 92 102 8 50 8', S: 'M78 22 C60 0 22 12 30 36 C38 58 76 52 72 76 C68 98 28 98 20 74', T: 'M16 12 H84 M50 12 V90', V: 'M14 10 L50 90 L86 10', Z: 'M20 12 H80 L20 90 H80' },
};
async function traceIt(K, c, a) {
  const ci = K.clsIdx(), kinds = ci === 0 ? ['shapes'] : ci === 1 ? ['shapes', 'numbers'] : ['shapes', 'numbers', 'letters'], items = [];
  kinds.forEach((kd) => rot('trace.' + kd, Object.keys(TRACES[kd]), kd === 'shapes' ? 3 : 2).forEach((k) => items.push([kd, k])));
  const order = K.shuffle(items).slice(0, 6), NS = 'http://www.w3.org/2000/svg';
  await rounds(K, c, a, order.length, async (i, x) => {
    const [kd, key] = order[i], d = TRACES[kd][key], [done, finish] = waitFor();
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('class', 'tr-svg'); svg.style.touchAction = 'none';
    const path = document.createElementNS(NS, 'path'); path.setAttribute('d', d); path.setAttribute('class', 'tr-guide'); svg.append(path);
    const len = path.getTotalLength(), pts = Array.from({ length: 28 }, (_, k) => path.getPointAtLength((len * k) / 27)), hit = new Array(pts.length).fill(false);
    const ink = document.createElementNS(NS, 'path'); ink.setAttribute('class', 'tr-ink'); svg.append(ink); let dd = '', down = false;
    const toSvg = (e) => { const r = svg.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100]; };
    const dots = pts.map((p) => { const cc = document.createElementNS(NS, 'circle'); cc.setAttribute('cx', p.x); cc.setAttribute('cy', p.y); cc.setAttribute('r', 2.2); cc.setAttribute('class', 'tr-dot'); svg.append(cc); return cc; });
    const sh = document.createElementNS(NS, 'circle'); sh.setAttribute('r', 5); sh.setAttribute('class', 'tr-start'); sh.setAttribute('cx', pts[0].x); sh.setAttribute('cy', pts[0].y); svg.append(sh);
    const move = (e) => { if (!down) return; const [px, py] = toSvg(e); dd += ` L${px.toFixed(1)} ${py.toFixed(1)}`; ink.setAttribute('d', dd); pts.forEach((p, k) => { if (!hit[k] && Math.hypot(p.x - px, p.y - py) < 6) { hit[k] = true; dots[k].setAttribute('class', 'tr-dot on'); } }); if (hit.every(Boolean)) { /* the whole shape, as the words say: every dot */ down = false; x.praise(); K.confetti(60); svg.classList.add('ok'); finish(true); } };
    svg.addEventListener('pointerdown', (e) => { e.preventDefault(); down = true; const [px, py] = toSvg(e); dd += ` M${px.toFixed(1)} ${py.toFixed(1)}`; svg.setPointerCapture(e.pointerId); move(e); });
    svg.addEventListener('pointermove', move); svg.addEventListener('pointerup', () => { down = false; }); svg.addEventListener('pointercancel', () => { down = false; });
    const nm = kd === 'shapes' ? K.nm(K.P().shapeNames[key] || { en: key, ta: key }) : key;
    x.area.append(K.h('p', { class: 'a-inst' }, K.ui() === 'ta' ? `விரலால் ${nm} வரை. புள்ளிகளைத் தொடு!` : `Trace the ${kd === 'shapes' ? nm : kd === 'numbers' ? 'number ' + key : 'letter ' + key} with your finger. Touch every dot!`), x.msg, K.h('div', { class: 'tr-wrap' }, svg));
    x.foot.append(K.h('button', { class: 'a-btn', onclick: () => { K.sfx.pop(); dd = ''; ink.setAttribute('d', ''); hit.fill(false); dots.forEach((q) => q.setAttribute('class', 'tr-dot')); } }, K.h('span', {}, K.L({ en: 'Clear', ta: 'அழி' }))));
    return done;
  });
}

/* ===== GAMES: Colour Echo — watch the lights, then repeat them ===== */
async function simon(K, c, a) {
  const ci = K.clsIdx(), pads = [['#ef4444', 262], ['#3b82f6', 330], ['#22c55e', 392], ['#facc15', 523]], steps = [2, 3, 4, 5, 6, 7].map((n) => n + (ci > 1 ? 1 : 0));
  let ac = null; const tone = (f) => { if (!K.settings.sound) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), gn = ac.createGain(); o.frequency.value = f; o.type = 'triangle'; gn.gain.value = 0.08; o.connect(gn); gn.connect(ac.destination); o.start(); gn.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.35); o.stop(ac.currentTime + 0.4); } catch { /* no audio */ } };
  await rounds(K, c, a, 4, async (i, x) => {
    const n = steps[i + (ci > 0 ? 1 : 0)] || steps[steps.length - 1], seq = []; for (let k = 0; k < n; k++) { let r; do { r = K.ri(0, 3); } while (k && r === seq[k - 1]); seq.push(r); }
    let pos = 0, wrong = 0, accept = false; const [done, finish] = waitFor();
    const els = pads.map((p, k) => { const b = K.h('button', { class: 'si-pad', style: `--c:${p[0]}` }); b.onclick = () => { if (!accept) return; light(k); if (k === seq[pos]) { pos++; if (pos === n) { accept = false; x.praise(); K.confetti(40); finish(wrong === 0); } } else { wrong++; x.mistake(); accept = false; pos = 0; setTimeout(play, 900); } }; return b; });
    const light = async (k) => { els[k].classList.add('lit'); tone(pads[k][1]); await K.sleep(380); els[k].classList.remove('lit'); };
    const play = async () => { accept = false; x.msg.textContent = K.L({ en: 'Watch…', ta: 'பார்…' }); await K.sleep(700); for (const k of seq) { if (a.__sess !== K.sess()) return; await light(k); await K.sleep(220); } x.msg.className = 'a-msg hint'; x.msg.textContent = K.L({ en: 'Your turn!', ta: 'உன் முறை!' }); accept = true; };
    x.area.append(K.h('p', { class: 'a-inst' }, K.L({ en: `Watch the lights. Then tap them in the same order (${n}).`, ta: `விளக்குகளைப் பார். அதே வரிசையில் தொடு (${n}).` })), x.msg, K.h('div', { class: 'si-board' }, ...els));
    x.foot.append(K.h('button', { class: 'a-btn', onclick: () => { K.sfx.pop(); pos = 0; play(); } }, K.h('span', {}, K.L({ en: 'Show again', ta: 'மீண்டும் காட்டு' }))));
    play(); return done;
  });
}

/* ===== STORIES: Story Order — put the pictures of the story in order ===== */
async function storyOrder(K, c, a) {
  const all = (await K.stories()).filter((s) => s.lang === K.ui() || (K.ui() === 'en' && s.lang === 'en')), pool = all.length ? all : await K.stories();
  const ids = rot('sord', pool.map((s) => s.id), Math.min(3, pool.length)), n = [3, 4, 4, 5][K.clsIdx()];
  await rounds(K, c, a, ids.length, async (i, x) => {
    const story = pool.find((s) => s.id === ids[i]), len = story.pages.length, idx = Array.from({ length: n }, (_, k) => Math.round((k * (len - 1)) / (n - 1))).filter((v, k, ar) => ar.indexOf(v) === k);
    let next = 0, wrong = 0; const [done, finish] = waitFor(); const showText = K.clsIdx() >= 2;
    const cards = K.shuffle(idx).map((pi) => { const pg = story.pages[pi], b = K.h('button', { class: 'so-card' }, K.storyScene(pg.scene), showText ? K.h('small', {}, pg.text.split(/(?<=[.!?।])\s/)[0].slice(0, 70)) : ''); b.onclick = () => { if (b.classList.contains('on')) return; if (pi === idx[next]) { next++; b.classList.add('on'); b.dataset.pos = next; K.sfx.pop(); if (next === idx.length) { x.praise(); K.confetti(60); finish(wrong === 0); } } else { wrong++; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); x.mistake(); } }; return b; });
    x.area.append(K.h('p', { class: 'a-inst' }, K.ui() === 'ta' ? `“${story.title}” — எது முதலில்? வரிசையாகத் தொடு.` : `“${story.title}” — what happens first? Tap the pictures in story order.`), x.msg, K.h('div', { class: 'so-cards' }, ...cards));
    return done;
  });
}

export const ENGINES = { popLetter, buildWord, numTrain, giveN, sorter, shapeHunt, mixColours, sketch, traceIt, simon, storyOrder };
