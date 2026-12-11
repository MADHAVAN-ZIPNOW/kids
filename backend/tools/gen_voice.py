# Records every phrase with Microsoft neural voices (free, needs internet) -> web/voice/{girl,boy}/*.mp3 + manifest.json
# girl: English "Ana" (a cartoon child voice) + Tamil "Pallavi" pitched up      boy: Prabhat / Valluvar pitched up
import asyncio, json, hashlib, os, sys, edge_tts
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lift import lift
LIFT = {('girl', 'ta'): 1.5}
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, '../../web/voice')
VOICES = {
  'girl': {'en': ('en-US-AnaNeural', '+0Hz', '-4%'), 'ta': ('ta-IN-PallaviNeural', '-4Hz', '-34%')},
  'boy':  {'en': ('en-IN-PrabhatNeural', '+34Hz', '-2%'), 'ta': ('ta-IN-ValluvarNeural', '+34Hz', '-2%')},
}
jobs = json.load(open(os.path.join(here, 'phrases.json'), encoding='utf-8'))
async def one(sem, who, j, man, d):
    key = f"{j['lang']}|{j['text']}"
    if key in man: return
    voice, pitch, rate = VOICES[who][j['lang']]
    fid = hashlib.sha1(key.encode('utf-8')).hexdigest()[:12] + '.mp3'
    async with sem:
        for a in range(4):
            try:
                await edge_tts.Communicate(j['text'], voice, pitch=pitch, rate=rate).save(os.path.join(d, fid))
                if os.path.getsize(os.path.join(d, fid)) > 600:
                    lift(os.path.join(d, fid), LIFT.get((who, j['lang']), 1)); man[key] = fid; return
            except Exception as e:
                await asyncio.sleep(1 + a)
        print('FAILED', who, key)
async def main():
    for who in VOICES:
        d = os.path.join(out, who); os.makedirs(d, exist_ok=True)
        mf = os.path.join(d, 'manifest.json'); man = json.load(open(mf)) if os.path.exists(mf) else {}
        sem = asyncio.Semaphore(6)
        await asyncio.gather(*[one(sem, who, j, man, d) for j in jobs])
        json.dump(man, open(mf, 'w', encoding='utf-8'), ensure_ascii=False)
        print(who, len(man), 'of', len(jobs))
asyncio.run(main())
