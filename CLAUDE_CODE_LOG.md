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
