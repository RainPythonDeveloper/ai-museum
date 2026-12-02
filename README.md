# AI Museum — Bring History to Life

Prototype for the Astana Innovations case: digitize any exhibit from a phone, get a Kazakh-styled QR code automatically, and let visitors hear the exhibit's story from an AI guide that never invents facts. Kazakh, Russian, English.
 
> Work in progress. Sections marked TODO are filled in as features land. Brief: [docs/BRIEF.md](docs/BRIEF.md). Plan: [docs/PLAN.md](docs/PLAN.md).

## Run it

Requirements: Node.js 22.13+ (tested on Node 24).

```bash
npm install
cp .env.example .env      # then fill in the keys
npm run check-keys        # verifies every API key and lists available models
npm run dev               # http://localhost:3000 (the 5 demo exhibits load automatically on first start)
```

Check that everything works:

```bash
npm test                  # 221 unit tests, ~2 s, no API keys needed
npm run verify            # lint + typecheck + tests
```

`npm run reset` deletes `storage/` (database + uploads) so the demo data reloads on the next start.

| Page | What it is |
|---|---|
| `/` | Visitor home: collection in Kazakh / Russian / English |
| `/e/<id>` | Exhibit card that the QR code opens |
| `/admin` | Curator: list of exhibits, languages present, QR per exhibit |
| `/scan` | Curator, from a phone: "exhibit in 60 seconds" wizard (photo check → inventory card scan → review → translation → publish) |
| `/admin/new` | Curator: digitize an exhibit (photo + name + description, optional LiDAR 3D scan) |
| `/admin/<id>` | Printable Kazakh-styled QR label, verified by decoding |
| `/kiosk` | Touchless kiosk for a big screen with a webcam: hand gestures, air cursor, KZ/RU/EN |

To open cards from a phone, set `PUBLIC_BASE_URL` in `.env` to your computer's LAN address (for example `http://192.168.1.50:3000`) and run `npm run dev -- -H 0.0.0.0`.

## Brief → features

