import type { RawAnalysis } from "../../../../application/ports/out/llm.port.js";
import { DomainError, LLMResponseError, LLMUnavailableError } from "../../../../domain/errors.js";
import { parseRawAnalysis } from "./raw-analysis.schema.js";

/** One call to the model. `feedback` explains why the previous answer was rejected, if any. */
export type ModelCall = (feedback?: string) => Promise<string>;

export const MAX_ATTEMPTS = 2;

/**
 * Calls the model, validates the answer with Zod and retries once with feedback.
 * Network/SDK failures become LLMUnavailableError; two invalid answers become LLMResponseError.
 */
export async function requestValidatedAnalysis(provider: string, callModel: ModelCall): Promise<RawAnalysis> {
  let feedback: string | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let text: string;
    try {
      text = await callModel(feedback);
    } catch (error) {
      if (error instanceof DomainError) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      throw new LLMUnavailableError(`${provider} could not complete the request: ${reason}`, { cause: error });
    }

    const result = parseRawAnalysis(text);
    if (result.success) return result.data;
    feedback = result.error;
  }

  throw new LLMResponseError(
    `${provider} returned an invalid analysis ${MAX_ATTEMPTS} times. Last problem: ${feedback}`,
  );
}
