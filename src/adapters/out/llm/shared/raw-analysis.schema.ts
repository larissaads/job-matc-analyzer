import { z } from "zod";
import type { RawAnalysis } from "../../../../application/ports/out/llm.port.js";

/** The JSON shape every LLM adapter must extract from its model's answer. */
export const RawAnalysisSchema = z.object({
  score: z.number(),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  suggestions: z.array(z.string()).min(3, "suggestions must have at least 3 items"),
}) satisfies z.ZodType<RawAnalysis>;

export type ParseResult = { success: true; data: RawAnalysis } | { success: false; error: string };

/** Accepts plain JSON or JSON wrapped in a markdown code fence (a frequent model habit). */
export function parseRawAnalysis(text: string): ParseResult {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) {
    return { success: false, error: "the answer does not contain a JSON object" };
  }

  let json: unknown;
  try {
    json = JSON.parse(text.slice(start, end + 1));
  } catch {
    return { success: false, error: "the answer is not valid JSON" };
  }

  const result = RawAnalysisSchema.safeParse(json);
  return result.success
    ? { success: true, data: result.data }
    : { success: false, error: z.prettifyError(result.error) };
}
