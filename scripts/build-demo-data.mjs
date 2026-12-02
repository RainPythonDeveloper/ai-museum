// One-time builder for the demo exhibits (output is committed in data/exhibits,
// so the jury never needs to run this). Pulls open texts (CC BY-SA) from Wikipedia
// in kk/ru/en and a photo with its licence from Wikimedia Commons.
// Eras below were checked against the fetched texts by hand (null when the text gives no clear date).
// Every photo was opened and checked to show the subject itself (photoFile overrides the page image when it did not).
// Run: node scripts/build-demo-data.mjs [id ...]   (no ids = rebuild all)
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const UA = { "User-Agent": "ai-museum-hackathon/0.1 (prototype; github.com/Alem-AI-Hackathon)" };
const OUT = path.resolve("data/exhibits");
const LANGS = ["kk", "ru", "en"];
const STOP = /^(См\. также|Литература|Примечания|Ссылки|Галерея|Источники|See also|References|External links|Further reading|Gallery|Notes|Дереккөздер|Сілтемелер|Тағы қараңыз|Әдебиет|Галереясы)$/i;

const EXHIBITS = [
  { id: "yasawi-mausoleum", category: "monument", seed: ["ru", "Мавзолей Ходжи Ахмеда Ясави"], era: { kk: "XIV–XV ғ.", ru: "XIV–XV вв.", en: "14th–15th c." }, tourScene: "Мавзолей Ахмеда Ясави" },
  { id: "gauhar-ana", category: "monument", seed: ["ru", "Мавзолей Гаухар-ана"], era: null, tourScene: null },
  { id: "khilvet", category: "monument", seed: ["ru", "Хильвет"], era: { kk: "XII ғ.", ru: "XII в.", en: "12th c." }, tourScene: "Подземный комплекс" },
  { id: "rabia-sultan-begim", category: "monument", seed: ["ru", "Мавзолей Рабиги Султан Бегим"], era: { kk: "XV ғ.", ru: "XV в.", en: "15th c." }, tourScene: null },
  { id: "eastern-bath", category: "monument", seed: ["ru", "Баня восточная (Туркестан)"], era: { kk: "XVI–XVIII ғғ.", ru: "XVI–XVIII вв.", en: "16th–18th c." }, tourScene: "Восточная баня" },
  // Batyrs: a photo of a monument to the hero; photoFile forces one where the page image was missing or not the hero.
  // Bogenbay batyr was dropped: Commons has no free photo of his monument, only an order badge and street signs.
  // Kabanbay: kk says 1692–1770, ru "ок. 1692 — 1769/1770" (the pedestal in the photo reads 1691–1769), so the era keeps the texts' range.
  { id: "kabanbay-batyr", category: "batyr", seed: ["ru", "Кабанбай-батыр"], era: { kk: "ш. 1692 – 1769/1770 жж.", ru: "ок. 1692 – 1769/1770 гг.", en: "c. 1692 – 1769/1770" }, tourScene: null },
  { id: "raiymbek-batyr", category: "batyr", seed: ["ru", "Райымбек-батыр"], photoFile: "Ескерткіш 2012 жыл.jpg", era: { kk: "1705–1785 жж.", ru: "1705–1785 гг.", en: "1705–1785" }, tourScene: null },
  { id: "abylai-khan", category: "batyr", seed: ["ru", "Абылай-хан"], photoFile: "Памятник Абылай хану, проспект Абылай хана, Алма-Ата.jpg", era: { kk: "1711–1781 жж.", ru: "1711–1781 гг.", en: "1711–1781" }, tourScene: null },
  { id: "kenesary-khan", category: "batyr", seed: ["ru", "Кенесары Касымов"], photoFile: "Kenesary monument, Astana.jpg", era: { kk: "1802–1847 жж.", ru: "1802–1847 гг.", en: "1802–1847" }, tourScene: null },
  // Nature: era is always null. Kaindy's page image is under the generic "Attribution" licence, so a CC BY-SA photo is forced.
  { id: "charyn-canyon", category: "nature", seed: ["ru", "Чарынский каньон"], era: null, tourScene: null },
  { id: "kolsai-lakes", category: "nature", seed: ["ru", "Кольсайские озёра"], era: null, tourScene: null },
  { id: "kaindy-lake", category: "nature", seed: ["ru", "Каинды (озеро)"], photoFile: "Lake Kaindy, Kazakhstan.jpg", era: null, tourScene: null },
  { id: "burabay-lake", category: "nature", seed: ["ru", "Боровое (озеро)"], era: null, tourScene: null },
  // Golden Man: the page image is a copy shown at an exhibition in Budapest (2012), so the museum's own display in Almaty is forced.
  // Era null: the texts disagree (kk: late IV–III c. BC; ru: V–IV or IV–III c. BC; en: 4th c. BC).
  { id: "golden-man", category: "artifact", seed: ["ru", "Иссыкский золотой человек"], photoFile: "Golden Man, Almaty Central State Museum of Kazakhstan.jpg", era: null, tourScene: null },
  // Tamgaly: era null, the petroglyphs span the Bronze Age to the 19th–20th c. and the texts date the start differently.
  { id: "tamgaly", category: "artifact", seed: ["ru", "Танбалы"], photoFile: "Petroglyphs in Tamgaly, Kazakhstan 01.jpg", era: null, tourScene: null },
  { id: "besshatyr", category: "artifact", seed: ["ru", "Бесшатыр"], era: { kk: "б. з. д. VI–IV ғғ.", ru: "VI–IV вв. до н. э.", en: "6th–4th c. BC" }, tourScene: null },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Backs off on 429 and fails on any other error, so a rate-limit page is never saved as a photo.
async function get(url) {
  for (let i = 0; i < 7; i++) {
    const res = await fetch(url, { headers: UA });
    if (res.status === 429) { await sleep(5000 * (i + 1)); continue; }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    await sleep(1500);
    return res;
  }
  throw new Error(`rate limited: ${url}`);
}
async function api(host, params) {
  const url = `https://${host}/w/api.php?` + new URLSearchParams({ format: "json", formatversion: "2", ...params });
  return (await get(url)).json();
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

const only = process.argv.slice(2);
for (const ex of EXHIBITS.filter((e) => !only.length || only.includes(e.id))) {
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
      const res = await get(info.thumburl || info.url);
      if (!res.headers.get("content-type")?.startsWith("image/")) throw new Error(`not an image: ${info.thumburl || info.url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const ext = (info.thumburl || info.url).toLowerCase().includes(".png") ? "png" : "jpg";
      await mkdir(path.join(OUT, ex.id), { recursive: true });
      await writeFile(path.join(OUT, ex.id, `photo.${ext}`), buf);
      const m = info.extmetadata || {};
      photo = { file: `photo.${ext}`, credit: stripHtml(m.Artist?.value), license: stripHtml(m.LicenseShortName?.value), source: info.descriptionurl };
    }
  }

  await mkdir(path.join(OUT, ex.id), { recursive: true });
  const record = { id: ex.id, category: ex.category, era: ex.era, tourScene: ex.tourScene, photo, texts };
  await writeFile(path.join(OUT, ex.id, "exhibit.json"), JSON.stringify(record, null, 2) + "\n");
  console.log(`${ex.id}: langs=${Object.keys(texts).join(",")} photo=${photo ? photo.license : "none"} chars=${Object.values(texts).map((t) => t.description.length).join("/")}`);
}
