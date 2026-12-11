// Build step (run once, needs internet):  node tools/gen-voice.cjs
// Pre-records every fixed phrase / vocabulary word / letter as an mp3 in web/voice (works offline afterwards).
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
const out = path.join(__dirname, '../../web/voice'); fs.mkdirSync(out, { recursive: true });
const manifestFile = path.join(out, 'manifest.json');
const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};
const list = [...jobs.values()].filter((j) => !manifest[j.lang + '|' + j.text]);
console.log('clips to make:', list.length, 'of', jobs.size);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function one(j) {
  const id = crypto.createHash('sha1').update(j.lang + '|' + j.text).digest('hex').slice(0, 12) + '.mp3';
  for (let a = 0; a < 4; a++) {
    try {
      const r = await fetch(`https://translate.google.com/translate_tts?ie=UTF-8&tl=${j.lang}&client=tw-ob&q=${encodeURIComponent(j.text)}`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); if (b.length > 500) { fs.writeFileSync(path.join(out, id), b); manifest[j.lang + '|' + j.text] = id; return; } }
    } catch {}
    await sleep(800 * (a + 1));
  }
  console.log('FAILED', j.lang, j.text);
}
(async () => {
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (i < list.length) { const j = list[i++]; await one(j); if (++done % 100 === 0) { console.log(done); fs.writeFileSync(manifestFile, JSON.stringify(manifest)); } await sleep(120); } }));
  fs.writeFileSync(manifestFile, JSON.stringify(manifest));
  console.log('manifest entries', Object.keys(manifest).length);
})();
