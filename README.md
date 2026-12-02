# AI Museum — Bring History to Life

Prototype for the Astana Innovations case: digitize any exhibit from a phone, get a Kazakh-styled QR code automatically, and let visitors hear the exhibit's story from an AI guide that never invents facts. Kazakh, Russian, English.

**Live demo (open it on a phone):** https://azhensio-hackathonaza.gitlabapp.alem.ai. Start with the card of the Khoja Ahmed Yasawi mausoleum: `/e/yasawi-mausoleum`. Listen, ask the guide a question, then ask something the museum texts don't cover (a ticket price, for example) and see it refuse.

Brief: [docs/BRIEF.md](docs/BRIEF.md) · plan: [docs/PLAN.md](docs/PLAN.md) · how Claude Code was used and corrected: [docs/CLAUDE_CODE_LOG.md](docs/CLAUDE_CODE_LOG.md).

## Run it

Requirements: Node.js 22.13+ (tested on Node 24).

```bash
npm install
cp .env.example .env      # then fill in the keys
npm run check-keys        # verifies every API key and lists available models
npm run eval              # AI guide honesty eval against a running server (needs OPENAI_API_KEY)
npm run dev               # http://localhost:3000 (the demo exhibits load automatically on first start)
```

Check that everything works:

```bash
npm test                  # ~685 unit tests, a few seconds, no API keys needed
npm run verify            # lint + typecheck + tests
```

`npm run reset` deletes `storage/` (database + uploads) so the demo data reloads on the next start.

