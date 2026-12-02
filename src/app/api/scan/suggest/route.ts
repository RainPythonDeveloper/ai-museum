import { InputError } from "@/lib/errors";
import { parseLang } from "@/lib/i18n/locales";
import { imageDataUrl, scanErrorResponse } from "@/lib/scan/http";
import { createScanChats, withFallback } from "@/lib/scan/providers";
import { suggestFromPhoto } from "@/lib/scan/suggest";

/** AI keywords from the exhibit photo. Suggestions only: the curator accepts each one explicitly. */
export async function POST(req: Request) {
  try {
    const form = await req.formData().catch(() => {
      throw new InputError(null, "Ожидается форма multipart/form-data");
    });
    const lang = parseLang(form.get("lang")) ?? "ru";
    const image = await imageDataUrl(form.get("image"), "image");
    const { value } = await withFallback(createScanChats(process.env, { allowNvidia: true }), (chat) => suggestFromPhoto(chat, image, lang));
    return Response.json(value);
  } catch (error) {
    return scanErrorResponse(error, "Подсказки по фото");
  }
}
