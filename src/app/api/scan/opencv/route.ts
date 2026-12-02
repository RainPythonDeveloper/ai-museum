import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Serves OpenCV.js (13 MB, WASM inlined) from node_modules so the wizard can load it lazily with a
 * <script> tag: bundling it would bloat every build, and copying it into public/ would commit 13 MB.
 */
let cached: Promise<Buffer> | null = null;

export async function GET() {
  try {
    cached ??= readFile(path.join(process.cwd(), "node_modules", "@techstark", "opencv-js", "dist", "opencv.js"));
    const body = new Uint8Array(await cached);
    return new Response(body, {
      headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=86400" },
    });
  } catch (error) {
    cached = null;
    console.error("opencv.js not found", error);
    return new Response("OpenCV.js is missing: run npm install", { status: 500 });
  }
}
