import type { MatchAnalysis } from "../../../domain/entities/match-analysis.js";

/** Ordering promised by AnalysisRepositoryPort.list: most recent first; for equal dates, the last saved first. */
export function newestFirst(items: readonly MatchAnalysis[]): MatchAnalysis[] {
  return [...items].reverse().sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
