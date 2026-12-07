# usage: python tools/sing.py girl|boy en|ta tune "line of a rhyme" out.mp3
# The sing-along voice for a rhyme line: the chosen style is "slow and smooth, one breath" (clearest words):
#   English girl: Microsoft Ana, slowed to -30%.      Tamil girl: voice E (Pallavi spoken very slowly, then lifted 1.5x into a very small child).
# The whole line is made in one go, so the pronunciation stays natural. The backing beat is played by the app (voice.js startBeat).
# `tune` is kept for the URL but not used. Needs ffmpeg for the Tamil lift (Render: apt, PC: imageio-ffmpeg).
import asyncio, sys, re, os
import edge_tts
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lift import lift

# who -> lang -> (voice, pitch, rate, lift)
VOICES = {
  'girl': {'en': ('en-US-AnaNeural', '+0Hz', '-30%', 1.0), 'ta': ('ta-IN-PallaviNeural', '-4Hz', '-60%', 1.5)},
  'boy':  {'en': ('en-IN-PrabhatNeural', '+34Hz', '-30%', 1.0), 'ta': ('ta-IN-ValluvarNeural', '+34Hz', '-40%', 1.0)},
}
who, lang, tune, text, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5]
voice, pitch, rate, k = VOICES[who][lang]

def clean(t):
    t = re.sub(r'\(\s*\d+\s*\)', ' ', t)                                   # "(3)" = repeat marks, not words
    words = []
    for w in t.split():
        core = w.strip('"“”()[]{}<>*_|/.,;:!?-–—…')
        if len(core) > 1 and core.isupper() and core not in ('I', 'A'):      # ENGLISH must be said, not spelled
            w = w.replace(core, core.lower())
        words.append(w)
    return ' '.join(words).strip()

line = clean(text)
if not re.search(r'[^\W\d_]', line): sys.exit(1)

async def main():
    for _ in range(4):
        try:
            await edge_tts.Communicate(line, voice, pitch=pitch, rate=rate).save(out)
            if os.path.getsize(out) > 600: break
        except Exception:
            await asyncio.sleep(0.8)
    else:
        sys.exit(1)
    if k != 1 and not lift(out, k): sys.exit(2)

asyncio.run(main())
