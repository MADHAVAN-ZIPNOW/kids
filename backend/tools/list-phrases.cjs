// Lists every phrase to record -> tools/phrases.json (then run: python tools/gen_voice.py)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const words = require('./vocab.cjs');
const ph = new Function(fs.readFileSync(path.join(__dirname, '../../web/js/phrases.js'), 'utf8').replace(/export const/g, 'var') + ';return {PRAISE,SMALLPRAISE,OOPS,PROMPTS,QUEST}')();
const jobs = new Map(); // key "lang|text"
const add = (lang, text) => text && jobs.set(lang + '|' + text, { lang, text });
for (const g of [ph.PRAISE, ph.SMALLPRAISE, ph.OOPS]) for (const l of ['en', 'ta']) g[l].forEach((t) => add(l, t));
for (const k of Object.values(ph.PROMPTS)) { add('en', k.en); add('ta', k.ta); }
for (const k of Object.values(ph.QUEST)) { add('en', k.en); add('ta', k.ta); }
const seg = new Intl.Segmenter('ta', { granularity: 'grapheme' });
for (const w of words) {
  add('en', w.en); add('ta', w.ta);
  for (const g of seg.segment(w.ta)) add('ta', g.segment);
  for (const ch of w.en) if (/[a-z]/i.test(ch)) add('en', ch.toUpperCase());
}
for (let c = 65; c < 91; c++) add('en', String.fromCharCode(c));
// Tamil vowels (uyir) too
'அ ஆ இ ஈ உ ஊ எ ஏ ஐ ஒ ஓ ஔ ஃ'.split(' ').forEach((c) => add('ta', c));
fs.writeFileSync(path.join(__dirname, 'phrases.json'), JSON.stringify([...jobs.values()]));
console.log('phrases:', jobs.size);
