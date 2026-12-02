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
npm test                  # 108 unit tests, ~1 s, no API keys needed
npm run verify            # lint + typecheck + tests
```

`npm run reset` deletes `storage/` (database + uploads) so the demo data reloads on the next start.

| Page | What it is |
|---|---|
| `/` | Visitor home: collection in Kazakh / Russian / English |
| `/e/<id>` | Exhibit card that the QR code opens |
| `/admin` | Curator: list of exhibits, languages present, QR per exhibit |
| `/admin/new` | Curator: digitize an exhibit (photo + name + description, optional LiDAR 3D scan) |
| `/admin/<id>` | Printable Kazakh-styled QR label, verified by decoding |
| `/kiosk` | Touchless kiosk for a big screen with a webcam: hand gestures, air cursor, KZ/RU/EN |

To open cards from a phone, set `PUBLIC_BASE_URL` in `.env` to your computer's LAN address (for example `http://192.168.1.50:3000`) and run `npm run dev -- -H 0.0.0.0`.

## Brief → features

| Brief item | Feature | Where to check |
|---|---|---|
| 3.1 Upload photo, name, description | Curator form; photo checked by its bytes (JPG/PNG/WebP, ≤15 MB), readable errors per field | `/admin/new` |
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
| Extra: gesture navigation | Touchless kiosk: MediaPipe gesture recognition runs in the browser (video never leaves the device). Swipe the palm ← → for next/previous, point ☝️ for an air cursor (rest 1.5 s on a button = click), hold 🖐 to open/close the story, ✌️ switches kk→ru→en, ✊ returns to all exhibits, 👍/👎 reserved for the quiz. Camera preview with hand skeleton and a gesture legend always visible. Without a camera (or if access is denied) it shows why and works with keyboard and mouse: ← → , Enter, Esc, L | `/kiosk` on a laptop with a webcam (Chrome/Edge; camera needs localhost or HTTPS) |

## Demo data

Five objects of the Azret Sultan museum-reserve (Turkestan): the Khoja Ahmed Yasawi mausoleum, the underground Khilvet mosque, the Rabia Sultan Begim and Gauhar Ana mausoleums, and the Eastern bath. Texts come from Kazakh, Russian and English Wikipedia (CC BY-SA) and photos from Wikimedia Commons, with the author and licence shown on each card. `scripts/build-demo-data.mjs` rebuilds them; the organizers' exhibits replace them through `/admin/new`.

## Project structure

Pages and API routes are in `src/app`, React components in `src/components/<feature>`, and domain logic in `src/lib/<domain>` with a test next to every module. Demo data is in `data/exhibits`; runtime data (SQLite database, uploads) is in `storage/`. The full map and coding rules for contributors and coding agents are in [AGENTS.md](AGENTS.md).

## How we used Claude Code

See [docs/CLAUDE_CODE_LOG.md](docs/CLAUDE_CODE_LOG.md).
