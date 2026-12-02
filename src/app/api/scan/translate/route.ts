import { z } from "zod";
import { InputError } from "@/lib/errors";
import { FIELD_LIMITS } from "@/lib/exhibits/input";
import { LANGS } from "@/lib/i18n/locales";
import { scanErrorResponse } from "@/lib/scan/http";
import { createScanChats, withFallback } from "@/lib/scan/providers";
import { translateText } from "@/lib/scan/translate";

const bodySchema = z.object({
  lang: z.enum(LANGS),
  name: z.string().trim().min(1).max(FIELD_LIMITS.name.max),
  description: z.string().trim().min(1).max(FIELD_LIMITS.description.max),
  era: z.string().trim().max(FIELD_LIMITS.era).nullable(),
});

/** Machine translation into the other two of kk/ru/en (saved later as machine_translation, unverified). */
export async function POST(req: Request) {
  try {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new InputError(null, "Заполните название и описание перед переводом");
    const { value } = await withFallback(createScanChats(), (chat) => translateText(chat, parsed.data));
    return Response.json({ translations: value });
  } catch (error) {
    return scanErrorResponse(error, "Перевод");
  }
}
