# Pre-records every line of the Stories (page sentences, "what we learned" lines, proverbs, quiz questions) in all three story voices, so a story never waits for the voice server.
# Output: web/voice/{girl,boy,granny}/*.mp3 and each manifest.json. Safe to stop and run again: finished lines are skipped, the manifest is saved every few clips.
import asyncio, json, hashlib, os, re, sys, edge_tts
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lift import lift
here = os.path.dirname(os.path.abspath(__file__)); web = os.path.join(here, '../../web'); out = os.path.join(web, 'voice')
LIFT = {('girl', 'ta'): 1.5}
VOICES = {
  'girl':   {'en': ('en-US-AnaNeural', '+0Hz', '-4%'), 'ta': ('ta-IN-PallaviNeural', '-4Hz', '-34%')},
  'boy':    {'en': ('en-IN-PrabhatNeural', '+34Hz', '-2%'), 'ta': ('ta-IN-ValluvarNeural', '+34Hz', '-2%')},
  'granny': {'en': ('en-IN-NeerjaNeural', '-6Hz', '-12%'), 'ta': ('ta-IN-PallaviNeural', '-14Hz', '-20%')},
}
is_ta = lambda t: re.search(r'[\u0B80-\u0BFF]', t) is not None
def sentences(txt):   # the same split as the app (activities.js: sentences())
    parts = [x.strip() for x in re.findall(r'[^.!?\u0964]+[.!?\u0964]*["\u201d]?\s*', txt)]
    return [x for x in parts if x] or [txt]
def lines():
    st = json.load(open(os.path.join(web, 'data/stories.json'), encoding='utf-8'))['stories']; seen = set(); res = []
    def add(t):
        t = re.sub(r'\s+', ' ', t).strip()
        if t and t not in seen: seen.add(t); res.append({'lang': 'ta' if is_ta(t) else 'en', 'text': t})
    for s in st:
        for pg in s['pages']:
            for x in sentences(pg['text']): add(x)
        m = s.get('moral') or {}
        for x in m.get('learn', []): add(x)
        add(m.get('proverb', ''))
        for q in s['quiz']: add(q['q'])
    return res
async def one(sem, who, j, man, d, state):
    key = f"{j['lang']}|{j['text']}"
    if key in man and os.path.exists(os.path.join(d, man[key])): return
    voice, pitch, rate = VOICES[who][j['lang']]
    fid = hashlib.sha1(key.encode('utf-8')).hexdigest()[:12] + '.mp3'
    async with sem:
        for a in range(4):
            try:
                await edge_tts.Communicate(j['text'], voice, pitch=pitch, rate=rate).save(os.path.join(d, fid))
                if os.path.getsize(os.path.join(d, fid)) > 600:
                    lift(os.path.join(d, fid), LIFT.get((who, j['lang']), 1)); man[key] = fid; state['n'] += 1
                    if state['n'] % 25 == 0: json.dump(man, open(state['mf'], 'w', encoding='utf-8'), ensure_ascii=False); print(who, 'saved', state['n'], flush=True)
                    return
            except Exception:
                await asyncio.sleep(1 + a)
        print('FAILED', who, key[:60], flush=True)
async def main():
    jobs = lines(); print('lines to record per voice:', len(jobs), flush=True)
    if '--count' in sys.argv: return
    for who in (sys.argv[1:] or VOICES):
        d = os.path.join(out, who); os.makedirs(d, exist_ok=True)
        mf = os.path.join(d, 'manifest.json'); man = json.load(open(mf, encoding='utf-8')) if os.path.exists(mf) else {}
        state = {'n': 0, 'mf': mf}; sem = asyncio.Semaphore(5)
        await asyncio.gather(*[one(sem, who, j, man, d, state) for j in jobs])
        json.dump(man, open(mf, 'w', encoding='utf-8'), ensure_ascii=False)
        print(who, 'done: manifest has', len(man), 'entries', flush=True)
asyncio.run(main())
