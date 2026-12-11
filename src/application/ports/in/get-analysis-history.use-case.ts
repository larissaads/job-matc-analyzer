import type { MatchAnalysis } from "../../../domain/entities/match-analysis.js";

export interface GetAnalysisHistoryQuery {
  limit?: number;
}

/** Driving port: list past analyses, most recent first. */
export interface GetAnalysisHistoryUseCase {
  execute(query?: GetAnalysisHistoryQuery): Promise<MatchAnalysis[]>;
}
