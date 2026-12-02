# How we used Claude Code

Concrete contributions and the places where we checked and corrected its output.

| # | What Claude Code did | How we verified / what we corrected |
|---|---|---|
| 1 | Parsed the brief (.docx) and mapped every requirement and scoring criterion to a 5-hour plan | Plan reviewed by the team; scope cut order agreed up front |
| 2 | Researched the Mir3d 360° tour: found the real tour URL inside the page markup, confirmed it is 3DVista and has no X-Frame-Options/CSP, listed its scenes | First fetch (markdown conversion) lost the button link; Claude re-fetched the raw HTML and found `vrmir3d.com/AzretSultan_VR/` |
| 3 | Pulled UI references from Mobbin (museum exhibit pages, AI chat with suggested questions) to design the exhibit card | References chosen by pattern: source chip under answers, sticky audio player |
| 4 | Chose `node:sqlite` over `better-sqlite3` so the jury needs no native build | Verified `node:sqlite` works on Node 24 before committing to it |
| 5 | Wrote `npm run check-keys`, which tests each API and lists available models (incl. whether ElevenLabs voices support Kazakh) instead of guessing model names | |
