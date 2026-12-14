<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AI Museum — guide for coding agents

Hackathon prototype for the case "AI Museum — Bring History to Life" (5 hours). The jury runs the project **from README alone, without the team**, so everything must work from a clean clone.

Read before starting work:
- [docs/BRIEF.md](docs/BRIEF.md): the brief (KZ/RU/EN) with requirements 3.1–3.4 and the scoring table.
- [docs/PLAN.md](docs/PLAN.md): what we build, priorities (MUST/SHOULD/COULD), timeline and cut order.

## Commands

| Command | What it does |
|---|---|
| `npm install` | install dependencies (Node 22.13+, no native builds) |
| `npm run dev` | dev server on http://localhost:3000; demo exhibits load into an empty database |
| `npm test` | unit tests (Vitest), ~1 s, no API keys needed |
| `npm run test:watch` | tests in watch mode |
| `npm run typecheck` | generate Next route types, then `tsc` |
| `npm run lint` | ESLint |
| `npm run verify` | lint + typecheck + tests. **Must pass before every commit** |
| `npm run reset` | delete `storage/` (database + uploads); demo data reloads on next start |
| `npm run check-keys` | check API keys in `.env` and list available models |
| `npm run eval` | AI guide honesty eval: 11 tricky questions against a running server (`npm run eval -- <base url>`), PASS/FAIL, exit 1 on failure |

## Repository map

