/** Shared request/response helpers for the /api/scan routes: image input and readable errors. */
import { MissingEnvError } from "@/lib/config/env";
import { InputError } from "@/lib/errors";
import { BadModelOutputError } from "@/lib/scan/json-chat";
import { validatePhoto, type ImageType } from "@/lib/storage/image-type";

const MIME: Record<ImageType, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Validates an uploaded image by its bytes and returns it as a data: URL for a vision model. Throws InputError. */
export async function imageDataUrl(file: FormDataEntryValue | null, field: string): Promise<string> {
  if (!(file instanceof File) || file.size === 0) throw new InputError(field, "Добавьте фото");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = validatePhoto(bytes);
  if (!checked.ok) throw new InputError(field, checked.error);
  return `data:${MIME[checked.value]};base64,${Buffer.from(bytes).toString("base64")}`;
}

export interface ScanErrorBody {
  error: { field: string | null; message: string; missingEnv?: string };
}

/** Maps a failure to a response the wizard can show as is. Unknown errors are logged, not leaked. */
export function scanErrorResponse(error: unknown, action: string): Response {
  const body = (status: number, value: ScanErrorBody) => Response.json(value, { status });
  if (error instanceof InputError) return body(400, { error: { field: error.field, message: error.message } });
  if (error instanceof MissingEnvError) {
    return body(503, {
      error: {
        field: null,
        missingEnv: error.variable,
        message: `${action}: не задан ${error.variable} в файле .env (см. .env.example). Заполните поля вручную — публикация работает и без ключа, как и форма /admin/new.`,
      },
    });
  }
  if (error instanceof BadModelOutputError) {
    return body(502, { error: { field: null, message: `${action}: ${error.message}. Попробуйте ещё раз или заполните вручную.` } });
  }
  console.error(`scan: ${action} failed`, error);
  return body(502, {
    error: { field: null, message: `${action}: сервис ИИ не ответил. Попробуйте ещё раз или заполните поля вручную.` },
  });
}
