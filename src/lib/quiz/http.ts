/** Error → JSON response for /api/quiz. Same shape as the scan API: { error: { field, message, missingEnv? } }. */
import { MissingEnvError } from "@/lib/config/env";
import { InputError } from "@/lib/errors";
import { BadModelOutputError } from "@/lib/scan/json-chat";

export interface QuizErrorBody {
  error: { field: string | null; message: string; missingEnv?: string };
}

export function quizErrorResponse(error: unknown): Response {
  const body = (status: number, value: QuizErrorBody) =>
    Response.json(value, { status });
  if (error instanceof InputError)
    return body(400, { error: { field: error.field, message: error.message } });
  if (error instanceof MissingEnvError) {
    return body(503, {
      error: {
        field: null,
        missingEnv: error.variable,
        message: `Quiz: ${error.variable} is not set in .env (see .env.example)`,
      },
    });
  }
  if (error instanceof BadModelOutputError)
    return body(502, {
      error: { field: null, message: `Quiz: ${error.message}` },
    });
  console.error("quiz: generation failed", error);
  return body(502, {
    error: {
      field: null,
      message: "Quiz: the AI service did not answer, try again",
    },
  });
}
