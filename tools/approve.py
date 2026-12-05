"""Admin: let a phone use the Claude teacher.   python tools/approve.py CODE1 [CODE2 ...]   (the code is in the app: Settings > Device code)
Adds the codes to HP_DEVICES on the Render service (uses RENDER_API_KEY from Team-Pulse's .env) and redeploys (~2 min).
Remove one:  python tools/approve.py --remove CODE"""
import json, re, sys, urllib.request
ENV = r'D:/M A D H A V A N/DTEK/Projects/Automation/Team-Pulse/.env'; SID = 'srv-dc9u40lg1s2s739v8ok0'
key = next(m.group(2).strip().strip('"\'') for l in open(ENV, encoding='utf8') if (m := re.match(r'\s*(RENDER_API_KEY)\s*=\s*(.*)', l)))
def call(method, path, body=None):
    r = urllib.request.Request('https://api.render.com/v1' + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={'Authorization': 'Bearer ' + key, 'Accept': 'application/json', 'Content-Type': 'application/json'})
    with urllib.request.urlopen(r, timeout=60) as x: return json.loads(x.read() or b'null')
args = sys.argv[1:]; rm = '--remove' in args; codes = [a.upper() for a in args if not a.startswith('--')]
cur = next((e['envVar']['value'] for e in call('GET', f'/services/{SID}/env-vars') if e['envVar']['key'] == 'HP_DEVICES'), '')
have = [x for x in cur.split(',') if x]
have = [x for x in have if x not in codes] if rm else sorted(set(have + codes))
call('PUT', f'/services/{SID}/env-vars/HP_DEVICES', {'value': ','.join(have)}); call('POST', f'/services/{SID}/deploys', {'clearCache': 'do_not_clear'})
print('Approved phones now:', ', '.join(have) or '(none)', '- Render is redeploying.')
