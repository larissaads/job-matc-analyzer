import Anthropic from "@anthropic-ai/sdk";
import type { LLMAnalysisInput, LLMPort, RawAnalysis } from "../../../../application/ports/out/llm.port.js";
import { ANALYSIS_INSTRUCTIONS, buildAnalysisRequest } from "../shared/prompt.js";
import { requestValidatedAnalysis } from "../shared/request-validated-analysis.js";

export interface AnthropicAdapterOptions {
  apiKey: string;
  model: string;
}

/** LLMPort implemented with the official Anthropic SDK (Messages API). */
export class AnthropicLLMAdapter implements LLMPort {
  readonly name: string;
  private readonly client: Anthropic;
  private readonly model: string;

  /** Receives a ready client so tests can pass a stub. Use `create` in production code. */
  constructor(client: Anthropic, model: string) {
    this.client = client;
    this.model = model;
    this.name = `anthropic:${model}`;
  }

  static create(options: AnthropicAdapterOptions): AnthropicLLMAdapter {
    return new AnthropicLLMAdapter(new Anthropic({ apiKey: options.apiKey, timeout: 60_000 }), options.model);
  }

  analyze(input: LLMAnalysisInput): Promise<RawAnalysis> {
    return requestValidatedAnalysis(this.name, async (feedback) => {
      const message = await this.client.messages.create({
        model: this.model,
        max_tokens: 2048,
        system: ANALYSIS_INSTRUCTIONS,
        messages: [{ role: "user", content: buildAnalysisRequest(input, feedback) }],
      });

      return message.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");
    });
  }
}
