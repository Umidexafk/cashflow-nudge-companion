import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { AI_MODEL, validatedJson } from "./ai-safety";
import type { JsonResult } from "./ai-safety";

/** One streamed attempt; no automatic replay, timer or cancellation. */
export async function askJson<T>(instructions: string, input: string, name: string, schema: z.ZodType<T>, runId: string): Promise<JsonResult<T>> {
  let failure: string | null = null;
  const result = await validatedJson(async () => {
    try {
      const { $schema: _ignored, ...jsonSchema } = z.toJSONSchema(schema);
      const stream = await streamResponse({
        model: AI_MODEL, instructions, input,
        text: { format: { type: "json_schema", name, schema: jsonSchema, strict: true } },
      }, { maxRetries: 0, runId });
      let text = "";
      let completed = false;
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") { text += event.delta; }
        if (event.type === "response.completed") { completed = true; }
      }
      if (!completed) { throw new Error("Incomplete stream"); }
      return text;
    } catch (error) {
      failure = error instanceof GatewayError ? `AI ${error.code}; outcome ${error.outcome}; log ${error.ids?.logId ?? "unavailable"}` : "AI application or response failure";
      throw error;
    }
  }, schema);
  return { ...result, reason: failure ?? result.reason };
}
