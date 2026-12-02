# How we used Claude Code

Concrete contributions and the places where we checked and corrected its output.

| # | What Claude Code did | How we verified / what we corrected |
|---|---|---|
| 1 | Parsed the brief (.docx) and mapped every requirement and scoring criterion to a 5-hour plan | Plan reviewed by the team; scope cut order agreed up front |
| 2 | Researched the Mir3d 360° tour: found the real tour URL inside the page markup, confirmed it is 3DVista and has no X-Frame-Options/CSP, listed its scenes | First fetch (markdown conversion) lost the button link; Claude re-fetched the raw HTML and found `vrmir3d.com/AzretSultan_VR/` |
| 3 | Pulled UI references from Mobbin (museum exhibit pages, AI chat with suggested questions) to design the exhibit card | References chosen by pattern: source chip under answers, sticky audio player |
| 4 | Chose `node:sqlite` over `better-sqlite3` so the jury needs no native build | Verified `node:sqlite` works on Node 24 before committing to it |
| 5 | Wrote `npm run check-keys`, which tests each API and lists available models (incl. whether ElevenLabs voices support Kazakh) instead of guessing model names | |
| 6 | Built demo data from open sources (kk/ru/en Wikipedia + Commons photos with licences) via a reusable script | **Caught a wrong photo**: the only free "Taikazan" image showed the replica monument, not the 1399 cauldron, so the exhibit was dropped. **Caught invented dates**: eras typed from memory were checked against the fetched texts; two were corrected (Eastern bath → XVI–XVIII c.; Gauhar Ana → no date, the current building is from 2015) |
| 7 | Read the bundled Next.js 16 docs before coding (async `params`, `PageProps`/`RouteContext`) | First run failed: the template enables Cache Components, which blocks per-request pages; switched it off with a comment explaining why |
| 8 | Built the Kazakh-styled QR label with self-verification (decode the finished label at 100% and 25%) | The verification **caught a real failure**: the most decorative style (extra-rounded finder patterns, narrow quiet zone) did not decode. Fixed the quiet zone to 4 modules and added a style fallback chain; the label now ships the first style that decodes |
| 9 | Tested the create API with bad input (no photo, fake JPG, short description), 404s and path traversal on `/media` | A garbled exhibit name turned out to be Git Bash sending cp1251, not a server bug; re-checked the round-trip with Node (UTF-8) before concluding |
| 10 | Restructured the code into domains (`src/lib/{db,exhibits,storage,qr,guide,i18n,config,ai}`, `src/components/<feature>`), moved docs to `docs/`, wrote the agent guide in AGENTS.md (repo map, layering rules, test rules, workflow), and added Vitest with 108 tests covering validation, storage, the seed, the repository and the guide's quote check | All tests passed on the first run, so we broke the quote check, the path-traversal guard and a validation rule on purpose; the tests failed each time and passed again after restoring the code |
| 11 | Added a test that loads the real `data/exhibits` through the new validated seed | **The test caught a regression before it shipped**: real demo files use `null` for missing `era`/`tourScene`, which the first version of the schema rejected, so two of five exhibits would have silently disappeared. Fixed the schema to accept `null` |
| 12 | Diagnosed a failing `npm install` (404 on a rollup tarball) | The version had been published a minute earlier and was not yet on the registry CDN; pinned the previous version with `overrides` so the jury's install does not depend on it |