```
AGENTS.md                     this guide (all agents); CLAUDE.md imports it
README.md                     for the jury: run steps, pages, brief → feature table
docs/
  BRIEF.md                    the brief
  PLAN.md                     plan, priorities, timeline
  CLAUDE_CODE_LOG.md          Claude Code contributions and corrections (scored, 20 pts)
  UI_VISION.md                visitor UX analysis and redesign options (branch ui-fix/visitor-experience)
  demo/                       demo video (mp4, under 10 MB) and its poster, shown in README
  ui/current/                 screenshots of the UI the analysis refers to
data/exhibits/<id>/           demo exhibits: exhibit.json + photo. Format: data/exhibits/README.md
data/audio/<id>/<lang>.mp3    committed ElevenLabs narration for demo exhibits, served by /api/tts before the cache
data/journeys/<id>.json       journey through time per exhibit (eras, scenes, hotspots, captions kk/ru/en + sources)
public/journeys/<id>/         its photos from Wikimedia Commons (free licences), downloaded by scripts/build-journeys.mjs
scripts/
  build-demo-data.mjs         one-time builder of data/exhibits from Wikipedia/Commons
  check-keys.mjs              API key check
  eval.mjs                    AI guide honesty eval (facts in/not in the text, false premises, injection, kk) against /api/guide
  build-journeys.mjs          downloads journey photos (Commons or Openverse) and fills author/licence/date/source from their APIs
  warm-narration.mjs          pre-generates the audio guide with ElevenLabs into data/narration + data/audio (needs npm run dev)
  pregen-tts.mjs              one-time: narration for the Azret Sultan exhibits → data/audio (needs a running dev server + key)
  make-live-portrait.mjs      one-time builder of public/live/<id>: OpenAI image edit → reconstruction, local depth map
public/live/<id>/             live portrait assets (committed): portrait.png (team, author unknown), reconstruction.webp (AI), depth.png
public/landing/yasawi.jpg     landing demo photo (Petar Milošević, CC BY-SA 3.0; copy of the exhibit photo)
storage/                      runtime data, gitignored: museum.db, uploads/<exhibit id>/…

src/app/                      routes only: parse input, call src/lib, render. No SQL or business rules here
  page.tsx                    /            visitor home in the kiosk look: cover-flow stage (kiosk Gallery), scan QR + how it works, more to explore (live portrait, journey, kiosk, curators), passport
  e/[id]/page.tsx             /e/<id>      visitor card opened by the QR code (brief 3.2), kiosk look: blurred photo ambient, glass panels, Listen / Ask / Quiz
  admin/page.tsx              /admin       curator list
  admin/new/page.tsx          /admin/new   digitization form (brief 3.1)
  admin/[id]/page.tsx         /admin/<id>  printable QR label (brief 3.1)
  api/exhibits/route.ts       GET list, POST create (multipart form)
  api/exhibits/[id]/route.ts  GET one, DELETE
  api/tts/route.ts            GET ?exhibit&lang[&check=1] → MP3 narration (Range support for iOS); 503 + missingEnv → browser voice
  api/kiosk/narration/route.ts   GET ?id&lang[&check=1] → MP3 of one audio-guide line rebuilt from museum data (never client text)
  api/kiosk/narration/manifest/  GET → every line of the published exhibits, for npm run warm-narration
  api/quiz/route.ts           GET ?exhibit&lang → 3 verified quiz questions (cached); 503 + missingEnv without a key
  api/guide/route.ts          POST {exhibit, lang, mode: story|ask, age?, question?, history?} → verified claims or the not-in-data refusal
  media/[...path]/route.ts    serves storage/uploads safely
  kiosk/page.tsx              /kiosk       touchless gesture kiosk for a big screen (extra)
  live/[id]/page.tsx          /live/<id>   live portrait: drag to reveal an AI reconstruction under a painting (brief 3.4)
  scan/page.tsx               /scan        phone wizard "exhibit in 60 seconds" (brief 3.1, PLAN 4.1)
  api/scan/extract/route.ts   POST card image → verbatim transcript + fields backed by snippets
  api/scan/suggest/route.ts   POST exhibit photo → AI keywords (suggestions only)
  api/scan/translate/route.ts POST text → the other two of kk/ru/en (machine_translation)
  api/scan/publish/route.ts   POST wizard result → exhibit + photo + card scan
  api/scan/opencv/route.ts    GET OpenCV.js from node_modules, loaded lazily by the wizard

src/components/               React components grouped by feature; "use client" where interactive
  admin/                      NewExhibitForm, DeleteExhibitButton
  exhibit/                    visitor card pieces: ExpandableText, ExhibitTabs (Тарихы/360°/Мәліметтер),
                              ListenChip (hero) + ExhibitDock (docked mini player; children = guide bar),
                              read-aloud-store (shared browser read-aloud state)
  i18n/                       LangSwitcher
  quiz/                       ExhibitQuiz: one question at a time, feedback, source quote, score
  guide/                      GuideBar: ask bar under the docked player + chat sheet (story, chips, child/adult, Source quote toggle)
  media/                      ExhibitMedia (3D + tour for the card), ModelViewer (<model-viewer>, lazy, AR), TourEmbed (tap-to-load iframe), model-credits
  qr/                         KazakhQrLabel (styled QR, decoded back with jsQR to verify)
  kiosk/                      Kiosk (orchestrator: hand → cursor/pinch/gestures → reducer), useHandTracking (webcam + MediaPipe loop),
                              AttractScreen, Gallery (3D cover flow), ExhibitScene (hero + story sheet), KioskChrome (TopBar, HudPill,
                              GestureDock, CameraBadge), HandCursor, kiosk-ui.ts (shared springs, glass styles, component contracts), KioskListen (ElevenLabs narration button, only when the audio is ready)
  live/                       LivePortrait (WebGL reveal + parallax, slider fallback), portrait-scene (Three.js, lazy),
                              RevealSlider, CroppedPainting, SpinningText (Magic UI via 21st.dev, MIT)
  kiosk/journey/              JourneyScene (immersive journey through time: eras, walk-in hotspots, parallax), TimeDial + YearCounter
  kiosk/narration/            useNarrator (plays the audio-guide script: ElevenLabs clips, autoplay unlock, timed subtitles), NarrationPill, Subtitles
  kiosk/chat/                 ChatSheet: "ask the guide" in the kiosk (POST /api/guide, quotes on tap, chips for gesture mode)
  scan/                       ScanWizard + PhotoStep, CardStep, ReviewStep, TranslateStep, ui (shared bits)
  visitor/                    kiosk-look visitor chrome: HomeGallery (kiosk Gallery on the home page), GestureToggle (the kiosk's
                              InputToggle + status; lazy GestureLayer = camera + HandPointer + HandCursor, pinch = click, pinch-drag =
                              scroll / cover flow), gesture-store + gesture-bus, Onboarding (3 steps, "?"), CardActions (Ask / Quiz, card hint)
  landing/                    HeroDemo: animated phone demo for the landing page (QR → card → Listen → guide answer),
                              hero-demo-copy (kk/ru/en strings, answers tested verbatim against exhibit.json), REHEARSAL.md
  stageshow/                  vendored stageshow kit (MIT, see its LICENSE/NOTICE), used by landing/; lint-ignored

src/lib/                      domain logic, no React; every module has a *.test.ts next to it
  result.ts                   Result<T, E> for expected failures
  errors.ts                   InputError(field, message) → HTTP 400
  config/env.ts               the ONLY place that reads process.env; errors name the variable
  config/paths.ts             storage/, uploads/, data/ locations (STORAGE_DIR override)
  db/client.ts                openDatabase(file) — pass ":memory:" in tests
  db/app-db.ts                getDb(): shared app db, migrated and auto-seeded. Routes only
  db/migrations.ts            schema history, append-only (PRAGMA user_version)
  db/transaction.ts           withTransaction()
  exhibits/types.ts           Exhibit, ExhibitText, TextOrigin, NewExhibit
  exhibits/repository.ts      getExhibit, listExhibits, createExhibit, deleteExhibit (db is the first argument)
  exhibits/input.ts           validation of the curator form fields
  exhibits/view.ts            textFor (language fallback), eraFor, displayName, tourUrl
  exhibits/seed.ts            validated loading of data/exhibits
  exhibits/id.ts              8-char readable ids for QR URLs
  storage/image-type.ts       photo and 3D-scan validation by magic bytes
  storage/files.ts            writeUpload, resolveUploadPath (traversal guard), removeExhibitUploads
  storage/uploads.ts          savePhoto, saveModel from form File objects
  storage/media.ts            /media URLs and content types (client-safe)
  qr/exhibit-url.ts           <base>/e/<id> (pure)
  qr/public-base-url.ts       PUBLIC_BASE_URL or the request host
  guide/verify-claims.ts      anti-hallucination gate: each claim needs a verbatim quote from the source
  guide/messages.ts           "not in the museum's data", unavailable, not configured, in kk/ru/en
  guide/prompt.ts             guide system/user prompts, strict JSON schema (claims with quotes + notInSource), age styles
  guide/answer.ts             parse model JSON → verifyClaims (also "…"-elided quotes) + number/name checks → answer or refusal; source text choice
  guide/request.ts            POST /api/guide body validation (zod); guide/http.ts: errors → 503 missingEnv / 502
  guide/chat.ts               OpenAI strict-JSON call at temperature 0 for the guide (server-only)
  quiz/quiz.ts                prompt, parsing, quote check, retry, seeded option shuffle (the model always puts the answer first)
  quiz/cache.ts               quiz_cache table: key = exhibit + lang + text hash; quiz/get-quiz.ts: cache → generate (deduped) → save
  quiz/http.ts                quiz errors → readable responses
  ai/openai.ts                OpenAI client factory and model name
  voice/narration.ts          narration cap (~1500 chars at a sentence), tts URL/query, audio ↔ cue timing (client-safe)
  voice/elevenlabs.ts         voice/model per language (env overrides), synthesize() with injectable fetch
  voice/cache.ts              sha1 cache key, uploads/<id>/audio/<hash>.mp3, committed data/audio lookup
  voice/narrate.ts            committed → cache → ElevenLabs (deduped in flight) → saved; check mode spends no credits
  voice/range.ts              HTTP Range parsing and 206 responses for audio
  i18n/locales.ts             LANGS (kk/ru/en), Lang, pickLang, parseLang
  i18n/dictionary.ts          UI strings t(key, lang), LANG_NAME
  ui/onboarding.ts            first-visit onboarding + card hint state (pure reducer, localStorage keys)
  ui/gesture-toggle.ts        visitor gesture on/off reducer; shares `kiosk.input` ("gestures" | "touch") with the kiosk
  gestures/interpreter.ts     MediaPipe frames → swipe / hold / air-pointer events (debounce, flicker tolerance)
  gestures/dwell.ts           dwell-to-click timer for the air cursor
  gestures/hand-pointer.ts    visionOS-style hover + pinch: cursor from thumb/index midpoint, pinch tap / drag / release velocity
  gestures/one-euro.ts        One Euro filter: jitter-free cursor that still follows fast moves
  gestures/carousel.ts        cover-flow math: ring offsets, nearest index, fling target
  gestures/kiosk-state.ts     kiosk reducer (attract → overview → exhibit, goto/wake/sleep); gesture and key → action mapping
  gestures/recognizer.ts      lazy MediaPipe GestureRecognizer (GPU → CPU fallback), pinned wasm/model URLs
  gestures/draw.ts            hand skeleton on the camera preview
  gestures/labels.ts          kiosk UI strings kk/ru/en (kept out of the shared dict to avoid merge conflicts)
  live/portraits.ts           live portrait data (names, crop, credits); era only when a museum text states it
  live/brush.ts               reveal mask math: mask size, uv → mask px, stroke stamps, fall-off, heal timing
  live/parallax.ts            pointer/gyro → eased tilt; live/fallback.ts: WebGL detection, reduced motion → render mode
  journey/schema.ts           journey through time: eras → scenes → hotspots (zod), credits filled from Commons
  journey/load.ts             loadJourneys(): validates data/journeys/*.json, requires every photo on disk
  journey/timeline.ts         timeline scrub / fling across eras, year labels (c. 1910, BC)
  narration/script.ts         audio-guide SCRIPT: lines per moment (exhibit, story, era, scene) + invitations; segmentById, allSegments
  narration/audio.ts          segment audio: committed data/narration → cache → ElevenLabs (≤2 parallel, 429 retried)
  narration/player.ts         player queue, run tokens, engine choice, reading-time captions (pure)
  narration/url.ts            /api/kiosk/narration URL and query parsing (client-safe)
  kiosk-chat/thread.ts        kiosk chat thread reducer, API history, remaining question chips
  cv/quality.ts               sharpness/exposure thresholds → "переснимите: размыто / темно / пересвет"
  cv/quad.ts                  card corner ordering, warp size, plausibility (pure)
  cv/phash.ts                 dHash + Hamming distance for the duplicate warning (pure)
  cv/opencv-ops.ts            OpenCV.js ops (cv passed in): Laplacian, card contour → warp → adaptive threshold, 9×8 thumb.
                              Tested against the real WASM build in Node
  cv/load-opencv.ts           lazy browser loader for /api/scan/opencv; cv/browser-image.ts: File/URL ↔ RGBA ↔ Blob
  scan/json-chat.ts           JsonChat seam (prompt + image → JSON text) so tests stub the model
  scan/providers.ts           OpenAI strict JSON schema; NVIDIA VL fallback for reading cards (server-only)
  scan/extraction.ts          card fields; each field's snippet must be in the model's transcript, else dropped
  scan/suggest.ts             photo → object type / material / tags (never facts until the curator accepts)
  scan/translate.ts           kk/ru/en translation with a fixed target set
  scan/compose.ts             reviewed fields → the description the guide reads (client-safe)
  scan/publish.ts             validation of the final form → NewExhibit (curator text + labelled translations)
  scan/http.ts                image → data URL, errors → readable responses (names the missing env var)

src/test/
  helpers.ts                  createTestDb, useTempDir, FAKE_FILES, newExhibit, curatorForm
  server-only.ts              stub so server modules can be tested
```

