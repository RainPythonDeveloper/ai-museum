import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { UPLOADS_DIR } from "@/lib/db";
import { MIME } from "@/lib/uploads";

// Serves uploaded files from storage/uploads (photos, 3D models, cached audio).
export async function GET(_req: Request, ctx: RouteContext<"/media/[...path]">) {
  const { path: parts } = await ctx.params;
  const full = path.resolve(UPLOADS_DIR, ...parts);
  if (!full.startsWith(UPLOADS_DIR + path.sep)) return new Response("Not found", { status: 404 });
  try {
    const info = await stat(full);
    if (!info.isFile()) return new Response("Not found", { status: 404 });
    const ext = path.extname(full).slice(1).toLowerCase();
    return new Response(new Uint8Array(await readFile(full)), {
      headers: {
        "Content-Type": MIME[ext] ?? "application/octet-stream",
        "Content-Length": String(info.size),
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
