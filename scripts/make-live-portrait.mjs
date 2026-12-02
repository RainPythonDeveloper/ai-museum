// One-time builder of the "live portrait" assets for /live/abylai-khan. The output is committed in
// public/live/abylai-khan, so the jury never needs to run this.
//
//   node --env-file=.env scripts/make-live-portrait.mjs generate [--tries 2] [--variant 0]
//       → asks the OpenAI Images API (gpt-image-2, image edit) for a photorealistic reconstruction
//         aligned to the painting; every candidate goes to storage/live/abylai-khan/ with an
//         alignment score (correlation of edge maps with the painting, 1 = identical layout).
//   node scripts/make-live-portrait.mjs pick storage/live/abylai-khan/try-3.png
//       → writes public/live/abylai-khan/reconstruction.webp from the chosen candidate.
//   node scripts/make-live-portrait.mjs depth
//       → depth map with Depth Anything V2 (small, ONNX, runs locally via @huggingface/transformers)
//         → public/live/abylai-khan/depth.png
//
// The painting (portrait.png) was provided by the team; its original author is unknown.
// The reconstruction is an AI image, not a historical record, and the UI says so.
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ID = "abylai-khan";
const PUBLIC_DIR = path.resolve("public/live", ID);
const WORK_DIR = path.resolve("storage/live", ID);
const PAINTING = path.join(PUBLIC_DIR, "portrait.png");
// The team's scan has a ~6 px blue frame + mat around the canvas; keep in sync with
// paintingCrop in src/lib/live/portraits.ts.
const CROP = { left: 7, top: 7, width: 488, height: 596 };
// Multiples of 16 (gpt-image-2 accepts arbitrary sizes) with the cropped painting's aspect ratio.
const SIZE = { width: 1024, height: 1248 };
const MODEL = "gpt-image-2";

const BASE =
  "Photorealistic photograph of the same man, same pose, same clothing and headdress, same framing, " +
  "natural skin, museum studio light.";
// Variants tried in order; each adds stricter layout constraints if the previous one drifted.
const VARIANTS = [
  BASE,
  `${BASE} Keep every element exactly where it is in the input image: the eyes, nose, mouth, beard, ` +
    "the tall embroidered headdress with its turquoise and red panels, the purple fur collar, the dark " +
    "robe with ornamented lapels and the round bronze medallion must stay at the same pixel positions " +
    "and sizes. Do not zoom, crop, shift or rotate. Same head tilt and gaze straight at the viewer. " +
    "Real textile, real fur, real metal; soft neutral light-grey studio background. No painting texture, no frame.",
  // Short on purpose: the long layout list above made the model re-compose the shot (head smaller, higher).
  `${BASE} Keep the colours of the clothing: violet-purple fur collar, dark navy robe.`,
];

function argValue(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}

/** The painting without its frame, at the generation size. */
async function paintingAtSize() {
  return sharp(PAINTING).extract(CROP).resize(SIZE.width, SIZE.height, { fit: "fill", kernel: "lanczos3" }).png().toBuffer();
}

/** Grey edge map (Sobel magnitude) at a small fixed size, used to compare layouts. */
async function edgeMap(input) {
  const W = 96, H = 117;
  const { data } = await sharp(input).resize(W, H, { fit: "fill" }).greyscale().blur(1).raw().toBuffer({ resolveWithObject: true });
  const out = new Float64Array(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const p = (dx, dy) => data[(y + dy) * W + (x + dx)];
      const gx = p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1);
      const gy = p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1);
      out[y * W + x] = Math.hypot(gx, gy);
    }
  }
  return out;
}

/** Pearson correlation of two edge maps: 1 = same layout, ~0 = unrelated. */
function correlation(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    num += x * y; da += x * x; db += y * y;
  }
  return num / Math.sqrt(da * db);
}

async function generate() {
  const { default: OpenAI, toFile } = await import("openai");
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is empty: run with node --env-file=.env");
  const client = new OpenAI();
  await mkdir(WORK_DIR, { recursive: true });
  const painting = await paintingAtSize();
  const paintingEdges = await edgeMap(painting);
  const tries = Number(argValue("tries", "1"));
  const variant = Number(argValue("variant", "0"));
  const prompt = VARIANTS[variant];
  const existing = (await readdir(WORK_DIR)).filter((f) => /^try-\d+\.png$/.test(f)).length;
  for (let t = 0; t < tries; t++) {
    const n = existing + t + 1;
    console.log(`try ${n}: ${MODEL}, variant ${variant}, ${SIZE.width}x${SIZE.height}…`);
    const started = Date.now();
    const res = await client.images.edit({
      model: MODEL,
      image: await toFile(painting, "portrait.png", { type: "image/png" }),
      prompt,
      size: `${SIZE.width}x${SIZE.height}`,
      quality: "high",
      output_format: "png",
    });
    const b64 = res.data?.[0]?.b64_json;
    if (!b64) throw new Error("the Images API returned no image");
    const file = path.join(WORK_DIR, `try-${n}.png`);
    const buf = Buffer.from(b64, "base64");
    await writeFile(file, buf);
    const meta = await sharp(buf).metadata();
    const score = correlation(paintingEdges, await edgeMap(buf));
    console.log(`  → ${path.relative(process.cwd(), file)} ${meta.width}x${meta.height}, alignment ${score.toFixed(3)}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
  }
}

async function pick(file) {
  if (!file) throw new Error("usage: pick <candidate.png>");
  const out = path.join(PUBLIC_DIR, "reconstruction.webp");
  await sharp(file).resize(SIZE.width, SIZE.height, { fit: "fill" }).webp({ quality: 86 }).toFile(out);
  const score = correlation(await edgeMap(await paintingAtSize()), await edgeMap(out));
  console.log(`wrote ${path.relative(process.cwd(), out)} (alignment ${score.toFixed(3)})`);
}

async function depth() {
  const { pipeline } = await import("@huggingface/transformers");
  const source = path.join(PUBLIC_DIR, "reconstruction.webp");
  // The photo-like reconstruction gives cleaner depth than the flat painting; both share the layout.
  const estimator = await pipeline("depth-estimation", "onnx-community/depth-anything-v2-small", { dtype: "fp32" });
  const png = await sharp(source).png().toBuffer();
  const { RawImage } = await import("@huggingface/transformers");
  const image = await RawImage.fromBlob(new Blob([png], { type: "image/png" }));
  const result = await estimator(image);
  const predicted = Array.isArray(result) ? result[0].depth : result.depth;
  const { data, width, height, channels } = predicted;
  const grey = await sharp(Buffer.from(data), { raw: { width, height, channels } })
    .resize(512, 624, { fit: "fill" })
    .greyscale()
    // A soft blur keeps the displaced mesh from tearing at hard depth edges (beard, fur).
    .blur(2.5)
    .normalise()
    .png()
    .toBuffer();
  const out = path.join(PUBLIC_DIR, "depth.png");
  await writeFile(out, grey);
  console.log(`wrote ${path.relative(process.cwd(), out)} (from ${width}x${height} depth)`);
}

const command = process.argv[2];
const run = { generate, pick: () => pick(process.argv[3]), depth }[command];
if (!run) {
  console.error("usage: node --env-file=.env scripts/make-live-portrait.mjs generate|pick <file>|depth");
  process.exit(1);
}
await run();
