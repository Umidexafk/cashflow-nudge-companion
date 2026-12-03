import { streamResponse } from "@lovable.dev/ai-gateway";

/** Runs a structured JSON request against the default model and returns the parsed object. */
export async function askJson(instructions: string, input: string, name: string, schema: Record<string, unknown>): Promise<unknown> {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions,
    input,
    text: { format: { type: "json_schema", name, schema, strict: true } },
  });
  let text = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") {
      text += event.delta;
    }
  }
  return JSON.parse(text);
}
