# Happy Pages — magic books for kids

Upload any PDF (or pictures) and the app turns every page into a game: colouring, tracing,
find-the-pair, match-the-shadow, odd-one-out, treasure hunts — with a girl/boy voice in English and Tamil,
celebration pop-ups, stars, and a certificate at the end.

## Project layout
- `web/` - the web UI (plain JS, no bundler): `index.html`, `js/`, `css/`, `art/`, `voice/`, `vendor/`, `books/`.
  `js/analyze.js` = page understanding, `js/studio.js` = the game screen, `js/voice.js` = speech, `js/app.js` = home/upload/certificate.
- `mobile/` - the Android app (Capacitor). It packages `../web` (see `capacitor.config.json` -> `webDir`).
- `backend/` - the one server: `server.js` (`/api/tts`, `/api/sing`, `/api/page`, `/api/book`, `/api/check`, `/api/scan`),
  Python helpers in `tools/`, `downloads/` (APK parts). For local dev it also serves `web/`.
- `Dockerfile` (repo root) - deploys backend + web to Render.

## Explore (3D picture cards + AR)
Opened from the "Explore in 3D" tile on the Alphabet, Numbers, Colors, Shapes, Games and Drawing shelves.
Cards live in `web/js/explore-data.js`; screens in `web/js/explore.js` and `web/css/explore.css`; credits in `web/art/CREDITS-explore.md`.
The AR view needs the camera: https or localhost on the web, and the CAMERA permission in the Android manifest (`release.py` adds it).

## Run the web app
    cd backend
    node server.js     -> http://localhost:5190      (or double-click backend/start.bat)

## Build the Android APK
    cd mobile
    npm install        (first time only)
    npm run cap:sync   (copies ../web into the Android project)
    cd android
    set JAVA_HOME=D:\jdk17  &  set ANDROID_HOME=D:\androidstudios\Sdk
    gradlew.bat assembleDebug
    -> mobile\android\app\build\outputs\apk\debug\app-debug.apk   (a copy is in ..\HappyPages.apk)

Release: `python backend/tools/release.py "what's new"`.

## How the smart parts work (all offline, free)
- **Picture names**: a small CLIP model (`www/vendor/models`) matches every picture to ~230 kid words (`tools/vocab.cjs`).
  Add words there, then `node tools/embed.mjs` and `node tools/gen-voice.cjs` to teach it (and record the voice) for new words.
- **Voice**: every phrase/word/letter is pre-recorded in `www/voice` (English + Tamil). Unknown text falls back to an online voice, then the device voice.
- **Say the word**: speech recognition (Chrome/Edge on the web, Android recogniser in the APK). Spelling uses letter tiles.
- **Odd one out** is solved with the picture categories; **same pair** and **shadow** by comparing the pictures themselves.


## Voice & guidance (round 3)
- Clips are Microsoft neural voices generated offline with `tools/gen_voice.py` (edge-tts): `www/voice/girl`, `www/voice/boy`. There is no true Tamil child voice; Tamil/boy voices are pitched-up neural voices.
- Every game now guides step by step: banner text + glowing target + spoken instruction (English, Tamil, or both). Settings > *Voice speaks* chooses Same as book / English / தமிழ் / Both.
