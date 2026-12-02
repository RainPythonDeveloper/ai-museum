import { rm } from "node:fs/promises";
import path from "node:path";
import { deleteExhibit, getExhibit, UPLOADS_DIR } from "@/lib/db";

export async function GET(_req: Request, ctx: RouteContext<"/api/exhibits/[id]">) {
  const { id } = await ctx.params;
  const exhibit = getExhibit(id);
  if (!exhibit) return Response.json({ error: { message: "Экспонат не найден" } }, { status: 404 });
  return Response.json({ exhibit });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/exhibits/[id]">) {
  const { id } = await ctx.params;
  if (!getExhibit(id)) return Response.json({ error: { message: "Экспонат не найден" } }, { status: 404 });
  deleteExhibit(id);
  await rm(path.join(UPLOADS_DIR, id), { recursive: true, force: true });
  return new Response(null, { status: 204 });
}
