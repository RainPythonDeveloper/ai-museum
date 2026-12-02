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

## Logging Claude Code work
Append notable Claude Code contributions, and every place we caught and corrected its output, to `CLAUDE_CODE_LOG.md` (judging criterion).