### Who owns what (one branch per area; touch only your area)

| Area | Branch | Files |
|---|---|---|
| Core: storage, card, admin, QR | `main` (done) | `src/lib/{db,exhibits,storage,qr,config,i18n}/**`, `src/app/{e,admin,api/exhibits,media}/**`, `src/components/{admin,exhibit,qr,i18n}/**` |
| Digitization from phone + OpenCV | `feat/scan` | `src/app/scan/**`, `src/app/api/scan/**`, `src/lib/cv/**`, `src/lib/scan/**`, `src/components/scan/**` |
| Gesture kiosk (MediaPipe) + journey through time | `feat/kiosk*` | `src/app/kiosk/**`, `src/lib/gestures/**`, `src/lib/journey/**`, `src/components/kiosk/**`, `data/journeys/**`, `public/journeys/**`, `scripts/build-journeys.mjs` |
| AI guide: story, chat, quote check, eval, age | `feat/guide` | `src/lib/guide/**`, `src/lib/ai/**`, `src/app/api/guide/**`, `src/components/guide/**`, `scripts/eval.mjs` |
| Voice: ElevenLabs narration + cache, voice questions | `feat/voice` | `src/lib/voice/**`, `src/app/api/tts/**`, `src/app/api/stt/**`, `src/components/voice/**` |
| 3D/AR viewer, 360° embed, quiz | `feat/media` | `src/lib/quiz/**`, `src/components/media/**`, `src/components/quiz/**`, `src/app/api/quiz/**` |
| Live portrait (AI reconstruction reveal) | `feat/live-portrait` | `src/lib/live/**`, `src/components/live/**`, `src/app/live/**`, `public/live/**`, `scripts/make-live-portrait.mjs` |

