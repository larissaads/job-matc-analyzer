import { InvalidInputError } from "../../domain/errors.js";
import type { MatchAnalysis } from "../../domain/entities/match-analysis.js";
import type {
  GetAnalysisHistoryQuery,
  GetAnalysisHistoryUseCase,
} from "../ports/in/get-analysis-history.use-case.js";
import type { AnalysisRepositoryPort } from "../ports/out/analysis-repository.port.js";

export const DEFAULT_HISTORY_LIMIT = 20;
export const MAX_HISTORY_LIMIT = 100;

export class GetAnalysisHistory implements GetAnalysisHistoryUseCase {
  private readonly repository: AnalysisRepositoryPort;

  constructor(deps: { repository: AnalysisRepositoryPort }) {
    this.repository = deps.repository;
  }

  async execute(query: GetAnalysisHistoryQuery = {}): Promise<MatchAnalysis[]> {
    const limit = query.limit ?? DEFAULT_HISTORY_LIMIT;

    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_HISTORY_LIMIT) {
      throw new InvalidInputError(`limit must be an integer from 1 to ${MAX_HISTORY_LIMIT}.`);
    }

    return this.repository.list({ limit });
  }
}