| Brief item | Feature | Where to check |
|---|---|---|
| 3.1 Upload photo, name, description | Curator form; photo checked by its bytes (JPG/PNG/WebP, ≤15 MB), readable errors per field | `/admin/new` |
| 3.1 Digitize from a phone in ~60 s | `/scan` wizard, one step per screen with a timer. **Photo check in the browser (OpenCV.js)**: variance of the Laplacian (blur) and the grey histogram (dark / blown highlights) → "переснимите: размыто 12 при норме от 60", the curator may override. **Inventory card**: OpenCV finds the sheet's 4 corners, flattens the perspective and binarizes it (before/after shown); a vision model (OpenAI, strict JSON schema) returns a verbatim transcript plus name, date, material, size, inventory no., description, each with the snippet it came from. A field whose snippet is not in the transcript is dropped; missing fields stay empty | `/scan` on a phone (or at 375 px). Without a camera: photograph any printed label |
| 3.1 AI help that never becomes fact by itself | Fields show "из документа" with the card snippet; AI keywords from the exhibit photo are grey "требует проверки" chips and enter the text only when tapped (a guess never overwrites a field from the card); kk/ru/en machine translation is saved as `machine_translation`, unverified, so the visitor card shows the note until the curator ticks "проверено" | `/scan` steps 3–4, then `/e/<id>?lang=kk` |
| 3.1 Duplicate warning | Perceptual hash (dHash via OpenCV.js) of the new photo against every catalogue photo: "похоже на уже оцифрованный экспонат «Хильвет»" | `/scan`: photograph a demo exhibit's photo on a screen |
| 3.1 Works without keys | No `OPENAI_API_KEY` → each AI step says which variable to set and that the fields can be filled by hand; publishing still works, and `/admin/new` needs no key | `/api/scan/extract` with an empty key |
| 3.1 Digital card + unique QR, automatically | Saving creates the card and an 8-char id; the QR label is generated and **decoded back** to check it works (falls back to a safer style if the decorative one fails) | `/admin/<id>` |
| 3.2 Card opens from QR, no app install, mobile | Server-rendered web page, mobile-first, KZ/RU/EN switch with fallback notice, sources and photo licence | `/e/yasawi-mausoleum` |
| 3.3 Engaging story from museum data | TODO | TODO |
| 3.3 Follow-up questions | TODO | TODO |
| 3.3 Kazakh and Russian | Interface and texts in kk/ru/en; demo texts are original kk/ru/en Wikipedia articles, not translations | `/e/<id>?lang=kk` |
| 3.3 Never invents facts | TODO | TODO |
| 3.4 Voice narration | TODO | TODO |
| 3.4 Interactive quiz | TODO | TODO |
| 3.4 3D visualization | TODO | TODO |
| 3.4 Story adapted to age | TODO | TODO |
| Extra: gesture navigation | Touchless kiosk for a wall screen. MediaPipe hand tracking runs in the browser; video never leaves the device. The hand moves a visionOS-style cursor. **Pinch** thumb and index to click. **Pinch and drag** spins the 3D cover-flow gallery (it keeps the release speed) or scrolls the story. Shortcuts: **wave an open palm** ← → for next/previous, **hold a fist** for all exhibits, **hold ✌️** to switch kk → ru → en; or point ☝️ and rest 1.5 s on a button. An attract screen invites passers-by; raising a hand wakes the kiosk, and after 45 s without a visitor it returns to the attract screen. Spring animations and a shared-element card → exhibit transition, with reduced motion respected. A Dynamic-Island-style status pill and a context hint dock show what the hand is doing. Without a camera (or if access is denied) it says why and works with keyboard and mouse: ← → , Enter, Esc, L, or drag/scroll the gallery | `/kiosk` on a laptop with a webcam (Chrome/Edge; the camera needs localhost or HTTPS) |
| Extra: journey through time | From an exhibit on the kiosk, **"Journey through time"** opens a full-screen, immersive walk through the site's history. Each era shows real photos of the place as it was then: the Turkestan Album of 1871–1872, an 1877 photo, an 1879 engraving and today. **Pinch and drag** the timeline to travel in time; the year rolls like an odometer, and old eras get film grain. **Wave a palm** ← → to change era. **Pinch a glowing point** on the photo to step inside (exterior → portal → hall); a fist steps back. The scene tilts gently with the hand (parallax). Every photo is from Wikimedia Commons under a free licence, with author, licence and date shown and pulled from the Commons API, not typed by hand. Captions are written by AI only from the cited Commons pages and Wikipedia articles (each era lists its sources), and the screen labels them as AI-written. Keyboard: J opens it, ← → change era, Esc goes back | `/kiosk` → open an exhibit → **Journey through time** (all 5 demo sites) |
| Extra: touch mode (phones) | A **Gestures ⇄ Touch** toggle in the kiosk's top bar (or key G). Touch mode switches the camera off completely and the kiosk works by taps and swipes: swipe the gallery, tap a card, swipe ← → between exhibits and eras, tap a year or a glowing point in the journey. On a phone it starts in touch mode by itself, so the page never asks for camera access. The choice is remembered on the device; `?input=touch` or `?input=gestures` in the URL forces a mode | `/kiosk` on a phone, or `/kiosk?input=touch` on a laptop |

## Demo data

Five objects of the Azret Sultan museum-reserve (Turkestan): the Khoja Ahmed Yasawi mausoleum, the underground Khilvet mosque, the Rabia Sultan Begim and Gauhar Ana mausoleums, and the Eastern bath. Texts come from Kazakh, Russian and English Wikipedia (CC BY-SA) and photos from Wikimedia Commons, with the author and licence shown on each card. `scripts/build-demo-data.mjs` rebuilds them; the organizers' exhibits replace them through `/admin/new`.

## Project structure

Pages and API routes are in `src/app`, React components in `src/components/<feature>`, and domain logic in `src/lib/<domain>` with a test next to every module. Demo data is in `data/exhibits`; runtime data (SQLite database, uploads) is in `storage/`. The full map and coding rules for contributors and coding agents are in [AGENTS.md](AGENTS.md).

## How we used Claude Code

See [docs/CLAUDE_CODE_LOG.md](docs/CLAUDE_CODE_LOG.md).
