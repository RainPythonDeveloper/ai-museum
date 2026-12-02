import { readFile, stat } from "node:fs/promises";
import { resolveUploadPath } from "@/lib/storage/files";
import { contentTypeFor } from "@/lib/storage/media";

const notFound = () => new Response("Not found", { status: 404 });

// Serves uploaded files from storage/uploads (photos, 3D models, cached audio).
export async function GET(_req: Request, ctx: RouteContext<"/media/[...path]">) {
  const { path: parts } = await ctx.params;
  let full: string;
  try {
    full = resolveUploadPath(parts.join("/"));
  } catch {
    return notFound();
  }
  try {
    const info = await stat(full);
    if (!info.isFile()) return notFound();
    return new Response(new Uint8Array(await readFile(full)), {
      headers: {
        "Content-Type": contentTypeFor(full),
        "Content-Length": String(info.size),
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return notFound();
  }
}
