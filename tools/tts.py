# usage: python tools/tts.py girl|boy en|ta "text" out.mp3   - same child voices as the recorded clips (Microsoft neural, free)
import asyncio, sys, edge_tts
VOICES = {
  'girl': {'en': ('en-US-AnaNeural', '+0Hz', '-4%'), 'ta': ('ta-IN-PallaviNeural', '+22Hz', '-4%')},
  'boy':  {'en': ('en-IN-PrabhatNeural', '+34Hz', '-2%'), 'ta': ('ta-IN-ValluvarNeural', '+34Hz', '-2%')},
}
who, lang, text, out = sys.argv[1:5]
voice, pitch, rate = VOICES[who][lang]
asyncio.run(edge_tts.Communicate(text, voice, pitch=pitch, rate=rate).save(out))
