import { InvalidAnalysisError } from "../errors.js";
import { cleanList, pickSuggestions, type Suggestions } from "../services/analysis-rules.js";
import { normalizeScore, scoreBand, type MatchBand } from "../services/score.js";

/** The result of comparing a resume with a job posting. Immutable once created. */
export interface MatchAnalysis {
  readonly id: string;
  /** Integer from 0 to 100. */
  readonly score: number;
  readonly band: MatchBand;
  readonly strengths: readonly string[];
  readonly gaps: readonly string[];
  readonly suggestions: Suggestions;
  /** Which engine produced the analysis, e.g. "fake" or "anthropic:<model>". */
  readonly provider: string;
  readonly createdAt: Date;
}

export interface MatchAnalysisProps {
  id: string;
  score: number;
  strengths: readonly string[];
  gaps: readonly string[];
  suggestions: readonly string[];
  provider: string;
  createdAt: Date;
}

/**
 * The only way to build a MatchAnalysis: applies every domain rule.
 * It is idempotent, so repositories can use it to rebuild stored analyses.
 */
export function createMatchAnalysis(props: MatchAnalysisProps): MatchAnalysis {
  if (props.id.trim() === "") throw new InvalidAnalysisError("An analysis needs an id.");
  if (props.provider.trim() === "") throw new InvalidAnalysisError("An analysis needs a provider.");
  if (Number.isNaN(props.createdAt.getTime())) throw new InvalidAnalysisError("An analysis needs a valid date.");

  const score = normalizeScore(props.score);

  return Object.freeze({
    id: props.id,
    score,
    band: scoreBand(score),
    strengths: Object.freeze(cleanList(props.strengths)),
    gaps: Object.freeze(cleanList(props.gaps)),
    suggestions: Object.freeze(pickSuggestions(props.suggestions)),
    provider: props.provider,
    createdAt: new Date(props.createdAt.getTime()),
  });
}
