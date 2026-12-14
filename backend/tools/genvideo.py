# Makes the story clips with Google Veo (Gemini API) from web/art/story/PROMPTS.md and saves them as web/art/story/<story>-<page>.mp4.
# The API key is read from the environment, it is never written to a file:   set GEMINI_API_KEY=...   (Windows)   export GEMINI_API_KEY=...   (Mac/Linux)
# Veo needs a PAID Gemini API project (billing switched on). Usage:
#   python backend/tools/genvideo.py --dry-run          show what would be made and a cost estimate
#   python backend/tools/genvideo.py --only crow-1      make a single test clip first
#   python backend/tools/genvideo.py                    make every missing clip (existing files are skipped, so it can be re-run)
import os, re, sys, json, time, urllib.request, urllib.error
KEY = os.environ.get('GEMINI_API_KEY', '')
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'art', 'story')
API = 'https://generativelanguage.googleapis.com/v1beta'
SEC = 8

def call(url, body=None, raw=False):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, headers={'x-goog-api-key': KEY, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=300) as r: return r.read() if raw else json.loads(r.read())
    except urllib.error.HTTPError as e:
        sys.exit(f'HTTP {e.code}: {e.read().decode()[:400]}')

def clips():
    md = open(os.path.join(ROOT, 'PROMPTS.md'), encoding='utf8').read()
    style = re.search(r'\*\*Style line to add to every prompt:\*\* (.+)', md).group(1)
    out, ch = [], ''
    for line in md.split('\n'):
        m = re.match(r'\*\*Keep the same character in all 5 clips:\*\* (.+)\.$', line)
        if m: ch = m.group(1)
        m = re.match(r'\d\. `([\w-]+)\.mp4` — (.+)', line)
        if m: out.append((m.group(1), f'{m.group(2)} Character: {ch}. {style}'))
    return out

def main():
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    todo = [(n, p) for n, p in clips() if (not only or n == only) and not os.path.exists(os.path.join(ROOT, n + '.mp4'))]
    print(f'{len(todo)} clip(s) to make, about {SEC} seconds each. Veo is billed per second of video (check the current price at https://ai.google.dev/gemini-api/docs/pricing).')
    if '--dry-run' in sys.argv or not todo: return
    if not KEY: sys.exit('Set GEMINI_API_KEY first.')
    models = [m['name'] for m in call(f'{API}/models?pageSize=200')['models'] if 'veo' in m['name']]
    if not models: sys.exit('This key cannot use Veo: no Veo model is listed. Switch on billing for the project behind this key (Google AI Studio -> Billing) and try again.')
    model = sorted(models, key=lambda n: ('fast' not in n, n))[0]; print('using', model)   # the cheaper "fast" model first
    for name, prompt in todo:
        op = call(f'{API}/{model}:predictLongRunning', {'instances': [{'prompt': prompt}], 'parameters': {'aspectRatio': '16:9', 'durationSeconds': SEC}})['name']
        while True:
            time.sleep(10); st = call(f'{API}/{op}')
            if st.get('done'): break
        if 'error' in st: print(name, 'failed:', st['error'].get('message', '')[:200]); continue
        vids = st['response'].get('generateVideoResponse', {}).get('generatedSamples', [])
        if not vids: print(name, 'no video returned (maybe blocked by safety filters)'); continue
        data = call(vids[0]['video']['uri'], raw=True)
        open(os.path.join(ROOT, name + '.mp4'), 'wb').write(data); print('saved', name, round(len(data) / 1e6, 1), 'MB')

if __name__ == '__main__': main()
