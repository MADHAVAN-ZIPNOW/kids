// Tiny static server for the web app:  node server.js  ->  http://localhost:5190
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'web'), port = process.env.PORT || 5190;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.gz': 'application/gzip', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webm': 'video/webm', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp3': 'audio/mpeg' };
const { spawn } = require('child_process'), crypto = require('crypto'), os = require('os');
const pool = require('./claudePool');  // borrows the Claude account Team Pulse rotates, and reports usage to its Claude Monitor
const claudeEnv = (token) => ({ ...process.env, ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: '', ...(token ? { CLAUDE_CODE_OAUTH_TOKEN: token } : {}) });
const tok = (chars) => Math.ceil(chars / 4);  // rough token count (the CLI text output has none); an image page adds about 1500 on the input side
// Nobody types a code. Instead each device has a daily allowance and the whole app has one, so a stranger cannot empty the shared Claude accounts.
// HP_SECRET / HP_DEVICES (owner phones) stay unlimited. Counters live in memory and reset daily and on restart.
const CAPS = { react: +process.env.HP_CAP_REACT || 400, page: +process.env.HP_CAP_PAGE || 200, book: +process.env.HP_CAP_BOOK || 15 }, ALL_CAP = +process.env.HP_CAP_DAY || 4000;
const quota = { day: '', dev: new Map(), all: 0 };
function allowed(req, kind) {
  const today = new Date().toISOString().slice(0, 10); if (quota.day !== today) { quota.day = today; quota.dev.clear(); quota.all = 0; }
  const dev = String(req.headers['x-hp-device'] || '').slice(0, 40) || String(req.socket.remoteAddress || '?');
  const owner = (process.env.HP_SECRET && req.headers['x-hp-key'] === process.env.HP_SECRET) || (process.env.HP_DEVICES || '').split(',').map((x) => x.trim()).includes(dev);
  if (owner) return true;
  const k = kind === 'react' ? 'react' : kind === 'book' ? 'book' : 'page', u = quota.dev.get(dev) || {};
  if (quota.all >= ALL_CAP || (u[k] || 0) >= CAPS[k]) return false;
  u[k] = (u[k] || 0) + 1; quota.dev.set(dev, u); quota.all++; return true;
}
process.on('uncaughtException', (e) => { console.error('[monitor] uncaughtException', e && e.stack || e); try { pushEv({ t: new Date().toISOString(), kind: 'crash', msg: String(e && e.message || e).slice(0, 300), src: 'server', stack: String(e && e.stack || '').slice(0, 700), page: '', ver: '', ua: '' }); } catch {} });   // log and keep serving: one bad request must not take the app down
process.on('unhandledRejection', (e) => console.error('[monitor] unhandledRejection', e && e.stack || e));
const logHits = new Map();
const LOG = []; let logId = 1;   // the live log: every request and every server message, newest last
const pushLog = (e) => { e.id = logId++; e.t = new Date().toISOString(); LOG.push(e); if (LOG.length > 1500) LOG.splice(0, LOG.length - 1000); };
for (const lvl of ['log', 'warn', 'error']) { const orig = console[lvl].bind(console); console[lvl] = (...a) => { orig(...a); try { const m = a.map((x) => (typeof x === 'string' ? x : x && x.stack ? x.stack : JSON.stringify(x))).join(' ').slice(0, 400); if (!/^\[client-error\]/.test(m)) pushLog({ kind: lvl === 'log' ? 'log' : lvl === 'warn' ? 'warn' : 'error', msg: m }); } catch {} }; }   // what the server prints also shows in the live log
const maskIp = (ip) => String(ip || '').split(',')[0].trim().replace(/^::ffff:/, '').replace(/(\d+\.\d+\.\d+)\.\d+$/, '$1.x').replace(/([0-9a-f]*:[0-9a-f]*:[0-9a-f]*):.*$/i, '$1:…');   // never the full address
const shortUa = (u) => /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? (/Android/.test(u) ? 'Chrome Android' : 'Chrome') : /Safari\//.test(u) ? (/iPhone|iPad/.test(u) ? 'Safari iOS' : 'Safari') : /node|curl|python|bot|render/i.test(u) ? 'bot/tool' : String(u).slice(0, 14);
const EV = [], SUP = [], T0 = Date.now(), ST = { req: 0, c2: 0, c3: 0, c4: 0, c5: 0, api: {}, ms: {} };   // monitor: recent events, support messages, request counters
let supId = 1;
const evFile = () => path.join(cacheDir, 'monitor-events.jsonl');
const pushEv = (e) => { EV.push(e); if (EV.length > 600) EV.shift(); try { fs.appendFileSync(evFile(), JSON.stringify(e) + '\n'); } catch {} };
const pushSup = (m) => { m.id = supId++; SUP.push(m); if (SUP.length > 300) SUP.shift(); try { fs.appendFileSync(evFile(), JSON.stringify({ support: m }) + '\n'); } catch {} return m; };
const monitorAuth = (req) => { const tok = process.env.HP_MONITOR_TOKEN || '', given = String(req.headers['x-monitor-token'] || ''); if (tok) return given.length === tok.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(tok)); return process.env.NODE_ENV !== 'production' && /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || ''); };   // no token set: only this computer, and never in production
const badTries = new Map();   // per-address counter: a client cannot flood the log
const cacheDir = process.env.CACHE_DIR || path.join(__dirname, '.claude-cache'); fs.mkdirSync(cacheDir, { recursive: true });
try { for (const l of fs.readFileSync(path.join(cacheDir, 'monitor-events.jsonl'), 'utf8').split('\n').slice(-900)) { if (!l) continue; const j = JSON.parse(l); if (j.support) { SUP.push(j.support); supId = Math.max(supId, j.support.id + 1); } else if (j.t) EV.push(j); } } catch {}
const SHELF = {
  alphabet: 'ALPHABET shelf. Teach letters and words like a phonics teacher: say the letter and its sound, ask which picture starts with it (tap), ask "which letter does apple start with?" (choose, 3 letters), then have the child say the word and spell it (speak/spell). For Tamil pages teach the Tamil letter and the example word the same way. If the page has dotted letters, add a trace step ("do") with a gentle tip about where to start. Vary the order every page.',
  numbers: 'NUMBERS shelf. Teach like a maths teacher for toddlers: count the objects together (choose the right count among 3 numbers), tap the group that has more/less, find the number named, trace the number (do), say the number word. Use the real objects on the page ("How many ducks?").',
  colors: 'COLORS shelf. Teach colour names: ask the child to tap the thing that is a named colour, choose the colour of a picture, then colour a specific thing with a specific colour (do) and say the colour word (speak). Mention colours that are really on the page.',
  shapes: 'SHAPES shelf. Teach shape names and properties: tap the circle/triangle/square, count the sides or corners (choose), find the shape hidden inside a picture (e.g. wheel = circle), trace or colour a shape (do), say the shape name (speak).',
  stories: 'STORIES shelf. Be a storyteller. Keep the page text read aloud (mode "read"), then ask 2-3 comprehension steps: who is in the story (tap the character), what happened or where (choose), what would you do (tell + choose), the lesson/moral in simple words. For picture-only pages, describe what is happening and ask the child to predict what comes next.',
  rhymes: 'RHYMES shelf. You are a singing teacher who decides PAGE BY PAGE. If the page holds a rhyme or song (its words may be printed text OR only inside the picture: read them from the image), use mode "read" and return "sing": the exact lines of that rhyme in order, one string per line, in the language the page is written in, corrected for typing mistakes, in reading order, top to bottom; if the page holds TWO OR MORE rhymes, return the lines of all of them one after the other; WITHOUT the titles, headings such as "I TERM ENGLISH", rhyme numbers, page number, QR codes, author, "kindly note" text, name/class boxes or instructions. If the page is NOT a rhyme (cover, "this book belongs to", name/class/section boxes, contents, notes for parents, copyright, blank, section divider) use mode "read", "sing": [] and ONE or TWO very short creative "tell" steps (for example "Look, a rhyme book! Let us sing together!" or "This page is for grown-ups. Come, next rhyme!"), and set "autoNext": true so the app moves on by itself. Never ask the child to tap or colour on a rhymes page.',
  games: 'GAMES shelf. Be a friendly game host. First explain the game in one or two simple sentences, then guide play: for matching/pairs use mode "pair", shadows "shadow", odd-one-out "odd", spot the missing/find items "missing" or "hunt", mazes/puzzles "free" with "do" steps and hints. Add encouragement ("Look carefully at the rows!") and a clue step if it is tricky. Pick the exact rule printed on the page.',
  drawing: 'DRAWING shelf. Be an art teacher: say exactly what to draw, trace or colour and with which colour ("colour the fly yellow, then give it blue wings"), give a creative challenge ("draw a smile on it", "add a sun"), use "do" steps with a short tip for pencil grip or where to start, then a "tell" praise. For tracing/pre-writing lines, guide the direction (top to bottom, left to right).',
};
const PROMPT = (m, file) => `You are the teaching brain of "Happy Pages", a kids' learning app (ages 2-6, English + Tamil). A parent uploaded a book page; the app turns it into an interactive activity.
Use the Read tool to look at the page image: ${file}
Book title: "${m.title || ''}". Shelf the parent put it in: "${m.cat || ''}". Text found on the page: ${JSON.stringify((m.text || '').slice(0, 1500))}

${SHELF[m.cat] ? 'SHELF TEACHING STYLE (follow it; make this page feel clearly different from other shelves): ' + SHELF[m.cat] + ' ' : ''}Decide what this page is FOR and what a small child should do with it. Choose ONE mode:
- "read": a rhyme/story/poem/text page - the app reads it aloud line by line and the child taps lines.
- "quest": a page of pictures to learn (fruits, vegetables, animals, vehicles, objects, letter-with-picture such as "A is for apple") - the child finds each picture by name, says it, then spells it.
- "trace": dotted letters/numbers/lines to trace with a finger.
- "color": line-art to colour in.
- "pair": find two identical pictures.  "shadow": match pictures to shadows.  "odd": odd-one-out rows.  "missing": spot what is missing.  "hunt": circle/find pictures.
- "free": nothing fits; free drawing.
Respect the parent's intention for this book; do not invent a different activity. Language: "ta" if the page is mainly Tamil, else "en".

You are also the TEACHER. Imagine you are a kind nursery teacher sitting next to the child with THIS exact page. Plan what you would really do with it, in 2 to 5 short steps, different for every page (never a generic script). Think: counting the objects, "which letter does this start with?", naming and spelling a picture, colouring a specific thing a specific colour, tracing a letter then saying a word that starts with it, asking a question about the rhyme/story after reading it, finding a particular picture, a fun fact. Use the page's own content (its words, pictures, numbers, letters).
Many pages are NOT exercises: cover, title, contents, preface, "about this book", copyright/credits, certificates, section dividers, blank/ad pages. Never just skip them and never use a boring script: make them a small creative moment for the child. Examples: cover -> "Look at the cover! What do you see?" then tap the main picture / choose its name / count something on it / say the book's title; contents -> read a few titles then "which one do you want to learn first?" as a choose step; section divider -> a short cheerful welcome ("Now we learn about fruits!"); copyright/credits/preface for grown-ups -> ONE friendly "tell" step saying this page is for grown-ups, and a fun tap or choose step on any picture/logo that is there, so the child can move on happily. Keep every such page to 1-3 steps.
Each step is one of:
 {"type":"tell","say":{"en":"..","ta":".."}}  - teacher says something, child taps Next
 {"type":"tap","say":{..},"target":{"x":0.1,"y":0.2,"w":0.3,"h":0.25}} - child taps that picture/letter on the page (fractions of image width/height)
 {"type":"choose","say":{..},"options":[{"en":"3","ta":"3","correct":true},{"en":"4","ta":"4"}]} - 2-4 big answer buttons, exactly one correct
 {"type":"do","say":{..}} - child colours/traces/draws on the page as you asked, then taps the tick
 {"type":"speak","say":{..},"word":{"en":"apple","ta":"ஆப்பிள்"}} - child says the word aloud, then taps "I said it"
 {"type":"spell","say":{..},"word":{"en":"apple","ta":"ஆப்பிள்"}} - child taps the letters of the word in order
"say" is what you speak aloud: warm, very short sentences a 3-year-old understands, in BOTH "en" and "ta" (Tamil script). Do not mention "tap the button"; speak like a teacher.
For "read" pages the child first hears the page read aloud, then you ask 1-3 "choose"/"tap"/"tell" questions about it.
Also list the pictures (for tap targets) so the app can place them: english name (lowercase simple noun), tamil name, bounding box x,y,w,h as fractions (x,y top-left).
Set "activity": false when the page has NOTHING for the child to colour, trace, write or draw on: cover, title page, contents, preface, "about this book", "this book belongs to", copyright/credits, certificate, section divider, blank or advert page. On such a page the app shows no drawing tools at all (the child only listens and taps), so use only "tell", "tap" and "choose" steps (never "do"), and leave "writeBoxes" out. Set "activity": true on every colouring, tracing, writing, drawing, counting or game page.
ODD-ONE-OUT pages (rows of pictures where the child picks the one that does not belong): also return "oddAnswers", one {x,y,w,h} bounding box (fractions) per row around the picture that does NOT belong, in row order top to bottom, for EVERY row including ones already circled. Decide it yourself by looking at the pictures; if the page prints an answer key use it.
Set "ignoreInside": true when the page is a big outlined letter/number/shape whose inner empty holes (inside of D, A, O, 8...) should NOT be coloured.
WRITING-PRACTICE pages (a big letter/number to trace, then boxes or lines where the child writes it again): also return "writeBoxes", an array of {x,y,w,h} bounding boxes (fractions of the image, x,y = top-left) IN THE ORDER THE CHILD SHOULD DO THEM: (1) FIRST the big letter/number to trace: ONE box drawn tightly around that whole big letter (the "trace the letter" area, never the picture, never the small header letter); (2) then EVERY practice box/cell, INCLUDING cells that hold a faint, grey or dotted letter to trace over; each box must be tall enough to contain the whole letter inside it, from the top of the letter to its bottom; (3) then every "write on your own" line or row: one box per row covering the empty writing area where the child writes. NOT the Name/Date lines, not pictures, not headings or captions. Within one row go left to right, rows top to bottom, so the app can number them 1, 2, 3... and tell the child exactly how many boxes to fill. Leave "writeBoxes" out (or empty) on pages without anything to write or trace.
Rhymes shelf only: also return "sing" (array of the lines of the rhyme) and "autoNext" (true or false) exactly as the shelf style says; leave them out on other shelves.
Reply with ONLY compact JSON, no markdown:
{"mode":"...","lang":"en|ta","activity":true,"ignoreInside":false,"summary":"one short sentence","pictures":[{"en":"apple","ta":"ஆப்பிள்","x":0.1,"y":0.2,"w":0.3,"h":0.25}],"writeBoxes":[{"x":0.1,"y":0.6,"w":0.14,"h":0.07}],"oddAnswers":[{"x":0.1,"y":0.2,"w":0.1,"h":0.08}],"lesson":{"steps":[ ... ]}}`;
const CHECKPROMPT = (m, file) => `You are the LIVE teacher in "Happy Pages", a kids' app (ages 2-6, English + Tamil), sitting beside the child. Use the Read tool to look at the page the child is working on right now: ${file}
The child's own strokes are drawn on top of the printed page (usually in red or another bright colour). Book: "${m.title || ''}". Shelf: "${m.cat || ''}". The child was asked to: ${JSON.stringify(m.task || 'colour or trace the page')}. Page text: ${JSON.stringify((m.text || '').slice(0, 400))}.${m.boxes ? ' The page has ' + m.boxes.total + ' writing boxes; the app counts ' + m.boxes.done + ' of them as already filled.' : ''}${m.problem ? ' The app just noticed: ' + JSON.stringify(m.problem) + '.' : ''}
WATCH THE REAL STROKES like a teacher and find the real mistakes: lines that leave the box or leave the dotted letter, scribbles across several boxes, writing too big or too small, wrong shape or direction, boxes skipped, going over the printed lines. If there is a mistake, say exactly what to fix in ONE short spoken sentence, naming the mistake ("You went outside the box - write inside the box", "You left the dotted line - follow the dots slowly", "That was too fast - write slowly"). If the work is good, say what to do next (the next box, the next part of the letter). Never give empty praise.
"progress": your honest estimate (0-100) of how much of the TASK is truly finished - not how much ink there is. Scribbles over the letter or over the boxes do NOT count as finished work.
"done": true ONLY if the task is genuinely complete (about 85% or more is really done: the big letter is traced all around, every box has a letter written inside it).
"say.ta" must be natural spoken Tamil a teacher would say to a small child (like "வெளியே போகாதே, பெட்டிக்கு உள்ளே எழுது", "மெதுவா, பொறுமையா எழுது"), never a word-for-word translation.
Reply with ONLY compact JSON, no markdown: {"done":true|false,"progress":0-100,"say":{"en":"one short sentence","ta":"the same in Tamil"}}`;
const BOOKPROMPT = (m, file) => `You are the librarian of "Happy Pages", a kids' learning app (ages 2-6, English + Tamil). A parent just uploaded a book. Use the Read tool to look at this contact sheet of its pages (cover and sample pages): ${file}
File name / title: "${m.title || ''}".
Decide which shelf (category) the book belongs on, by what the book is really FOR:
- "alphabet": letters, phonics, "A is for apple", Tamil uyir/mei/aa-eh letters, letter tracing or writing practice, vocabulary words with pictures (fruits, vegetables, animals, vehicles, body parts...)
- "numbers": counting, number tracing, maths, number words
- "colors": learning or colouring-by-colour names
- "shapes": shapes and patterns
- "stories": story books, moral tales, picture stories
- "rhymes": nursery rhymes, songs, poems
- "games": puzzles, brain games, matching, mazes, odd-one-out, activity packs
- "drawing": drawing, colouring pictures, line art or outline drawings meant to be coloured, hand drawings, sketches, pencil-control/pre-writing lines, art. A picture or photo of a drawing or a colouring page with little or no teaching text ALWAYS goes here (or "colors" only if it is clearly about learning colour names). Never put a drawing on "stories" just because it shows a character
Reply with ONLY compact JSON, no markdown: {"category":"alphabet|numbers|colors|shapes|stories|rhymes|games|drawing","title":"a short nice title for the book, in the book's own language","language":"en|ta|mixed","summary":"one short sentence on what the book teaches"}`;
const SCANPROMPT = (m, file) => `You are the librarian of "Happy Pages", a kids' app (ages 2-6, English + Tamil). Use the Read tool to look at this contact sheet: ${file}
It shows pages ${m.from}-${m.to} of the rhyme book "${m.title || ''}", each with its page number printed in a red box in the corner.
List the numbers of the pages that contain a RHYME, SONG or POEM for the child to sing (a page with two rhymes counts, and so does a page whose rhyme words are only inside the picture).
Do NOT list: the cover, title pages, "this book belongs to" / name / class pages, contents, preface, notes for parents or teachers, copyright, credits, QR-code-only pages, advertisements, blank pages, exercise / activity / colouring / writing pages, answer pages.
Reply with ONLY compact JSON, no markdown: {"rhymePages":[3,4,5]}`;
let voiceJobs = 0;
const voiceSlot = () => (voiceJobs < 8 ? (voiceJobs++, true) : false);
const voiceDone = () => { voiceJobs = Math.max(0, voiceJobs - 1); };
function pruneCache() { // audio older than 3 days, and any lesson cache older than 30 days, is removed so the disk never fills
  try { const now = Date.now(); for (const n of fs.readdirSync(cacheDir)) { const f = path.join(cacheDir, n), age = now - fs.statSync(f).mtimeMs; if ((/^(tts|sing)-/.test(n) && age > 3 * 864e5) || (age > 30 * 864e5)) fs.unlinkSync(f); } } catch {}
}
pruneCache(); setInterval(pruneCache, 6 * 3600e3).unref();
let reactJobs = 0;
const REACTPROMPT = (e) => `You are the live voice-over teacher of "Happy Pages", a kids' app (ages 2-6, English + Tamil). Speak to the child like a warm nursery teacher sitting beside them.
The child "${String(e.name || 'friend').slice(0, 20)}" is on page ${Number(e.page) || 1} of the book "${String(e.book || '').slice(0, 60)}" (shelf: ${String(e.shelf || '')}, activity: ${String(e.mode || '')}).
The child JUST did this: ${JSON.stringify(e.did || {})}.
Page text, if any: ${JSON.stringify(String(e.text || '').slice(0, 200))}. What was asked of the child: ${JSON.stringify(String(e.task || '').slice(0, 160))}.
React to EXACTLY what they did, in one short sentence (at most 12 words) a 3-year-old understands: name the colour or the thing, celebrate it, or gently guide the next small step. Never repeat generic praise; mention the real detail. Do not use emojis.
Reply with ONLY compact JSON: {"say":{"en":"...","ta":"... (the same in Tamil script)"}}`;
let busy = Promise.resolve();
function askClaude(m, kind) {
  const key = crypto.createHash('sha1').update((kind || 'page') + 'v8' + m.image.slice(0, 20000) + (m.title || '') + (m.cat || '') + (m.from || '')).digest('hex'), cf = path.join(cacheDir, key + '.json');
  if (fs.existsSync(cf)) return Promise.resolve(fs.readFileSync(cf, 'utf8'));
  const runOnce = (token, meter) => new Promise((resolve, reject) => {
    const img = path.join(cacheDir, key + '.jpg'); fs.writeFileSync(img, Buffer.from(m.image, 'base64'));
    const cp = spawn('claude', ['-p', '--allowedTools', 'Read', '--output-format', 'text', ...(process.env.HP_MODEL ? ['--model', process.env.HP_MODEL] : [])], { cwd: cacheDir, shell: true, env: claudeEnv(token) });
    let out = '', err = ''; const to = setTimeout(() => { cp.kill(); reject(new Error('timeout')); }, 120000);
    cp.stdout.on('data', (d) => (out += d)); cp.stderr.on('data', (d) => (err += d));
    cp.on('close', () => { clearTimeout(to); try { fs.unlinkSync(img); } catch {} const j = out.match(/\{[\s\S]*\}/); meter.out = out; if (!j) return reject(new Error(err || out.slice(0, 200) || 'no json')); try { JSON.parse(j[0]); } catch (e) { return reject(e); } fs.writeFileSync(cf, j[0]); resolve(j[0]); });
    const prompt = (kind === 'book' ? BOOKPROMPT : kind === 'check' ? CHECKPROMPT : kind === 'scan' ? SCANPROMPT : PROMPT)(m, path.join(cacheDir, key + '.jpg')); meter.in = tok(prompt.length) + 1500;
    cp.stdin.end(prompt);
  });
  const run = async () => {
    for (let a = 0; ; a++) {
      const { label, token } = await pool.getToken(a > 0), t0 = Date.now(), meter = { in: 0, out: '' };
      try { const j = await runOnce(token, meter); pool.report({ ok: true, label, input: meter.in, output: tok(j.length), latency: (Date.now() - t0) / 1000, model: process.env.HP_MODEL || '' }); return j; }
      catch (e) { const msg = String(e.message || e); pool.report({ ok: false, label, input: meter.in, output: tok(String(meter.out || '').length), latency: (Date.now() - t0) / 1000, error: msg, model: process.env.HP_MODEL || '' }); if (a === 0 && pool.isLimit(msg + ' ' + meter.out)) { await pool.limitHit(label); continue; } throw e; }
    }
  };
  const r = busy.then(run, run); busy = r.catch(() => {}); return r;
}
http.createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'SAMEORIGIN'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin'); res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(), microphone=(self)');
  if (req.headers['x-forwarded-proto'] === 'https') res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  const t0 = Date.now(); res.on('finish', () => { pushLog({ kind: 'req', method: req.method, path: String(req.url.split('?')[0]).slice(0, 90), status: res.statusCode, ms: Date.now() - t0, bytes: +res.getHeader('content-length') || 0, ip: maskIp(req.headers['x-forwarded-for'] || req.socket.remoteAddress), ua: shortUa(req.headers['user-agent'] || '') }); ST.req++; ST['c' + Math.floor(res.statusCode / 100)] = (ST['c' + Math.floor(res.statusCode / 100)] || 0) + 1; const m = /^\/api\/([a-z-]+)/.exec(req.url); if (m) { ST.api[m[1]] = (ST.api[m[1]] || 0) + 1; ST.ms[m[1]] = Math.round(((ST.ms[m[1]] || 0) * (ST.api[m[1]] - 1) + (Date.now() - t0)) / ST.api[m[1]]); } if (res.statusCode >= 500) pushEv({ t: new Date().toISOString(), kind: 'server', msg: `HTTP ${res.statusCode} ${req.method} ${req.url.split('?')[0].slice(0, 80)}`, src: 'server', page: '', ver: '', ua: '' }); });
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,x-hp-key,x-hp-device', 'Access-Control-Allow-Methods': 'POST,GET' }); return res.end(); }
  if (req.method === 'GET' && req.url.startsWith('/api/tts')) { // any new sentence, spoken in the same child voices as the recorded clips
    const q = new URL(req.url, 'http://x').searchParams, text = (q.get('q') || '').slice(0, 400), lang = q.get('l') === 'ta' ? 'ta' : 'en', who = ['boy', 'granny'].includes(q.get('v')) ? q.get('v') : 'girl';
    const H = { 'Access-Control-Allow-Origin': '*' };
    if (!text.trim()) { res.writeHead(400, H); return res.end(); }
    const f = path.join(cacheDir, 'tts-' + crypto.createHash('sha1').update(who + lang + text).digest('hex') + '.mp3');
    const send = () => { res.writeHead(200, { ...H, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=31536000' }); fs.createReadStream(f).pipe(res); };
    if (fs.existsSync(f)) return send();
    if (!voiceSlot()) { res.writeHead(503, { ...H, 'Retry-After': '3' }); return res.end(); }
    const cp = spawn(process.platform === 'win32' ? 'python' : 'python3', [path.join(__dirname, 'tools', 'tts.py'), who, lang, text, f]);
    cp.on('error', () => { voiceDone(); res.writeHead(500, H); res.end(); });
    cp.on('close', (c) => { voiceDone(); if (c === 0 && fs.existsSync(f) && fs.statSync(f).size > 600) send(); else { res.writeHead(500, H); res.end(); } });
    return;
  }
  if (req.method === 'GET' && req.url.startsWith('/api/sing')) { // one rhyme line sung (each word on a note of a tune) in the same child voice
    const q = new URL(req.url, 'http://x').searchParams, text = (q.get('q') || '').slice(0, 300), lang = q.get('l') === 'ta' ? 'ta' : 'en', who = q.get('v') === 'boy' ? 'boy' : 'girl', tune = Math.abs(parseInt(q.get('t') || '0', 10) || 0) % 4;
    const H = { 'Access-Control-Allow-Origin': '*' };
    if (!text.trim()) { res.writeHead(400, H); return res.end(); }
    const f = path.join(cacheDir, 'sing-' + crypto.createHash('sha1').update('s6' + who + lang + tune + text).digest('hex') + '.mp3');
    const send = () => { res.writeHead(200, { ...H, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=3600' }); fs.createReadStream(f).pipe(res); };
    if (fs.existsSync(f)) return send();
    if (!voiceSlot()) { res.writeHead(503, { ...H, 'Retry-After': '3' }); return res.end(); }
    const cp = spawn(process.platform === 'win32' ? 'python' : 'python3', [path.join(__dirname, 'tools', 'sing.py'), who, lang, String(tune), text, f]);
    cp.on('error', () => { voiceDone(); res.writeHead(500, H); res.end(); });
    cp.on('close', (c) => { voiceDone(); if (c === 0 && fs.existsSync(f) && fs.statSync(f).size > 600) send(); else { res.writeHead(500, H); res.end(); } });
    return;
  }
  if (req.method === 'POST' && req.url === '/api/react') { // LIVE voice-over: Claude reacts, in words, to what the child has JUST done (nothing is stored or pre-written)
    const H = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' };
    if (!allowed(req, 'react')) { res.writeHead(429, H); return res.end('{"error":"limit"}'); }
    if (reactJobs >= 3) { res.writeHead(503, H); return res.end('{"error":"busy"}'); }
    let body = ''; req.on('data', (d) => { body += d; if (body.length > 20000) req.destroy(); });
    req.on('end', async () => {
      let ev; try { ev = JSON.parse(body); } catch { res.writeHead(400, H); return res.end('{}'); }
      reactJobs++; let out = '', done = false;
      const fin = (code, txt) => { if (done) return; done = true; reactJobs = Math.max(0, reactJobs - 1); res.writeHead(code, H); res.end(txt); };
      const { label, token } = await pool.getToken(), t0 = Date.now(), reactPrompt = REACTPROMPT(ev);
      const cp = spawn('claude', ['-p', '--output-format', 'text', ...((process.env.HP_REACT_MODEL || process.env.HP_MODEL) ? ['--model', process.env.HP_REACT_MODEL || process.env.HP_MODEL] : [])], { cwd: cacheDir, shell: true, env: claudeEnv(token) });
      const to = setTimeout(() => { cp.kill(); fin(504, '{"error":"timeout"}'); }, 25000);
      cp.stdout.on('data', (d) => (out += d)); cp.on('error', () => { clearTimeout(to); fin(500, '{"error":"claude"}'); });
      cp.on('close', () => { clearTimeout(to); const j = out.match(/\{[\s\S]*\}/); let good = false; try { good = !!j && !!JSON.parse(j[0]); } catch {}
        pool.report({ ok: good, label, input: tok(reactPrompt.length), output: tok(out.length), latency: (Date.now() - t0) / 1000, error: good ? '' : out.slice(0, 200), model: process.env.HP_REACT_MODEL || process.env.HP_MODEL || '' });
        if (!good) { const bad = () => fin(500, '{"error":"no json"}'); return pool.isLimit(out) ? pool.limitHit(label).then(bad, bad) : bad(); } fin(200, j[0]); });
      cp.stdin.end(reactPrompt);
    }); return;
  }
  if (req.method === 'POST' && (req.url === '/api/page' || req.url === '/api/book' || req.url === '/api/check' || req.url === '/api/scan')) {
    const kind = req.url === '/api/book' ? 'book' : req.url === '/api/check' ? 'check' : req.url === '/api/scan' ? 'scan' : 'page';
    if (!allowed(req, kind)) { res.writeHead(429, { 'Access-Control-Allow-Origin': '*' }); return res.end('limit'); }
    let body = ''; req.on('data', (d) => { body += d; if (body.length > 8e6) req.destroy(); });
    req.on('end', async () => {
      const H = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' };
      try { const m = JSON.parse(body); if (!m.image) throw new Error('no image'); const j = await askClaude(m, kind); res.writeHead(200, H); res.end(j); }
      catch (e) { res.writeHead(500, H); res.end(JSON.stringify({ error: String(e.message || e) })); }
    }); return;
  }
  let p; try { p = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end('Bad request'); }   // a broken % in the address used to crash the whole server
  if (p.includes('\0')) { res.writeHead(400); return res.end('Bad request'); }
  if (p === '/') p = '/index.html';
  if (p === '/get' || p === '/get/') p = '/get.html';   // the shareable download page for the Android app
  if (p === '/HappyPages.apk') {
    const dl = path.join(__dirname, 'downloads'), parts = fs.existsSync(dl) ? fs.readdirSync(dl).filter((n) => /^HappyPages\.apk\.part\d+$/.test(n)).sort((a, b) => +a.split('part')[1] - +b.split('part')[1]) : [];
    if (parts.length) {
      const total = parts.reduce((n, f) => n + fs.statSync(path.join(dl, f)).size, 0);
      res.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Length': total, 'Content-Disposition': 'attachment; filename=HappyPages.apk', 'Access-Control-Allow-Origin': '*' });
      if (req.method === 'HEAD') return res.end();   // the download page only asks for the size: do not read 130 MB for that
      (function next(i) { if (i >= parts.length) return res.end(); const st = fs.createReadStream(path.join(dl, parts[i])); st.on('end', () => next(i + 1)); st.on('error', () => res.end()); st.pipe(res, { end: false }); })(0); return;
    }
  }
  if (p === '/HappyPages.apk') { const a = path.join(__dirname, '..', 'HappyPages.apk'); if (fs.existsSync(a)) { res.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Disposition': 'attachment; filename=HappyPages.apk', 'Access-Control-Allow-Origin': '*' }); return fs.createReadStream(a).pipe(res); } }
  if (req.url === '/api/health') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); return res.end(JSON.stringify({ ok: true, uptime: Math.round(process.uptime()), version: (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version; } catch { return ''; } })() })); }
  if (req.method === 'POST' && req.url === '/api/log') {   // error monitoring: small anonymous error reports from the app (see web/js/monitor.js)
    const H = { 'Access-Control-Allow-Origin': '*' }, ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(), minute = Math.floor(Date.now() / 60000), k = ip + minute;
    logHits.set(k, (logHits.get(k) || 0) + 1); if (logHits.size > 5000) logHits.clear();
    if (logHits.get(k) > 30) { res.writeHead(429, H); return res.end(); }
    let body = ''; req.on('data', (d) => { body += d; if (body.length > 4000) req.destroy(); });
    req.on('end', () => { try { const j = JSON.parse(body), line = JSON.stringify({ t: new Date().toISOString(), kind: String(j.kind).slice(0, 12), msg: String(j.msg).slice(0, 300), src: String(j.src).slice(0, 120), stack: String(j.stack).slice(0, 700), page: String(j.page).slice(0, 60), ver: String(j.ver).slice(0, 12), ua: String(j.ua).slice(0, 160) }); console.error('[client-error] ' + line); pushEv(JSON.parse(line)); res.writeHead(204, H); res.end(); } catch { res.writeHead(400, H); res.end(); } });
    return;
  }
  if (req.method === 'POST' && req.url === '/api/support') {   // a grown-up writes to us from Settings -> Help; anonymous unless they leave a contact
    const H = { 'Access-Control-Allow-Origin': '*' }, ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(), hour = Math.floor(Date.now() / 3600000), k = 's' + ip + hour;
    logHits.set(k, (logHits.get(k) || 0) + 1); if (logHits.get(k) > 5) { res.writeHead(429, H); return res.end(); }
    let body = ''; req.on('data', (d) => { body += d; if (body.length > 6000) req.destroy(); });
    req.on('end', () => { try { const j = JSON.parse(body), msg = String(j.msg || '').trim().slice(0, 1500); if (msg.length < 3) { res.writeHead(400, H); return res.end(); } const m = pushSup({ t: new Date().toISOString(), msg, contact: String(j.contact || '').trim().slice(0, 120), ver: String(j.ver || '').slice(0, 12), ua: String(j.ua || '').slice(0, 160), status: 'open' }); console.error('[support] #' + m.id + ' ' + msg.slice(0, 80)); res.writeHead(200, { ...H, 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, id: m.id })); } catch { res.writeHead(400, H); res.end(); } });
    return;
  }
  if (req.url.startsWith('/api/monitor')) {   // the monitoring dashboard's data: needs HP_MONITOR_TOKEN (or this computer, while developing)
    const H = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'x-monitor-token,content-type' }, ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(), min = 'b' + ip + Math.floor(Date.now() / 60000);
    if (!monitorAuth(req)) {   // wrong guesses are limited, but a correct token always gets in (nobody can lock the owner out)
      const n = (badTries.get(min) || 0) + 1; badTries.set(min, n); if (badTries.size > 2000) badTries.clear();
      if (n > 10) { res.writeHead(429, H); return res.end('{"error":"slow down"}'); }
      res.writeHead(403, H); return res.end('{"error":"forbidden"}');
    }
    if (req.method === 'POST' && /^\/api\/monitor\/support\/\d+\/(done|open)$/.test(req.url)) { const m = /support\/(\d+)\/(done|open)/.exec(req.url), x = SUP.find((q) => q.id === +m[1]); if (x) { x.status = m[2]; try { fs.appendFileSync(evFile(), JSON.stringify({ support: x }) + '\n'); } catch {} } res.writeHead(200, H); return res.end('{"ok":true}'); }
    if (req.method === 'GET' && req.url.startsWith('/api/monitor/logs')) { const since = +(new URL(req.url, 'http://x').searchParams.get('since') || 0); res.writeHead(200, H); return res.end(JSON.stringify({ logs: LOG.filter((e) => e.id > since).slice(-300), last: logId - 1 })); }
    const now = Date.now(), hourly = Array.from({ length: 24 }, () => 0); for (const e of EV) { const a = Math.floor((now - Date.parse(e.t)) / 3600000); if (a >= 0 && a < 24) hourly[23 - a]++; }
    res.writeHead(200, H);
    return res.end(JSON.stringify({ health: { ok: true, uptime: Math.round((now - T0) / 1000), node: process.version, mem: Math.round(process.memoryUsage().rss / 1e6), version: (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version; } catch { return ''; } })(), claude: !!process.env.HP_MODEL || undefined }, stats: ST, hourly, events: EV.slice(-300).reverse(), support: SUP.slice().reverse() }));
  }
  if (req.method === 'POST' && req.url.startsWith('/api/story-clip')) {   // saves a story clip you made in the Gemini app: only from this computer, only the 25 known file names
    const H = { 'Access-Control-Allow-Origin': '*' }, ip = req.socket.remoteAddress || '', qs = new URL(req.url, 'http://x').searchParams, name = qs.get('name') || '', ext = qs.get('ext') === 'jpg' ? 'jpg' : 'mp4';
    if (!/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(ip) || !/^(crow|lion|hare|duck|fox)-[1-5]$/.test(name)) { res.writeHead(403, H); return res.end('no'); }
    const chunks = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > 40e6) { req.destroy(); } else chunks.push(d); });
    req.on('end', () => { if (n < 1000) { res.writeHead(400, H); return res.end('empty'); } fs.mkdirSync(path.join(root, 'art', 'story'), { recursive: true }); fs.writeFileSync(path.join(root, 'art', 'story', name + '.' + ext), Buffer.concat(chunks)); res.writeHead(200, H); res.end('saved'); });
    return;
  }
  const f = path.join(root, p);
  if (!(f === root || f.startsWith(root + path.sep)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  const ct = mime[path.extname(f)] || 'application/octet-stream', size = fs.statSync(f).size, rg = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (rg && (rg[1] || rg[2])) {   // byte ranges: videos need them to loop and seek
    const a = rg[1] ? +rg[1] : Math.max(0, size - +rg[2]), b = rg[1] && rg[2] ? Math.min(+rg[2], size - 1) : size - 1;
    if (a > b || a >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { 'Content-Type': ct, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1, 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' });
    return fs.createReadStream(f, { start: a, end: b }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': ct, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' });
  fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log('Happy Pages running at http://localhost:' + port));
