import { getDb } from "@/lib/db/app-db";
import { deleteExhibit, getExhibit } from "@/lib/exhibits/repository";
import { isExhibitId } from "@/lib/exhibits/id";
import { removeExhibitUploads } from "@/lib/storage/files";

const notFound = () => Response.json({ error: { message: "Экспонат не найден" } }, { status: 404 });

export async function GET(_req: Request, ctx: RouteContext<"/api/exhibits/[id]">) {
  const { id } = await ctx.params;
  const exhibit = getExhibit(getDb(), id);
  return exhibit ? Response.json({ exhibit }) : notFound();
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/exhibits/[id]">) {
  const { id } = await ctx.params;
  if (!isExhibitId(id) || !deleteExhibit(getDb(), id)) return notFound();
  removeExhibitUploads(id);
  return new Response(null, { status: 204 });
}
