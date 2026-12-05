"""Publish a Happy Pages update:  python tools/release.py "what's new line 1" "line 2" ...
 1) bumps the patch number in www/version.json and writes the notes   2) builds the APK
 3) pushes to GitHub (Render redeploys and serves the new version.json)   4) uploads the APK as a GitHub release
Needs env GITHUB_TOKEN (a token with 'repo' scope) for step 4; JAVA_HOME/ANDROID_HOME as in the README."""
import json, os, subprocess, sys, shutil, urllib.request
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
vp = os.path.join(root, 'www', 'version.json'); v = json.load(open(vp, encoding='utf8'))
a, b, c = (v['version'].split('.') + ['0', '0'])[:3]; v['version'] = f'{a}.{b}.{int(c) + 1}'
if len(sys.argv) > 1: v['notes'] = sys.argv[1:]
json.dump(v, open(vp, 'w', encoding='utf8'), ensure_ascii=False)
env = dict(os.environ, JAVA_HOME=os.environ.get('JAVA_HOME', 'D:/jdk17'), ANDROID_HOME=os.environ.get('ANDROID_HOME', 'D:/androidstudios/Sdk'))
run = lambda *cmd, **k: subprocess.run(cmd, cwd=root, env=env, check=True, shell=True, **k)
run('npx', 'cap', 'sync', 'android'); run(os.path.join('android', 'gradlew.bat'), '-p', 'android', 'assembleDebug', '-q')
apk = os.path.join(root, '..', 'HappyPages.apk'); shutil.copy(os.path.join(root, 'android/app/build/outputs/apk/debug/app-debug.apk'), apk)
run('git', 'add', '-A'); run('git', 'commit', '-m', f"Release {v['version']}"); run('git', 'push', 'origin', 'main')
tok = os.environ.get('GITHUB_TOKEN')
if not tok: sys.exit(f"Pushed. Now upload {os.path.abspath(apk)} to https://github.com/MADHAVAN-ZIPNOW/kids/releases/new (tag v{v['version']}) - or set GITHUB_TOKEN and run again.")
api = 'https://api.github.com/repos/MADHAVAN-ZIPNOW/kids'; H = {'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json'}
req = urllib.request.Request(api + '/releases', data=json.dumps({'tag_name': 'v' + v['version'], 'name': 'Happy Pages ' + v['version'], 'body': '\n'.join(v['notes'])}).encode(), headers=H, method='POST')
rel = json.load(urllib.request.urlopen(req))
up = urllib.request.Request(rel['upload_url'].split('{')[0] + '?name=HappyPages.apk', data=open(apk, 'rb').read(), headers={**H, 'Content-Type': 'application/vnd.android.package-archive'}, method='POST')
urllib.request.urlopen(up, timeout=1800); print('Released', v['version'])
