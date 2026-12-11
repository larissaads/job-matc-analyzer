import type { MatchAnalysis } from "../../../domain/entities/match-analysis.js";

export interface AnalyzeMatchCommand {
  resume: string;
  job: string;
}

/** Driving port: what the outside world (HTTP, CLI...) can ask the application to do. */
export interface AnalyzeMatchUseCase {
  execute(command: AnalyzeMatchCommand): Promise<MatchAnalysis>;
}
