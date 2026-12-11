import type { MatchAnalysis } from "../../../domain/entities/match-analysis.js";

export interface ListAnalysesOptions {
  limit?: number;
}

/** Driven port: where analyses are kept (memory, a JSON file, a database...). */
export interface AnalysisRepositoryPort {
  save(analysis: MatchAnalysis): Promise<void>;
  /** Most recent first. */
  list(options?: ListAnalysesOptions): Promise<MatchAnalysis[]>;
}
