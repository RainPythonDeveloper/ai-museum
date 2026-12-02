/** Readable error responses for POST /api/guide, in the visitor's language. */
import { MissingEnvError } from "@/lib/config/env";
import { GUIDE_NOT_CONFIGURED, GUIDE_UNAVAILABLE } from "@/lib/guide/messages";
import type { Lang } from "@/lib/i18n/locales";

export interface GuideErrorBody {
  error: { field: string | null; message: string; missingEnv?: string };
}

export function guideErrorResponse(error: unknown, lang: Lang): Response {
  if (error instanceof MissingEnvError) {
    const body: GuideErrorBody = {
      error: { field: null, missingEnv: error.variable, message: `${GUIDE_NOT_CONFIGURED[lang]}: ${error.variable} (.env)` },
    };
    return Response.json(body, { status: 503 });
  }
  console.error("guide: answer failed", error instanceof Error ? error.message : error);
  const body: GuideErrorBody = { error: { field: null, message: GUIDE_UNAVAILABLE[lang] } };
  return Response.json(body, { status: 502 });
}
