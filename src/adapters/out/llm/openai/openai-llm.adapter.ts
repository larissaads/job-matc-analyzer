import OpenAI from "openai";
import type { LLMAnalysisInput, LLMPort, RawAnalysis } from "../../../../application/ports/out/llm.port.js";
import { ANALYSIS_INSTRUCTIONS, buildAnalysisRequest } from "../shared/prompt.js";
import { requestValidatedAnalysis } from "../shared/request-validated-analysis.js";

export interface OpenAIAdapterOptions {
  apiKey: string;
  model: string;
}

/** LLMPort implemented with the official OpenAI SDK (Chat Completions in JSON mode). */
export class OpenAILLMAdapter implements LLMPort {
  readonly name: string;
  private readonly client: OpenAI;
  private readonly model: string;

  /** Receives a ready client so tests can pass a stub. Use `create` in production code. */
  constructor(client: OpenAI, model: string) {
    this.client = client;
    this.model = model;
    this.name = `openai:${model}`;
  }

  static create(options: OpenAIAdapterOptions): OpenAILLMAdapter {
    return new OpenAILLMAdapter(new OpenAI({ apiKey: options.apiKey, timeout: 60_000 }), options.model);
  }

  analyze(input: LLMAnalysisInput): Promise<RawAnalysis> {
    return requestValidatedAnalysis(this.name, async (feedback) => {
      const completion = await this.client.chat.completions.create({
        model: this.model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: ANALYSIS_INSTRUCTIONS },
          { role: "user", content: buildAnalysisRequest(input, feedback) },
        ],
      });

      return completion.choices[0]?.message.content ?? "";
    });
  }
}
