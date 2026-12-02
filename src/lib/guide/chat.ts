import "server-only";
import type OpenAI from "openai";
import type { JsonChat } from "@/lib/scan/json-chat";

/**
 * The guide's model call: strict JSON schema like /scan, but temperature 0. With the default
 * temperature the same off-topic question was refused on one run and answered with unrelated
 * facts on the next; a guide that "never invents" has to be repeatable.
 */
export function guideJsonChat(client: OpenAI, model: string): JsonChat {
  return async (request) => {
    const completion = await client.chat.completions.create({
      model,
      temperature: 0,
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.text },
      ],
      response_format: { type: "json_schema", json_schema: { name: request.schemaName, schema: request.schema, strict: true } },
    });
    const message = completion.choices[0]?.message;
    if (message?.refusal) throw new Error(`Model refused: ${message.refusal}`);
    return message?.content ?? "";
  };
}
