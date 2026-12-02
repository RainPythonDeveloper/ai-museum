import { InputError } from "@/lib/errors";
import { extractCardFields } from "@/lib/scan/extraction";
import { imageDataUrl, scanErrorResponse } from "@/lib/scan/http";
import { createScanChats, withFallback } from "@/lib/scan/providers";

/** Reads the cleaned inventory-card image: verbatim transcript + fields, each backed by a snippet of it. */
export async function POST(req: Request) {
  try {
    const form = await req.formData().catch(() => {
      throw new InputError(null, "Ожидается форма multipart/form-data");
    });
    const image = await imageDataUrl(form.get("image"), "image");
    const { value, provider } = await withFallback(createScanChats(process.env, { allowNvidia: true }), (chat) =>
      extractCardFields(chat, image),
    );
    return Response.json({ ...value, provider });
  } catch (error) {
    return scanErrorResponse(error, "Чтение карточки");
  }
}
