# Happy Pages: how it works (admin notes)

Kids' book-to-activity app (English + Tamil). Web: https://happy-pages-ua36.onrender.com. Android: the same web app wrapped with Capacitor (`HappyPages.apk`).

## What happens when a book is uploaded (sidebar > Add)
1. **Duplicate check** by file fingerprint; a duplicate shows the "already in the app" popup.
2. **Cover + page count** are made on the device.
3. **Shelf choice by Claude** (`POST /api/book`): a contact sheet of 5 pages goes to the server, Claude answers `{category, title, summary}`. Shelves: alphabet, numbers, colors, shapes, stories, rhymes, games, drawing. If Claude is unreachable the app falls back to a keyword guess.
4. **Stored on the device** (IndexedDB); the app opens that shelf.
5. **Each page, when opened** (`POST /api/page`): Claude sees the page image + its text + the book title + the shelf, decides what the page is for and writes a short lesson in English and Tamil. Steps: `tell`, `tap`, `choose`, `do`, `speak`, `spell`. Results are cached; the next two pages are planned in the background.
6. **Certificate**: one per book, unlocked at 70% of its pages. The Rewards screen shows progress per book.

## Shelf behaviour
| Shelf | Style |
|---|---|
| Alphabet | letter + sound, which picture starts with it, say and spell the word, trace dotted letters |
| Numbers | count the objects, pick the number, trace numbers |
| Colors | tap/choose by colour name, colour something a named colour |
| Shapes | tap the shape, count sides/corners, find shapes hidden in pictures |
| Stories | read aloud, then who/what/where questions |
| Rhymes | no Claude call: the app reads the rhyme, a music-box tune plays under each line, then "now you sing", then the next page automatically. Tapping words does nothing |
| Games | the host explains the printed rule and guides pair / shadow / odd-one-out / find games |
| Drawing | exact art instructions ("colour the fly yellow, add blue wings") with pencil tips |

The per-shelf rules live in `SHELF` in `server.js`; edit them to change a shelf's teaching style (bump the cache version `v3` in `askClaude` and `cl3:` in `studio.js` so old answers are not reused).

## Pages that are not exercises
Cover, contents, preface and copyright pages get a short friendly step (named in the Claude prompt), never a blank page.

## Completion rules (no "fill without finishing")
- Colouring: a page is done when its shapes are filled **or** about 90% of the colourable area is coloured. A tiny leftover hole does not block it.
- A lesson "do" step: the "I'm done" button only works after real drawing or colouring.
- No popup after every page: a short cheer, then the next page. The popup only appears for the certificate or the last page.
- Leaving a page stops all reading, singing and planning at once (`halt()` in `studio.js`).

## Voices
- The app's recorded child voices are in `www/voice/{girl,boy}` (made by `tools/gen_voice.py`).
- Any sentence that has no recording (rhyme lines, Claude's lessons) is spoken by the server at `GET /api/tts` with the **same** Microsoft neural voices and pitch (`tools/tts.py`), and fetched before a rhyme starts. This needs internet.
- Real singing is not possible with free tools, so a rhyme is the child voice plus a simple music-box melody.

## Who may use Claude (admin)
- Claude runs on the Render service `happy-pages` with the Claude Code CLI and `CLAUDE_CODE_OAUTH_TOKEN` (your subscription, like Team-Pulse). No API key.
- The public APK contains **no key**. Each phone has a **Device code** (Settings). The server only answers phones listed in `HP_DEVICES`. Approve: `python tools/approve.py CODE` (adds the code in Render and redeploys, about 2 minutes). Remove: `python tools/approve.py --remove CODE`.
- `HP_SECRET` is an admin-only override key kept in `HappyPages/.env.local` (git-ignored). Never put it in `www/`.
- An unapproved phone still works with the older built-in activities and shows its code.
- `RENDER_API_KEY` is read from Team-Pulse's `.env` by `tools/approve.py`.

## Publishing an update
`python tools/release.py "what's new line 1" "line 2"` bumps `www/version.json`, builds the APK, splits it into two halves in `downloads/` (GitHub refuses files over 100 MB), pushes to GitHub, and Render redeploys. Installed apps check `version.json` on launch and show the "update ready" popup; the button downloads `/HappyPages.apk` (the server joins the halves).

## Known limits
- The Render free plan sleeps when idle: the first request can take about a minute.
- Every new page and book uses some of your Claude subscription.
- The GitHub repo `kids` is public and contains the sample PDFs in `www/books`.
- Claude can misjudge a very busy page; it falls back to what the page text says.
- Tested in a desktop browser; the APK has not been tested on a physical phone.

## Singing rhymes (added after 1.5.9)
- `GET /api/sing?v=girl|boy&l=en|ta&t=0-3&q=line` (`tools/sing.py`) sings one line: every word is spoken by the child voice, then re-voiced by Praat (`praat-parselmouth`) on one steady note of an original tune with a childlike voice colour, held for a beat, with vibrato (ffmpeg), then joined. The tune is the same beat as the backing music in `voice.js` (`startBeat`). It is not a copy of any real song.
- The rhyme page: Claude sings a line, then "Your turn!", then the microphone listens (`listenForSinging` in `listen.js`: voice-activity only, nothing is recorded or sent). If the child made enough sound, "Lovely singing!" and the next line. If not, "Let us sing it together again!" and Claude sings again (up to 3 tries, then it moves on kindly). No microphone/permission: the child still gets a turn, no check.
- After the last line the page finishes by itself.

## Shelf filing
- Claude chooses the shelf (`/api/book`). A picture of a drawing or colouring page goes to Drawing.
- If Claude cannot be reached (offline, sleeping server, phone not approved) the app looks at the pages itself (`localShelf` in `app.js`: title words, page text, how much ink/colour) so a drawing is never put on Stories. Such books carry `catGuess` and are shown to Claude again later; a wrong shelf is then corrected.

## Page finished
A small card ("Well done", stars, pages done / needed for the certificate) shows for 2 seconds, then the next page opens. The certificate popup comes at 70%. The Rewards screen awards a certificate for any book that already has 70% done.

## Voice picker
`/voices.html` plays candidate child voices (Tamil A-F, English G-L) so the admin can choose one; the chosen setting is then baked into the recorded clips (`tools/gen_voice.py`), `tools/tts.py` and `tools/sing.py`.
