// Tiny static server for the web app:  node server.js  ->  http://localhost:5190
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, 'www'), port = process.env.PORT || 5190;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.gz': 'application/gzip', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const { spawn } = require('child_process'), crypto = require('crypto'), os = require('os');
const cacheDir = process.env.CACHE_DIR || path.join(__dirname, '.claude-cache'); fs.mkdirSync(cacheDir, { recursive: true });
const SHELF = {
  alphabet: 'ALPHABET shelf. Teach letters and words like a phonics teacher: say the letter and its sound, ask which picture starts with it (tap), ask "which letter does apple start with?" (choose, 3 letters), then have the child say the word and spell it (speak/spell). For Tamil pages teach the Tamil letter and the example word the same way. If the page has dotted letters, add a trace step ("do") with a gentle tip about where to start. Vary the order every page.',
  numbers: 'NUMBERS shelf. Teach like a maths teacher for toddlers: count the objects together (choose the right count among 3 numbers), tap the group that has more/less, find the number named, trace the number (do), say the number word. Use the real objects on the page ("How many ducks?").',
  colors: 'COLORS shelf. Teach colour names: ask the child to tap the thing that is a named colour, choose the colour of a picture, then colour a specific thing with a specific colour (do) and say the colour word (speak). Mention colours that are really on the page.',
  shapes: 'SHAPES shelf. Teach shape names and properties: tap the circle/triangle/square, count the sides or corners (choose), find the shape hidden inside a picture (e.g. wheel = circle), trace or colour a shape (do), say the shape name (speak).',
  stories: 'STORIES shelf. Be a storyteller. Keep the page text read aloud (mode "read"), then ask 2-3 comprehension steps: who is in the story (tap the character), what happened or where (choose), what would you do (tell + choose), the lesson/moral in simple words. For picture-only pages, describe what is happening and ask the child to predict what comes next.',
  rhymes: 'RHYMES shelf. The app sings the rhyme itself, so use mode "read" and no lesson steps.',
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
Set "ignoreInside": true when the page is a big outlined letter/number/shape whose inner empty holes (inside of D, A, O, 8...) should NOT be coloured.
Reply with ONLY compact JSON, no markdown:
{"mode":"...","lang":"en|ta","ignoreInside":false,"summary":"one short sentence","pictures":[{"en":"apple","ta":"ஆப்பிள்","x":0.1,"y":0.2,"w":0.3,"h":0.25}],"lesson":{"steps":[ ... ]}}`;
const CHECKPROMPT = (m, file) => `You are the teacher in "Happy Pages", a kids' app (ages 2-6). Use the Read tool to look at the page the child just worked on: ${file}
Book: "${m.title || ''}". Shelf: "${m.cat || ''}". The child was asked to: ${JSON.stringify(m.task || 'colour or trace the page')}. Page text: ${JSON.stringify((m.text || '').slice(0, 400))}
Judge the child's work like a kind teacher of toddlers: is it done well enough to move on? Be generous: about 80% coloured or traced is fine; ignore tiny gaps, wobbly lines, and the empty inside holes of outlined letters/numbers (they are not meant to be coloured). If something clear is missing, name exactly what.
Reply with ONLY compact JSON, no markdown: {"done":true|false,"say":{"en":"one warm short sentence: praise if done, otherwise exactly what is left to do","ta":"the same in Tamil"}}`;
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
- "drawing": drawing, colouring pictures, pencil-control/pre-writing lines, art
Reply with ONLY compact JSON, no markdown: {"category":"alphabet|numbers|colors|shapes|stories|rhymes|games|drawing","title":"a short nice title for the book, in the book's own language","language":"en|ta|mixed","summary":"one short sentence on what the book teaches"}`;
let busy = Promise.resolve();
function askClaude(m, kind) {
  const key = crypto.createHash('sha1').update((kind || 'page') + 'v3' + m.image.slice(0, 20000) + (m.title || '') + (m.cat || '')).digest('hex'), cf = path.join(cacheDir, key + '.json');
  if (fs.existsSync(cf)) return Promise.resolve(fs.readFileSync(cf, 'utf8'));
  const run = () => new Promise((resolve, reject) => {
    const img = path.join(cacheDir, key + '.jpg'); fs.writeFileSync(img, Buffer.from(m.image, 'base64'));
    const cp = spawn('claude', ['-p', '--allowedTools', 'Read', '--output-format', 'text'], { cwd: cacheDir, shell: true });
    let out = '', err = ''; const to = setTimeout(() => { cp.kill(); reject(new Error('timeout')); }, 120000);
    cp.stdout.on('data', (d) => (out += d)); cp.stderr.on('data', (d) => (err += d));
    cp.on('close', () => { clearTimeout(to); try { fs.unlinkSync(img); } catch {} const j = out.match(/\{[\s\S]*\}/); if (!j) return reject(new Error(err || 'no json')); try { JSON.parse(j[0]); } catch (e) { return reject(e); } fs.writeFileSync(cf, j[0]); resolve(j[0]); });
    cp.stdin.end((kind === 'book' ? BOOKPROMPT : kind === 'check' ? CHECKPROMPT : PROMPT)(m, path.join(cacheDir, key + '.jpg')));
  });
  const r = busy.then(run, run); busy = r.catch(() => {}); return r;
}
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,x-hp-key,x-hp-device', 'Access-Control-Allow-Methods': 'POST,GET' }); return res.end(); }
  if (req.method === 'GET' && req.url.startsWith('/api/tts')) { // any new sentence, spoken in the same child voices as the recorded clips
    const q = new URL(req.url, 'http://x').searchParams, text = (q.get('q') || '').slice(0, 400), lang = q.get('l') === 'ta' ? 'ta' : 'en', who = q.get('v') === 'boy' ? 'boy' : 'girl';
    const H = { 'Access-Control-Allow-Origin': '*' };
    if (!text.trim()) { res.writeHead(400, H); return res.end(); }
    const f = path.join(cacheDir, 'tts-' + crypto.createHash('sha1').update(who + lang + text).digest('hex') + '.mp3');
    const send = () => { res.writeHead(200, { ...H, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=31536000' }); fs.createReadStream(f).pipe(res); };
    if (fs.existsSync(f)) return send();
    const cp = spawn(process.platform === 'win32' ? 'python' : 'python3', [path.join(__dirname, 'tools', 'tts.py'), who, lang, text, f]);
    cp.on('error', () => { res.writeHead(500, H); res.end(); });
    cp.on('close', (c) => { if (c === 0 && fs.existsSync(f) && fs.statSync(f).size > 600) send(); else { res.writeHead(500, H); res.end(); } });
    return;
  }
  if (req.method === 'POST' && (req.url === '/api/page' || req.url === '/api/book' || req.url === '/api/check')) {
    const devs = (process.env.HP_DEVICES || '').split(',').map((x) => x.trim()).filter(Boolean), guarded = process.env.HP_SECRET || devs.length;
    if (guarded && !(process.env.HP_SECRET && req.headers['x-hp-key'] === process.env.HP_SECRET) && !devs.includes(String(req.headers['x-hp-device'] || ''))) { res.writeHead(401, { 'Access-Control-Allow-Origin': '*' }); return res.end('locked'); }
    const kind = req.url === '/api/book' ? 'book' : req.url === '/api/check' ? 'check' : 'page';
    let body = ''; req.on('data', (d) => { body += d; if (body.length > 8e6) req.destroy(); });
    req.on('end', async () => {
      const H = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' };
      try { const m = JSON.parse(body); if (!m.image) throw new Error('no image'); const j = await askClaude(m, kind); res.writeHead(200, H); res.end(j); }
      catch (e) { res.writeHead(500, H); res.end(JSON.stringify({ error: String(e.message || e) })); }
    }); return;
  }
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  if (p === '/HappyPages.apk') {
    const dl = path.join(__dirname, 'downloads'), parts = fs.existsSync(dl) ? fs.readdirSync(dl).filter((n) => /^HappyPages\.apk\.part\d+$/.test(n)).sort((a, b) => +a.split('part')[1] - +b.split('part')[1]) : [];
    if (parts.length) {
      const total = parts.reduce((n, f) => n + fs.statSync(path.join(dl, f)).size, 0);
      res.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Length': total, 'Content-Disposition': 'attachment; filename=HappyPages.apk', 'Access-Control-Allow-Origin': '*' });
      (function next(i) { if (i >= parts.length) return res.end(); const st = fs.createReadStream(path.join(dl, parts[i])); st.on('end', () => next(i + 1)); st.on('error', () => res.end()); st.pipe(res, { end: false }); })(0); return;
    }
  }
  if (p === '/HappyPages.apk') { const a = path.join(__dirname, '..', 'HappyPages.apk'); if (fs.existsSync(a)) { res.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Disposition': 'attachment; filename=HappyPages.apk', 'Access-Control-Allow-Origin': '*' }); return fs.createReadStream(a).pipe(res); } }
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' });
  fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log('Happy Pages running at http://localhost:' + port));
