import { getDb } from "@/lib/db/app-db";
import { InputError } from "@/lib/errors";
import { newExhibitId } from "@/lib/exhibits/id";
import { createExhibit } from "@/lib/exhibits/repository";
import { buildScannedExhibit, parsePublishFields } from "@/lib/scan/publish";
import { removeExhibitUploads } from "@/lib/storage/files";
import { savePhoto } from "@/lib/storage/uploads";

const badRequest = (error: InputError) => Response.json({ error: { field: error.field, message: error.message } }, { status: 400 });

/**
 * Final step of /scan: saves the photo (and the cleaned card scan as provenance), the curator's text
 * and the labelled translations in one go. The card and its QR exist as soon as this returns.
 */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return badRequest(new InputError(null, "Ожидается форма multipart/form-data"));
  }
  const fields = parsePublishFields(form);
  if (!fields.ok) return badRequest(fields.error);

  const id = newExhibitId();
  try {
    const photo = await savePhoto(id, form.get("photo"));
    const card = form.get("card");
    if (card instanceof File && card.size > 0) await savePhoto(id, card, undefined, "card");
    createExhibit(getDb(), buildScannedExhibit(id, photo, fields.value));
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    removeExhibitUploads(id);
    if (error instanceof InputError) return badRequest(error);
    console.error("scan publish failed", error);
    return Response.json({ error: { field: null, message: "Не удалось сохранить экспонат. Попробуйте ещё раз." } }, { status: 500 });
  }
}
