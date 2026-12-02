// One-time builder for the 5 demo exhibits (output is committed in data/exhibits,
// so the jury never needs to run this). Pulls open texts (CC BY-SA) from Wikipedia
// in kk/ru/en and a photo with its licence from Wikimedia Commons.
// Eras below were checked against the fetched texts by hand (null when the text gives no clear date).
// Run: node scripts/build-demo-data.mjs
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const UA = { "User-Agent": "ai-museum-hackathon/0.1 (prototype; github.com/Alem-AI-Hackathon)" };
const OUT = path.resolve("data/exhibits");
const LANGS = ["kk", "ru", "en"];
const STOP = /^(См\. также|Литература|Примечания|Ссылки|Галерея|Источники|See also|References|External links|Further reading|Gallery|Notes|Дереккөздер|Сілтемелер|Тағы қараңыз|Әдебиет|Галереясы)$/i;

const EXHIBITS = [
  { id: "yasawi-mausoleum", seed: ["ru", "Мавзолей Ходжи Ахмеда Ясави"], era: { kk: "XIV–XV ғ.", ru: "XIV–XV вв.", en: "14th–15th c." }, tourScene: "Мавзолей Ахмеда Ясави" },
  { id: "gauhar-ana", seed: ["ru", "Мавзолей Гаухар-ана"], era: null, tourScene: null },
  { id: "khilvet", seed: ["ru", "Хильвет"], era: { kk: "XII ғ.", ru: "XII в.", en: "12th c." }, tourScene: "Подземный комплекс" },
  { id: "rabia-sultan-begim", seed: ["ru", "Мавзолей Рабиги Султан Бегим"], era: { kk: "XV ғ.", ru: "XV в.", en: "15th c." }, tourScene: null },
  { id: "eastern-bath", seed: ["ru", "Баня восточная (Туркестан)"], era: { kk: "XVI–XVIII ғғ.", ru: "XVI–XVIII вв.", en: "16th–18th c." }, tourScene: "Восточная баня" },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(host, params) {
  const url = `https://${host}/w/api.php?` + new URLSearchParams({ format: "json", formatversion: "2", ...params });
  for (let i = 0; i < 5; i++) {
    const res = await fetch(url, { headers: UA });
    if (res.status === 429) { await sleep(4000 * (i + 1)); continue; }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    await sleep(700);
    return res.json();
  }
  throw new Error(`rate limited: ${url}`);
}

function cleanExtract(wikiText, maxChars = 4500) {
  const out = [];
  for (const raw of wikiText.split("\n")) {
    const line = raw.trim();
    const heading = line.match(/^=+\s*(.*?)\s*=+$/);
    if (heading) { if (STOP.test(heading[1])) break; continue; }
    if (line) out.push(line);
  }
  let text = "";
  for (const p of out) { if ((text + "\n\n" + p).length > maxChars) break; text += (text ? "\n\n" : "") + p; }
  return text;
}

const stripHtml = (s) => (s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

const only = process.argv[2];
for (const ex of EXHIBITS.filter((e) => !only || e.id === only)) {
  const [seedLang, seedTitle] = ex.seed;
  const meta = await api(`${seedLang}.wikipedia.org`, { action: "query", titles: seedTitle, prop: "langlinks|pageimages", lllimit: "500", piprop: "name", redirects: "1" });
  const page = meta.query.pages[0];
  const titles = { [seedLang]: page.title };
  for (const l of page.langlinks || []) if (LANGS.includes(l.lang)) titles[l.lang] = l.title;

  const texts = {};
  for (const lang of LANGS) {
    if (!titles[lang]) continue;
    const d = await api(`${lang}.wikipedia.org`, { action: "query", titles: titles[lang], prop: "extracts", explaintext: "1", exsectionformat: "wiki", redirects: "1" });
    const p = d.query.pages[0];
    const description = cleanExtract(p.extract || "");
    if (description.length < 200) continue;
    texts[lang] = { name: p.title.replace(/\s*\(.*\)$/, ""), description, source: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`, origin: "wikipedia" };
  }

  // Photo: page image of the seed article, else of any language version.
  let file = ex.photoFile || page.pageimage;
  for (const lang of LANGS) {
    if (file || !titles[lang] || lang === seedLang) continue;
    const d = await api(`${lang}.wikipedia.org`, { action: "query", titles: titles[lang], prop: "pageimages", piprop: "name" });
    file = d.query.pages[0].pageimage;
  }
  let photo = null;
  if (file) {
    const d = await api("commons.wikimedia.org", { action: "query", titles: `File:${file}`, prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: "1600" });
    const info = d.query.pages[0].imageinfo?.[0];
    if (info) {
      const res = await fetch(info.thumburl || info.url, { headers: UA });
      const buf = Buffer.from(await res.arrayBuffer());
      const ext = (info.thumburl || info.url).toLowerCase().includes(".png") ? "png" : "jpg";
      await mkdir(path.join(OUT, ex.id), { recursive: true });
      await writeFile(path.join(OUT, ex.id, `photo.${ext}`), buf);
      const m = info.extmetadata || {};
      photo = { file: `photo.${ext}`, credit: stripHtml(m.Artist?.value), license: stripHtml(m.LicenseShortName?.value), source: info.descriptionurl };
    }
  }

  await mkdir(path.join(OUT, ex.id), { recursive: true });
  const record = { id: ex.id, era: ex.era, tourScene: ex.tourScene, photo, texts };
  await writeFile(path.join(OUT, ex.id, "exhibit.json"), JSON.stringify(record, null, 2) + "\n");
  console.log(`${ex.id}: langs=${Object.keys(texts).join(",")} photo=${photo ? photo.license : "none"} chars=${Object.values(texts).map((t) => t.description.length).join("/")}`);
}
