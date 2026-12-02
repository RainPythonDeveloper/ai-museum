// One-time pre-generation of ElevenLabs narration for the Azret Sultan demo exhibits, so the
// deployed site and the jury hear Kazakh and Russian audio even without API credits.
//
//   npm run dev            (with ELEVENLABS_API_KEY in .env)
//   node scripts/pregen-tts.mjs [base-url]      default http://localhost:3000
//
// Writes data/audio/<id>/<lang>.mp3 (committed). /api/tts serves these first.
// Credits are limited: the script prints the character count first and refuses to go over BUDGET.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
const EXHIBITS = ["yasawi-mausoleum", "rabia-sultan-begim", "khilvet", "eastern-bath", "gauhar-ana"];
const LANGS = ["kk", "ru"]; // en is skipped to save credits; browsers read English well
const CAP = 1500; // NARRATION_MAX_CHARS in src/lib/voice/narration.ts
const BUDGET = 16000;

const jobs = [];
for (const id of EXHIBITS) {
  const res = await fetch(`${BASE}/api/exhibits/${id}`);
  if (!res.ok) throw new Error(`${id}: GET /api/exhibits returned ${res.status}`);
  const { exhibit } = await res.json();
  for (const lang of LANGS) {
    const text = exhibit.texts[lang];
    const out = path.join("data", "audio", id, `${lang}.mp3`);
    if (!text) {
      console.log(`skip ${id}/${lang}: no ${lang} text (the card falls back to another language)`);
      continue;
    }
    if (existsSync(out)) {
      console.log(`skip ${id}/${lang}: ${out} exists`);
      continue;
    }
    jobs.push({ id, lang, out, chars: Math.min(CAP, text.description.length) });
  }
}
const total = jobs.reduce((n, j) => n + j.chars, 0);
console.log(`${jobs.length} narrations, at most ${total} characters (budget ${BUDGET})`);
if (total > BUDGET) throw new Error("Over the credit budget; lower CAP or the exhibit list");

for (const job of jobs) {
  const started = Date.now();
  const res = await fetch(`${BASE}/api/tts?exhibit=${job.id}&lang=${job.lang}`);
  if (!res.ok) {
    console.error(`FAIL ${job.id}/${job.lang}: ${res.status} ${await res.text()}`);
    continue;
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  mkdirSync(path.dirname(job.out), { recursive: true });
  writeFileSync(job.out, bytes);
  console.log(`ok   ${job.out}: ${(bytes.length / 1024).toFixed(0)} KB, ~${job.chars} chars, ${((Date.now() - started) / 1000).toFixed(1)} s, source ${res.headers.get("x-narration-source")}`);
}
