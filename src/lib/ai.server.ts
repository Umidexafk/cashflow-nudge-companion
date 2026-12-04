import { streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";

/**
 * Runs a structured JSON request against the default model.
 * @param instructions - system instructions
 * @param input - the user input
 * @param name - schema name
 * @param schema - zod schema the answer must match
 * @returns the parsed answer
 */
export async function askJson<T>(instructions: string, input: string, name: string, schema: z.ZodType<T>): Promise<T> {
  const { $schema: _ignored, ...jsonSchema } = z.toJSONSchema(schema);
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions,
    input,
    text: { format: { type: "json_schema", name, schema: jsonSchema, strict: true } },
  });
  let text = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") {
      text += event.delta;
    }
  }
  return schema.parse(JSON.parse(text));
}
