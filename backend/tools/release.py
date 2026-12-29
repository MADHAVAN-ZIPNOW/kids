"""Publish a Happy Pages update (no GitHub login needed beyond your normal git push):
   python tools/release.py "what's new line 1" "line 2" ...
 1) bumps the patch number in web/version.json and writes the notes   2) builds the APK
 3) splits it into two halves in downloads/ (GitHub refuses files over 100 MB; the server joins them on download)
 4) pushes to GitHub - Render redeploys, serves the new version.json + APK, and every installed app shows the update popup."""
import json, os, subprocess, sys, shutil
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # repo root (KIDS)
mobile = os.path.join(root, 'mobile'); backend = os.path.join(root, 'backend')
vp = os.path.join(root, 'web', 'version.json'); v = json.load(open(vp, encoding='utf8'))
a, b, c = (v['version'].split('.') + ['0', '0'])[:3]
if '--same' not in sys.argv: v['version'] = f'{a}.{b}.{int(c) + 1}'
notes = [x for x in sys.argv[1:] if x != '--same']
if notes: v['notes'] = notes
json.dump(v, open(vp, 'w', encoding='utf8'), ensure_ascii=False)
env = dict(os.environ, JAVA_HOME=os.environ.get('JAVA_HOME', 'D:/jdk17'), ANDROID_HOME=os.environ.get('ANDROID_HOME', 'D:/androidstudios/Sdk'))
run = lambda *cmd, cwd=root: subprocess.run(cmd, cwd=cwd, env=env, check=True, shell=True)
for k in ('web/teacher.js', 'mobile/android/app/src/main/assets/public/teacher.js'):
    if os.path.exists(os.path.join(root, k)): os.remove(os.path.join(root, k))  # the public APK must never contain a key
run('npx', 'cap', 'sync', 'android', cwd=mobile)
mf = os.path.join(mobile, 'android/app/src/main/AndroidManifest.xml')  # the AR view needs the camera
xml = open(mf, encoding='utf8').read()
if 'android.permission.CAMERA' not in xml:
    open(mf, 'w', encoding='utf8').write(xml.replace('<application', '<uses-permission android:name="android.permission.CAMERA" />'+chr(10)+'    <uses-feature android:name="android.hardware.camera" android:required="false" />'+chr(10)+'    <application', 1))
run(os.path.join('android', 'gradlew.bat'), '-p', 'android', 'assembleDebug', '-q', cwd=mobile)
built = os.path.join(mobile, 'android/app/build/outputs/apk/debug/app-debug.apk'); shutil.copy(built, os.path.join(root, 'HappyPages.apk'))
dl = os.path.join(backend, 'downloads'); os.makedirs(dl, exist_ok=True)
for f in os.listdir(dl):
    if f.startswith('HappyPages.apk.part'): os.remove(os.path.join(dl, f))
data = open(built, 'rb').read(); n = -(-len(data) // (70 * 1024 * 1024))
for i in range(n): open(os.path.join(dl, f'HappyPages.apk.part{i}'), 'wb').write(data[i * len(data) // n:(i + 1) * len(data) // n])
run('git', 'add', '-A'); run('git', 'commit', '-m', f"Release {v['version']}"); run('git', 'push', 'origin', 'main')
print('Released', v['version'], '- Render is redeploying; phones will show the update popup.')
