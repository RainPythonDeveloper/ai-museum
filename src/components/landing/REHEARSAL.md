# Rehearsal: landing HeroDemo

Gold: `phone-touch` (kept: a phone a gutter from three stage edges, the screen at true iOS points, a card that opens into the screen as one object, the touch cursor, a tinted stage ground). Borrowed from `ai-chat`: the question sent, the answer streaming with `Stream` (every word laid out from the start), the source last. Changed: the phone runs off the **top** instead of the bottom, because this story ends at the bottom of the screen (docked player, guide bar); the ground is lapis with turquoise and gold light, the product's palette; the frame is `silver` so it separates from the dark ground; the opening is an Expand *launch* from a camera link pill instead of a list card.

Beats: 1 camera frames the Kazakh QR label, the code locks, a link pill rises … 2 tap, the pill grows into the exhibit card (photo, title, era, Listen chip, tabs) … 3 tap "Тыңдау", the chip rolls to "Кідірту", the dock's button turns to pause, the progress bar creeps … 4 the question is typed into the guide bar and sent, the answer card rises, the answer streams, the turquoise quote rule and "Дереккөз" chip arrive … payoff holds 2.2 s … reset: a swipe along the home indicator switches apps back to the camera (card thrown right, camera in from the left), the card is snapped closed off screen. Loop about 14 s of scene time.

Poster (reduced motion, thumbnails): the payoff, the card with the question, the sourced answer and the playing dock, tabs still visible above the answer.

Sizes: wide 440 × 560 (phone 340), compact 358 × 520 below a 440 px container (phone 326, 16 px gutters). The server renders a lapis placeholder at the same size; the Stage mounts in the browser only.

Captured (on `/dev/hero-demo`, a throwaway route, since deleted; Chrome headless via `film.mjs`):
- wide loop, kk: 34 frames, `--gate`
- 390 loop, kk (compact): 34 frames, `--gate`
- `--states --gate`, wide, kk
- `--reduced --still --gate` posters: wide kk, wide en, wide ru, 390 kk
- close-ups of the switch beat and of the answer beat

Gate (last lines):
- wide loop: `rehearsal passed`
- 390 loop: `rehearsal passed`
- states: `rehearsal passed`
- posters wide and 390: `rehearsal passed`, `no-issues-detected`

Tool note: the gate was run with a copy of `scripts/film-checks.mjs` patched by one line so that rules inside `@layer stageshow` are not counted as host overrides. The stock check recognises kit CSS by a `/kit/` stylesheet URL; Next/Turbopack merges every CSS file into `/_next/static/chunks/*.css`, so the stock check reports the kit's own `phone.css` rules (`.ss-phone[data-frame="android"] .ss-phone__island` and five more, none written by this demo) as `kit override:` and fails. With the stock script those six lines are the only ones on the poster.

Film: what came up and what was done
- `kit override` ×6 → tool false positive above; HeroDemo's CSS touches no `.ss-phone__*` part.
- Hydration mismatch (`data-ss-verification-stage` added by film before React hydrated) made every capture `incomplete` → the Stage now renders client-only via `useSyncExternalStore`, with a same-size placeholder from the server.
- `clipped: near aligned` (answer text and source chip 9.5 px apart) and `uneven padding` (the quote rule drawn as an inset shadow made the answer a "card") → rule is its own 3 px grid column; answer and chip share one left edge.
- `uneven padding` on the sheet → the sheet runs to the screen bottom with the story continuing under the dock.
- `clipped` hero image → `data-crop` on the hero: the photo is deliberately cropped by its box.
- Answer card arrived as a tall blank card for ~0.7 s before streaming → the answer sits in a `Collapse` that opens as the first word arrives.
- Tabs hidden under the answer in the poster → hero cut to 470 pt so the tab row stays above the answer.
- Camera sat ~2.5 s without a lock after the reset → opening wait cut to 250 ms, rest move shortened.
- `half-pixel glyph` (13 px headphones in a 12 px Button slot; chevron in an odd-width pill) → headphones 12 px; chevron removed.
- `lands on a transform` on the answer card, source chip and pill → `will-change` kept on them.
- `small text` at 390 (dock eyebrow 9.1 px) → 13.5 pt (10.3 px).
- `handoff shift` in the Listen label → removed a press scale I had added on top of the kit Button's own.

Candidates that stand (not gate lines):
- `jump` / `settle snap` on `ss-field__chars` while typing: each keystroke widens the typed text in one frame, as typing does (the kit Field; same in `ai-chat`).
- `settle snap` 0.8 px on the Listen button label after "Тыңдау" → "Кідірту" (kit Button/Roll inside a 0.79-scaled phone).
- `settle snap` ~9.6 px on the answer card once reported in one wide run; not visible in the zoomed close-up of that beat; unresolved.
- `near-empty frames` around the reset: the camera screen holds only the label for ~0.7 s before the code locks; that is the camera view, the loop's opening.
- Every motion capture is `inconclusive` on coverage: this machine sampled at 20 to 35 fps (gaps over the tool's 27 to 53 ms threshold). Timestamps stretch accordingly.

Review (fresh eye, against `phone-touch`): one hero object, phone ≥ 2/3 of the stage width and bleeding off one edge, one 50 px gutter (16 px compact); the eye lands on the answer and its source chip; real strings: title, era, Listen/Pause, three tabs, guide placeholder, question, answer, source; filler is bars only under the dock; no sparkles or purple; status bar and home indicator are the kit Phone's.

Assumptions:
- The kk answer is the **whole** verbatim sentence from the exhibit text. The brief's shorter "1397 жылы Ақсақ Темір жаңа кесене салу жайлы бұйрық береді." is not in the text (the source has "Орта Азияның билеушісі … Қожа Ахмет Ясауидің ескі мазарының орнына" between those words); `hero-demo-copy.test.ts` proves the full sentence passes `verifyClaims` and that the shorter one is rejected.
- en answer is a verbatim clause of the first sentence ("… Timurid Empire" + "."; the source continues ", to replace …"); it passes `verifyClaims`.
- The QR encodes `<origin>/e/yasawi-mausoleum?lang=<lang>`, so scanning the demo opens the real card of the site it is on.

Not checked: touch on a real device; Safari and Firefox; the demo inside the real landing page (not integrated here); dark mode (the stage has one look by design); a return from offscreen and tab switching (the kit handles these, not watched); pause/resume in a playground viewer.
