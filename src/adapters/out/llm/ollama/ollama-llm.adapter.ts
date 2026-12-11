import type { LLMAnalysisInput, LLMPort, RawAnalysis } from "../../../../application/ports/out/llm.port.js";
import { ANALYSIS_INSTRUCTIONS, buildAnalysisRequest } from "../shared/prompt.js";
import { requestValidatedAnalysis } from "../shared/request-validated-analysis.js";

export interface OllamaAdapterOptions {
  baseUrl: string;
  model: string;
  /** Injectable for tests; defaults to the global fetch. */
  fetch?: typeof fetch;
  timeoutMs?: number;
}

interface OllamaChatResponse {
  message?: { content?: string };
}

/** LLMPort for a local model served by Ollama, over its plain HTTP API (no SDK). */
export class OllamaLLMAdapter implements LLMPort {
  readonly name: string;
  private readonly options: Required<OllamaAdapterOptions>;

  constructor(options: OllamaAdapterOptions) {
    this.options = { fetch: globalThis.fetch, timeoutMs: 120_000, ...options };
    this.name = `ollama:${options.model}`;
  }

  analyze(input: LLMAnalysisInput): Promise<RawAnalysis> {
    return requestValidatedAnalysis(this.name, async (feedback) => {
      const url = new URL("/api/chat", this.options.baseUrl);
      const response = await this.options.fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(this.options.timeoutMs),
        body: JSON.stringify({
          model: this.options.model,
          stream: false,
          format: "json",
          options: { temperature: 0 },
          messages: [
            { role: "system", content: ANALYSIS_INSTRUCTIONS },
            { role: "user", content: buildAnalysisRequest(input, feedback) },
          ],
        }),
      });

      if (!response.ok) {
        throw new Error(`Ollama answered HTTP ${response.status}: ${await response.text()}`);
      }

      const body = (await response.json()) as OllamaChatResponse;
      return body.message?.content ?? "";
    });
  }
}
