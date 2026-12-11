import { InvalidAnalysisError } from "../errors.js";

export const MIN_SCORE = 0;
export const MAX_SCORE = 100;

export type MatchBand = "strong" | "partial" | "weak";

/**
 * Turns whatever score the analysis engine produced into an integer from 0 to 100.
 *
 * - Values strictly between 0 and 1 are read as fractions (0.82 -> 82),
 *   a common way for models to express a percentage.
 * - Values out of range are clamped; decimals are rounded.
 */
export function normalizeScore(raw: number): number {
  if (!Number.isFinite(raw)) {
    throw new InvalidAnalysisError(`Score must be a finite number, received ${raw}.`);
  }

  const asPercentage = raw > 0 && raw < 1 ? raw * 100 : raw;
  const clamped = Math.min(MAX_SCORE, Math.max(MIN_SCORE, asPercentage));
  return Math.round(clamped);
}

/** Business reading of a score, so every adapter labels it the same way. */
export function scoreBand(score: number): MatchBand {
  if (score >= 75) return "strong";
  if (score >= 50) return "partial";
  return "weak";
}
