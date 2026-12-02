import { rm } from "node:fs/promises";
import path from "node:path";
import { createExhibit, isLang, listExhibits, newExhibitId, UPLOADS_DIR } from "@/lib/db";
import { InputError, saveModel, savePhoto } from "@/lib/uploads";

export async function GET() {
  return Response.json({ exhibits: listExhibits() });
}

function text(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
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
    return Response.json({ error: { field: null, message: "Ожидается форма multipart/form-data" } }, { status: 400 });
  }
  const id = newExhibitId();
  try {
    const lang = text(form, "lang") || "ru";
    if (!isLang(lang)) throw new InputError("lang", "Язык должен быть kk, ru или en");
    const name = text(form, "name");
    if (name.length < 2) throw new InputError("name", "Укажите название экспоната");
    if (name.length > 200) throw new InputError("name", "Название длиннее 200 символов");
    const description = text(form, "description");
    if (description.length < 30) throw new InputError("description", "Описание слишком короткое: нужно хотя бы 30 символов, гид рассказывает только по нему");
    if (description.length > 20000) throw new InputError("description", "Описание длиннее 20 000 символов");
    const era = text(form, "era").slice(0, 80);
    const inventoryNo = text(form, "inventoryNo").slice(0, 50) || null;

    const photo = await savePhoto(id, form.get("photo"));
    const model = await saveModel(id, form.get("model"));
    createExhibit({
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
  } catch (e) {
    await rm(path.join(UPLOADS_DIR, id), { recursive: true, force: true });
    if (e instanceof InputError) return Response.json({ error: { field: e.field, message: e.message } }, { status: 400 });
    console.error("create exhibit failed", e);
    return Response.json({ error: { field: null, message: "Не удалось сохранить экспонат. Попробуйте ещё раз." } }, { status: 500 });
  }
}