Every answer of the guide goes through `verifyClaims` (`src/lib/guide/verify-claims.ts`).

**Shared files: append only, keep edits minimal, expect to rebase**
- `src/app/e/[id]/page.tsx` (card): replace only your own `slot:` marker line; do not restyle the page. Since the Mobbin redesign (variation A: Mindtrip, DailyArt) the slots live here: `slot:quiz` at the end of the Тарихы tab; `slot:media` in the 360° tab (3D viewer + embedded tour); `slot:guide` inside `<ExhibitDock>` as its children (the question bar under the mini player, opening the chat as a sheet); `slot:voice` above `<ExhibitDock>`: the voice feature swaps the read-aloud engine in `src/components/exhibit/read-aloud-store.ts` (`readAloud.toggle/load/stop`, `useReadAloud`) for ElevenLabs audio, so the hero Listen chip and the docked player keep working unchanged.
- `src/lib/i18n/dictionary.ts`: add new keys at the end of `dict`; never rename existing keys.
- `src/lib/db/migrations.ts`: schema changes only as a new entry at the end of `MIGRATIONS`; never edit, drop or rename.
- `package.json`: add deps with `npm i <pkg>`; on a lockfile conflict take `main`'s version and re-run `npm i`.
- `README.md` (fill your rows of the brief table), `docs/CLAUDE_CODE_LOG.md` (append rows at the end), `AGENTS.md` (update the map when you add a folder).

