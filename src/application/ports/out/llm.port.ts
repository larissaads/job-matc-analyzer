/**
 * What any analysis engine must give back, before domain rules are applied.
 * Deliberately provider-agnostic: no SDK type ever crosses this line.
 */
export interface RawAnalysis {
  /** The engine's own score, not yet normalized. */
  score: number;
  strengths: string[];
  gaps: string[];
  suggestions: string[];
}

export interface LLMAnalysisInput {
  resume: string;
  job: string;
}

/**
 * Driven port: the core asks "analyze this", adapters decide how
 * (Anthropic, OpenAI, a local Ollama model or a deterministic fake).
 *
 * Implementations must resolve with a valid RawAnalysis or reject with
 * LLMResponseError / LLMUnavailableError from the domain.
 */
export interface LLMPort {
  /** Identifies the engine, e.g. "fake" or "anthropic:<model>". Stored with each analysis. */
  readonly name: string;
  analyze(input: LLMAnalysisInput): Promise<RawAnalysis>;
}
