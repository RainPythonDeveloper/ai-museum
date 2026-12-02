@AGENTS.md

# AI Museum — project rules

Hackathon prototype (Astana Innovations case "AI Museum — Bring History to Life", 5 h).
The jury runs the project from README alone, without the team: everything must work from a clean clone.

## Stack
- Next.js 16 (App Router, `src/`), TypeScript, Tailwind 4. Read `node_modules/next/dist/docs/` before using Next APIs.
- Storage: built-in `node:sqlite` (no native deps) in `storage/museum.db`, uploads in `storage/uploads/`. Seed data in `data/exhibits/`.
- AI: OpenAI (guide, translation, card extraction, speech-to-text), ElevenLabs (narration, cached mp3), NVIDIA build (optional vision/3D).
- Computer vision in the browser: OpenCV.js (`@techstark/opencv-js`) for document scan / blur check / QR verification; MediaPipe Tasks Vision for gestures.
- 3D: `<model-viewer>` (GLB on web, USDZ for iOS Quick Look AR). LiDAR scans come from Scaniverse / Reality Composer exports.

## Non-negotiable rules
1. **The guide never invents facts.** Every factual sentence must carry a verbatim quote from the exhibit's museum text; the server checks each quote exists in the source and drops unsupported claims. If the answer is not in the data, say so.
2. AI-generated content (reconstructions, suggested tags) is always labelled as AI and never becomes a fact without curator approval.
3. Kazakh (kk), Russian (ru), English (en) everywhere in the visitor UI.
4. No stubs and no fake data paths: if a key is missing, show a clear error that names the env var.
5. Validate all inputs (file type/size, empty fields) and return readable errors.
6. Visitor pages are mobile-first and need no app install.
7. Secrets only in `.env`; never log key values.

## Commands
- `npm run dev` — dev server
- `npm run check-keys` — verify API keys and list available models
- `npm run seed` — load the 5 demo exhibits

## Team workflow (several people + several Claude sessions on one repo)
The app lives at the **repo root** (no subfolder). Do not move, rename or restructure existing folders.

**Git rules**
1. Never commit straight to `main`. Work on your own branch: `feat/<area>` (e.g. `feat/guide`).
2. Before you start and before you merge: `git fetch origin && git rebase origin/main`.
3. Merge into `main` only when `npx tsc --noEmit` and `npm run build` pass: `git checkout main && git pull --ff-only && git merge --no-ff feat/<area> && git push`. If the push is rejected, pull and repeat; never `push --force` to `main`.
4. Small, frequent merges (every ~45 min) beat one big merge at the end.
5. Never commit `.env`, `storage/`, or API keys.

**Who owns what** (touch only your area; shared files below need care)

| Area | Branch | Files |
|---|---|---|
| Core: storage, card, admin, QR | `main` (done) | `src/lib/db.ts`, `src/app/e`, `src/app/admin`, `src/components/KazakhQrLabel.tsx` |
| Digitization from phone + OpenCV | `feat/scan` | `src/app/scan/**`, `src/app/api/scan/**`, `src/lib/cv/**` |
| Gesture kiosk (MediaPipe) | `feat/kiosk` | `src/app/kiosk/**`, `src/lib/gestures/**` |
| AI guide: story, chat, quote check, eval, age | `feat/guide` | `src/lib/ai/**`, `src/app/api/guide/**`, `src/components/guide/**`, `scripts/eval.mjs` |
| Voice: ElevenLabs narration + cache, voice questions | `feat/voice` | `src/lib/voice/**`, `src/app/api/tts/**`, `src/app/api/stt/**`, `src/components/voice/**` |
| 3D/AR viewer, 360° embed, quiz | `feat/media` | `src/components/media/**`, `src/app/api/quiz/**` |

**Shared files: append only, keep edits minimal, expect to rebase**
- `src/app/e/[id]/page.tsx` (card): add your component as one line inside the `{/* FEATURE SLOTS */}` block; do not restyle the page.
- `src/lib/i18n.ts`: add new keys at the end of `dict`; never rename existing keys.
- `src/lib/db.ts`: schema changes only as `ALTER TABLE ... ADD COLUMN` guarded by a column check; never drop or rename.
- `package.json`: add deps with `npm i <pkg>`; on a lockfile conflict take `main`'s version and re-run `npm i`.
- `README.md` (fill your rows of the brief table), `CLAUDE_CODE_LOG.md` (append rows at the end).

**Env:** OpenAI model ids are not the ones you remember: run `npm run check-keys` and use what it lists. ElevenLabs: `eleven_v3` + `language_code: "kk"` speaks Kazakh (verified); the key is TTS-only, so `/v1/user` and `/v1/models` return 401 by design.

## Logging Claude Code work
Append notable Claude Code contributions, and every place we caught and corrected its output, to `CLAUDE_CODE_LOG.md` (judging criterion).