### Paths moved on 2026-12-02 (for branches started earlier)

| Old | New |
|---|---|
| `src/lib/db.ts` | `src/lib/db/app-db.ts` (`getDb`), `src/lib/db/migrations.ts` (schema), `src/lib/exhibits/repository.ts` (queries take `db` first: `getExhibit(getDb(), id)`), `src/lib/exhibits/types.ts`, `src/lib/exhibits/seed.ts`, `src/lib/exhibits/id.ts` |
| `src/lib/i18n.ts` | `src/lib/i18n/locales.ts` (`LANGS`, `Lang`, `isLang`, `pickLang`), `src/lib/i18n/dictionary.ts` (`t`, `LANG_NAME`) |
| `src/lib/uploads.ts` | `src/lib/storage/uploads.ts` (`savePhoto`, `saveModel`), `src/lib/storage/media.ts` (MIME), `src/lib/errors.ts` (`InputError`) |
| `src/lib/exhibit-view.ts` | `src/lib/exhibits/view.ts`, `mediaUrl` → `src/lib/storage/media.ts` |
| `src/lib/base-url.ts` | `src/lib/qr/public-base-url.ts`, `src/lib/qr/exhibit-url.ts` (`exhibitUrl(id, base)`) |
| `src/components/X.tsx` | `src/components/{admin,exhibit,i18n,qr}/X.tsx` |
| `PLAN.md`, `CLAUDE_CODE_LOG.md` | `docs/` |

## Architecture rules

1. **Layers.** `app/` → `components/` → `lib/`. `lib/` never imports from `app/` or `components/` and contains no React.
2. **Thin routes.** A page or route handler parses input, calls `lib/`, and renders or returns the result. Validation rules, SQL and prompts live in `lib/`.
3. **Pass dependencies in.** Repository functions take `db` first; env readers take an optional `env`; upload helpers take an optional `uploadsDir`. Only routes call `getDb()`. This keeps `lib/` testable without mocks.
4. **Imports** use the `@/` alias, never `../../`.
5. **Errors.** Pure validators return `Result` (`parseNewExhibitFields`, `validatePhoto`). I/O helpers called from routes throw `InputError` for bad input. Routes return `{ error: { field, message } }` with 400, 404 for unknown ids, 500 with a generic message (and `console.error` the cause).
6. **Environment.** Read variables only through `src/lib/config/env.ts`; a missing key raises `MissingEnvError` that names the variable. No silent fallback to fake data.
7. **Database.** Change the schema only by **appending** to `MIGRATIONS`; never edit a shipped entry. Texts per language live in `exhibit_texts`.
8. **Files.** Write uploads only through `src/lib/storage/files.ts`; read them only through `resolveUploadPath`. Each exhibit's files sit in `uploads/<id>/`.
9. **Server vs client.** Modules that touch the filesystem, the database or secrets start with `import "server-only"` or are only imported by server code. Browser-only libraries (OpenCV.js, MediaPipe, qr-code-styling, `<model-viewer>`) are loaded lazily inside `"use client"` components.

