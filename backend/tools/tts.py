# usage: python tools/tts.py girl|boy en|ta "text" out.mp3   - same child voices as the recorded clips (Microsoft neural, free)
import asyncio, sys, os, edge_tts
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lift import lift
LIFT = {('girl', 'ta'): 1.5}   # voice E: Pallavi spoken slowly, then lifted 1.5x = a very small child
VOICES = {
  'girl': {'en': ('en-US-AnaNeural', '+0Hz', '-4%'), 'ta': ('ta-IN-PallaviNeural', '-4Hz', '-34%')},
  'granny': {'en': ('en-IN-NeerjaNeural', '-6Hz', '-12%'), 'ta': ('ta-IN-PallaviNeural', '-14Hz', '-20%')},
  'boy':  {'en': ('en-IN-PrabhatNeural', '+34Hz', '-2%'), 'ta': ('ta-IN-ValluvarNeural', '+34Hz', '-2%')},
}
who, lang, text, out = sys.argv[1:5]
voice, pitch, rate = VOICES[who][lang]
asyncio.run(edge_tts.Communicate(text, voice, pitch=pitch, rate=rate).save(out))
lift(out, LIFT.get((who, lang), 1))