| Page | What it is |
|---|---|
| `/` | Visitor home: cover-flow of the collection (swipe, arrows), a 3-step onboarding on the first visit (re-open with "?"), one Gestures ⇄ Touch toggle shared with the kiosk. Kazakh / Russian / English |
| `/e/<id>` | Exhibit card that the QR code opens |
| `/admin` | Curator: list of exhibits, languages present, QR per exhibit |
| `/scan` | Curator, from a phone: "exhibit in 60 seconds" wizard (photo check → inventory card scan → review → translation → publish) |
| `/admin/new` | Curator: digitize an exhibit (photo + name + description, optional LiDAR 3D scan) |
| `/admin/<id>` | Printable Kazakh-styled QR label, verified by decoding |
| `/kiosk` | Touchless kiosk for a big screen with a webcam: hand gestures, air cursor, KZ/RU/EN. "Listen" plays the same ElevenLabs narration as the card (exhibits with ready audio). Deep link into an exhibit's journey through time: `/kiosk?exhibit=yasawi-mausoleum&view=journey` |
| `/live/abylai-khan` | Live portrait: drag to uncover an AI reconstruction under the painting (3D parallax from a depth map) |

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
| 3.3 Engaging story from museum data | **AI guide** on every card: the "Спросите гида / Гидтен сұраңыз / Ask the guide" bar under the docked player opens a chat sheet. "Расскажи историю / Әңгімелеп бер / Tell the story" asks OpenAI (strict JSON schema) for a 4–6 sentence story built **only from this exhibit's text**, each sentence with a verbatim quote; a tappable "Источник / Дереккөз / Source" chip under every sentence shows the quote and jumps to it in the card's text | `/e/yasawi-mausoleum?lang=ru` → Спросите гида → Расскажи историю; `POST /api/guide {"exhibit":"yasawi-mausoleum","lang":"kk","mode":"story"}` |
| 3.3 Follow-up questions | Free-text questions plus suggested chips in kk/ru/en; the last 6 turns go to the model as context only (never as a source of facts). Input is validated: empty or >500-character question, unknown language/mode/age → 400 with the field, unknown exhibit → 404, no `OPENAI_API_KEY` → 503 naming the variable | Same sheet: type "Кто приказал построить мавзолей?" or tap a chip; `POST /api/guide {"exhibit":"yasawi-mausoleum","lang":"ru","mode":"ask","question":"…"}` |
| 3.3 Kazakh and Russian | Interface and texts in kk/ru/en; demo texts are original kk/ru/en Wikipedia articles, not translations | `/e/<id>?lang=kk` |
| 3.3 Never invents facts | Three gates in code, not just in the prompt: `verifyClaims` drops every sentence whose quote is not verbatim in the exhibit's text; a sentence may not contain a number its quote lacks; in the source's language it may not contain a name its quote lacks (caught a child story gluing Arystanbab onto a quote about Yasawi). Unchecked machine translations are never used as a source. If nothing survives or the text does not answer, the guide says "В материалах музея об этом ничего не сказано / Мұражай материалдарында бұл туралы мәлімет жоқ". **`npm run eval`** asks a running server 11 tricky questions (facts in the text in ru/kk, facts not in it, false premises "built by Genghis Khan" / "built in 1850", a prompt injection, off-topic questions, a child story in Kazakh), re-checks every quote against `exhibit.json` and prints PASS/FAIL: 11/11 on the last run. A quote may skip words with "…" only if every fragment is verbatim and they come from one passage; the model runs at temperature 0 | `npm run build && npm start`, then `npm run eval` (or `npm run eval -- http://localhost:3007`); in the sheet ask "Сколько стоит билет?" |
| 3.4 Voice narration | **ElevenLabs `eleven_v3` reads the card aloud in Kazakh** (browsers have no Kazakh voice) and Russian/English. Listen (hero chip, docked player, karaoke sheet) plays `/api/tts?exhibit=<id>&lang=<kk\|ru\|en>`: the description capped at ~1500 characters on a sentence boundary (credits), native narrator per language (kk Adi, ru Stanislav, en George; `ELEVENLABS_VOICE_ID` overrides). Audio is cached in `storage/uploads/<id>/audio/<sha1>.mp3`; demo narration is committed in `data/audio/<id>/<lang>.mp3` and served first, so it plays **without a key or credits**. Karaoke highlight follows the audio (timing by each sentence's share of characters); seek, speed and pause work. No key, no credits or an error → 503 with the reason (`missingEnv`) and the card falls back to the browser voice | `/e/yasawi-mausoleum?lang=kk` → Тыңдау (also `rabia-sultan-begim?lang=kk`, `yasawi-mausoleum?lang=ru`) |
| 3.4 Interactive quiz | "Проверь себя / Тексеріп көр / Quiz yourself" at the end of the story tab: 3 multiple-choice questions that OpenAI writes **only from this exhibit's museum text** in the visitor's language. Each question carries a verbatim quote; questions whose quote is not in the text are dropped by the same `verifyClaims` check the guide uses. One question at a time, instant right/wrong, then the source quote, score and retry. Cached in SQLite per exhibit + language + text hash, so a repeat opens instantly and an edited text gets a new quiz | `/e/yasawi-mausoleum` → story tab → scroll to the end; `GET /api/quiz?exhibit=yasawi-mausoleum&lang=ru` |
| 3.4 3D visualization | Rotatable 3D model in the card (`<model-viewer>`, loaded only in the browser): drag to rotate, auto-rotate, **AR** on phones (WebXR / Android Scene Viewer / iOS Quick Look). Demo model: a Saka-period iron dagger from Temirshi, Central Kazakhstan (Mikhail Antonov, CC BY 4.0), labelled as a reconstruction and **not** claimed to be an Issyk object. A curator can attach their own LiDAR GLB/USDZ in `/admin/new`. The 360° tab also embeds the Mir3d tour of the Azret Sultan complex behind a tap-to-load poster, so opening a card does not download it | `/e/golden-man` → 3D tab; `/e/yasawi-mausoleum` → 360° tab |
| 3.4 Story adapted to age | "Ребёнку / Взрослому" ("Балаға / Ересекке") toggle in the guide sheet changes the story's tone and vocabulary (`age: "child"\|"adult"`); the same quote gates apply, so a simpler story never adds facts | `/e/yasawi-mausoleum?lang=kk` → Гидтен сұраңыз → Балаға → Әңгімелеп бер |
| 3.4 AI-generated historical reconstructions | **Live portrait of Abylai Khan**: the painted portrait fills the screen; drag the cursor or a finger and a soft brush uncovers an AI reconstruction underneath, aligned to the painting (OpenAI `gpt-image-2` image edit, best of 3 tries by an edge-map alignment score: 0.95). A Depth Anything V2 depth map (computed locally) turns the image slightly with the mouse or the phone's tilt (Three.js). Labelled on screen "ИИ-реконструкция, не исторический документ" in kk/ru/en; the painting's credit says it was provided by the team and its author is unknown. The reveal heals after ~4 s idle; "Показать" reveals all; without WebGL a before/after slider; with reduced motion no parallax. Assets are committed; `scripts/make-live-portrait.mjs` rebuilds them | `/live/abylai-khan?lang=ru` |
| Extra: gesture navigation | Touchless kiosk for a wall screen. MediaPipe hand tracking runs in the browser; video never leaves the device. The hand moves a visionOS-style cursor. **Pinch** thumb and index to click. **Pinch and drag** spins the 3D cover-flow gallery (it keeps the release speed) or scrolls the story. Shortcuts: **wave an open palm** ← → for next/previous, **hold a fist** for all exhibits, **hold ✌️** to switch kk → ru → en; or point ☝️ and rest 1.5 s on a button. An attract screen invites passers-by; raising a hand wakes the kiosk, and after 45 s without a visitor it returns to the attract screen. Spring animations and a shared-element card → exhibit transition, with reduced motion respected. A Dynamic-Island-style status pill and a context hint dock show what the hand is doing. Without a camera (or if access is denied) it says why and works with keyboard and mouse: ← → , Enter, Esc, L, or drag/scroll the gallery | `/kiosk` on a laptop with a webcam (Chrome/Edge; the camera needs localhost or HTTPS) |
| Extra: journey through time | From an exhibit on the kiosk, **"Journey through time"** opens a full-screen, immersive walk through the site's history. Each era shows real photos of the place as it was then: the Turkestan Album of 1871–1872, an 1877 photo, an 1879 engraving and today. **Pinch and drag** the timeline to travel in time; the year rolls like an odometer, and old eras get film grain. **Wave a palm** ← → to change era. **Pinch a glowing point** on the photo to step inside (exterior → portal → hall); a fist steps back. The scene tilts gently with the hand (parallax). Every photo is from Wikimedia Commons under a free licence, with author, licence and date shown and pulled from the Commons API, not typed by hand. Captions are written by AI only from the cited Commons pages and Wikipedia articles (each era lists its sources), and the screen labels them as AI-written. Keyboard: J opens it, ← → change era, Esc goes back | `/kiosk` → open an exhibit → **Journey through time** (all 5 demo sites) |
| Extra: touch mode (phones) | A **Gestures ⇄ Touch** toggle in the kiosk's top bar (or key G). Touch mode switches the camera off completely and the kiosk works by taps and swipes: swipe the gallery, tap a card, swipe ← → between exhibits and eras, tap a year or a glowing point in the journey. On a phone it starts in touch mode by itself, so the page never asks for camera access. The choice is remembered on the device; `?input=touch` or `?input=gestures` in the URL forces a mode | `/kiosk` on a phone, or `/kiosk?input=touch` on a laptop |
| Extra: kiosk audio guide and chat | **Audio guide as a script, not a track.** The narrator speaks at each step of the visit and invites the next one. Opening an exhibit gives a short intro. **Story** plays the narration while the story sheet highlights and scrolls to the paragraph being read. Entering an era of the journey speaks the year, the era and the scene, then invites you to a glowing point ("Choose the glowing point “Main facade” to step closer") or to the next era; walking in continues the script. A new place cuts the old line off. Lines come only from museum data (exhibit texts and sourced journey captions) plus fixed invitations. ElevenLabs voices are cached and pre-generated into `data/narration` by `npm run warm-narration`; without them the guide runs silently on live subtitles. Apple-Music-style mini player, kk/ru/en. **Ask the guide**: a chat sheet on every exhibit and journey (key Q). It uses the verified guide (`/api/guide`), so every sentence opens its quote from the museum text; suggested questions work by pinch in gesture mode | `/kiosk` → open an exhibit → **Story** / **Journey through time** / **Ask the guide** |

## Demo data

Five objects of the Azret Sultan museum-reserve (Turkestan): the Khoja Ahmed Yasawi mausoleum, the underground Khilvet mosque, the Rabia Sultan Begim and Gauhar Ana mausoleums, and the Eastern bath. Texts come from Kazakh, Russian and English Wikipedia (CC BY-SA) and photos from Wikimedia Commons, with the author and licence shown on each card. `scripts/build-demo-data.mjs` rebuilds them; the organizers' exhibits replace them through `/admin/new`.

## Project structure

Pages and API routes are in `src/app`, React components in `src/components/<feature>`, and domain logic in `src/lib/<domain>` with a test next to every module. Demo data is in `data/exhibits`; runtime data (SQLite database, uploads) is in `storage/`. The full map and coding rules for contributors and coding agents are in [AGENTS.md](AGENTS.md).

## How we used Claude Code

See [docs/CLAUDE_CODE_LOG.md](docs/CLAUDE_CODE_LOG.md).
