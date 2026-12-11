import type {
  AnalysisRepositoryPort,
  ListAnalysesOptions,
} from "../../../../application/ports/out/analysis-repository.port.js";
import type { MatchAnalysis } from "../../../../domain/entities/match-analysis.js";
import { newestFirst } from "../newest-first.js";

/** Keeps analyses in the process memory. Lost on restart; ideal for tests and demos. */
export class InMemoryAnalysisRepository implements AnalysisRepositoryPort {
  private readonly items: MatchAnalysis[] = [];

  async save(analysis: MatchAnalysis): Promise<void> {
    this.items.push(analysis);
  }

  async list(options: ListAnalysesOptions = {}): Promise<MatchAnalysis[]> {
    return newestFirst(this.items).slice(0, options.limit);
  }
}
