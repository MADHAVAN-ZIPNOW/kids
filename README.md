# Happy Pages — magic books for kids

Upload any PDF (or pictures) and the app turns every page into a game: colouring, tracing,
find-the-pair, match-the-shadow, odd-one-out, treasure hunts — with a girl/boy voice in English and Tamil,
celebration pop-ups, stars, and a certificate at the end.

## Run the web app
    npm install        (first time only)
    npm start          -> http://localhost:5190      (or double-click start.bat)

## Build the Android APK
    npm run cap:sync   (copies www/ into the Android project)
    cd android
    set JAVA_HOME=D:\jdk17  &  set ANDROID_HOME=D:\androidstudios\Sdk
    gradlew.bat assembleDebug
    -> android\app\build\outputs\apk\debug\app-debug.apk   (a copy is in ..\HappyPages.apk)

## Layout
- `www/` — the whole app (plain JS, no bundler). `js/analyze.js` = page understanding, `js/studio.js` = the game screen,
  `js/voice.js` = speech, `js/app.js` = home/upload/certificate.
- `www/books/` — the sample PDFs shown on the shelf. Uploaded books are stored on the device (IndexedDB).
- Everything runs on the device: no server, no paid services.

## How the smart parts work (all offline, free)
- **Picture names**: a small CLIP model (`www/vendor/models`) matches every picture to ~230 kid words (`tools/vocab.cjs`).
  Add words there, then `node tools/embed.mjs` and `node tools/gen-voice.cjs` to teach it (and record the voice) for new words.
- **Voice**: every phrase/word/letter is pre-recorded in `www/voice` (English + Tamil). Unknown text falls back to an online voice, then the device voice.
- **Say the word**: speech recognition (Chrome/Edge on the web, Android recogniser in the APK). Spelling uses letter tiles.
- **Odd one out** is solved with the picture categories; **same pair** and **shadow** by comparing the pictures themselves.


## Voice & guidance (round 3)
- Clips are Microsoft neural voices generated offline with `tools/gen_voice.py` (edge-tts): `www/voice/girl`, `www/voice/boy`. There is no true Tamil child voice; Tamil/boy voices are pitched-up neural voices.
- Every game now guides step by step: banner text + glowing target + spoken instruction (English, Tamil, or both). Settings > *Voice speaks* chooses Same as book / English / தமிழ் / Both.
