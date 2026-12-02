import { getDb } from "@/lib/db/app-db";
import { InputError } from "@/lib/errors";
import { newExhibitId } from "@/lib/exhibits/id";
import { parseNewExhibitFields } from "@/lib/exhibits/input";
import { createExhibit, listExhibits } from "@/lib/exhibits/repository";
import { removeExhibitUploads } from "@/lib/storage/files";
import { saveModel, savePhoto } from "@/lib/storage/uploads";

const badRequest = (error: InputError) =>
  Response.json({ error: { field: error.field, message: error.message } }, { status: 400 });

export async function GET() {
  return Response.json({ exhibits: listExhibits(getDb()) });
}

/**
 * Creates an exhibit from the curator form: photo + name + description (+ optional era,
 * inventory number, 3D scan). The card and its QR code exist as soon as this returns.
 */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return badRequest(new InputError(null, "Ожидается форма multipart/form-data"));
  }
  const fields = parseNewExhibitFields(form);
  if (!fields.ok) return badRequest(fields.error);
  const { lang, name, description, era, inventoryNo } = fields.value;

  const id = newExhibitId();
  try {
    const photo = await savePhoto(id, form.get("photo"));
    const model = await saveModel(id, form.get("model"));
    createExhibit(getDb(), {
      id,
      status: "published",
      era: era ? { [lang]: era } : null,
      inventoryNo,
      photo,
      model: model?.glb ?? null,
      modelIos: model?.usdz ?? null,
      texts: [{ lang, name, description, origin: "curator", verified: true }],
    });
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    removeExhibitUploads(id);
    if (error instanceof InputError) return badRequest(error);
    console.error("create exhibit failed", error);
    return Response.json({ error: { field: null, message: "Не удалось сохранить экспонат. Попробуйте ещё раз." } }, { status: 500 });
  }
}
