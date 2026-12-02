/**
 * One small seam between the scan features and a chat model: "send a prompt (and maybe an image),
 * get JSON text back". Features take a JsonChat, so tests pass a stub and never touch the network.
 */

export interface JsonChatRequest {
  system: string;
  text: string;
  /** data: URL of an image for vision models. */
  imageDataUrl?: string;
  /** JSON Schema of the answer; OpenAI enforces it (strict), other providers get it in the prompt. */
  schemaName: string;
  schema: Record<string, unknown>;
}

export type JsonChat = (request: JsonChatRequest) => Promise<string>;

/** The model answered, but not with usable JSON. Shown to the curator as a retryable failure. */
export class BadModelOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadModelOutputError";
  }
}

/**
 * Parses a model answer as JSON. Providers without schema enforcement sometimes wrap the object
 * in ```json fences or a sentence, so the outermost {...} is taken.
 */
export function parseJsonAnswer(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        // fall through
      }
    }
    throw new BadModelOutputError("Модель вернула не JSON");
  }
}