## Code style

- `src/lib` files are `kebab-case.ts`; React components are `PascalCase.tsx`. Named exports, except where Next.js requires a default export.
- TypeScript strict, no `any`. Derive types from zod schemas or `types.ts` instead of duplicating them.
- One module, one job. Small pure functions; side effects (db, files, network) at the edges.
- Comments explain *why* or a non-obvious rule; skip comments that restate the code.
- Visitor-facing strings go into `src/lib/i18n/dictionary.ts` in kk, ru and en. Curator screens are in Russian.

## Non-negotiable product rules

1. **The guide never invents facts.** Every factual sentence carries a verbatim quote from the exhibit's description; `verifyClaims` drops unsupported claims; if nothing is supported, answer with `NOT_IN_MUSEUM_DATA`.
2. Machine translations and AI suggestions are labelled (`origin`, `verified`) and are not a source for quote checks.
3. Kazakh, Russian and English in the visitor UI.
4. No stubs and no fake data paths.
5. Validate every input (file type and size, empty fields) with a readable message.
6. Visitor pages are mobile-first and need no app install.
7. Secrets only in `.env`; never log key values.

## Tests

- **Every feature ships with tests.** `name.test.ts` next to `name.ts`; Vitest runs `src/**/*.test.ts` and `scripts/**/*.test.ts`.
- Use `src/test/helpers.ts`: `createTestDb()` (in-memory, migrated), `useTempDir()` (auto-cleaned), `FAKE_FILES` (minimal JPEG/PNG/WebP/GLB/zip bytes), `newExhibit()`, `curatorForm()`.
- Unit tests make **no network calls**. Code that calls OpenAI or ElevenLabs takes the client as a parameter; tests pass a stub with a fixed response.
- Cover each invalid-input branch with its message, plus edge cases: empty, too long, unknown id, Kazakh text, path traversal.
- `src/lib/exhibits/seed.test.ts` loads the real `data/exhibits`: if you change the data or the schema, it must stay green.
- When every test passes on the first run, break the code on purpose once and check that a test fails.

## Workflow (several people + several agent sessions on one repo)

The app lives at the repo root. Keep the layout in the map above; new code goes into the folders of your area.

**Git**
1. Never commit straight to `main`. Work on your own branch: `feat/<area>` (e.g. `feat/guide`).
2. Before you start and before you merge: `git fetch origin && git rebase origin/main`.
3. Merge into `main` only when `npm run verify` and `npm run build` pass: `git checkout main && git pull --ff-only && git merge --no-ff feat/<area> && git push`. If the push is rejected, pull and repeat; never `push --force` to `main`.
4. Small, frequent merges (every ~45 min) beat one big merge at the end.
5. Never commit `.env`, `storage/`, `node_modules/` or API keys.

**Each change**
1. Find the item in `docs/PLAN.md` and the brief item it serves.
2. Write the logic and its tests in your `src/lib/<area>/`, then the thin route and components.
3. `npm run verify` must pass. For UI work, also open the page at mobile width (375 px).
4. Update the brief → feature table in `README.md` (what it is, where the jury checks it).
5. Claude Code sessions: add a row to `docs/CLAUDE_CODE_LOG.md` for notable work and for every place where its output was checked and corrected.
6. When you add a folder, module or command, update the repository map in the same commit.

**Env:** OpenAI model ids are not the ones you remember: run `npm run check-keys` and use what it lists. ElevenLabs: `eleven_v3` + `language_code: "kk"` speaks Kazakh (verified); the key is TTS-only, so `/v1/user` and `/v1/models` return 401 by design.
