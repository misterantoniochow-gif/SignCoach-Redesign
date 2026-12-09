# SignCoach

**[Try the live demo](https://misterantoniochow-gif.github.io/SignCoach-Redesign/)**

Webcam practice for American Sign Language: the full alphabet, fingerspelled words and beginner phrases. SignCoach tracks your hand with Google's MediaPipe, checks the handshape, and tells you what to fix. Video is processed on your device and never uploaded.

## Run it locally
In this folder run `python3 -m http.server 8000`, then open http://localhost:8000 in Chrome, Edge or Safari.

## Deploy
Drag this whole folder onto your site's Deploys page in Netlify.

## What changed in this version (interface redesign)
- New layout: what to sign on the left, a larger camera on the right, progress below. On phones the order is target, camera, guide, pickers.
- One typeface, Instrument Sans, bundled in `fonts/` (SIL Open Font License, see `fonts/OFL.txt`), so it looks the same everywhere and works offline.
- One accent color (deep teal) that also means "correct", plus amber only for "fix this".
- No emoji or text symbols in the interface; status icons are drawn in CSS.
- Browser pop-ups replaced: the name for "Hi, I'm ..." is typed inline, and resetting progress takes a second tap to confirm.
- The hand tracking, grading, coaching text and saved progress are unchanged. `signs.js`, `handshape.js`, `motion.js`, `coach.js`, `filters.js`, `stats.js`, `tracker.js`, `tracker-worker.js`, `poses.js` and `sw.js` are byte-for-byte the same as before.
