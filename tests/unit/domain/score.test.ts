import { describe, expect, it } from "vitest";
import { InvalidAnalysisError } from "../../../src/domain/errors.js";
import { normalizeScore, scoreBand } from "../../../src/domain/services/score.js";

describe("normalizeScore", () => {
  it.each([
    [0, 0],
    [100, 100],
    [73.4, 73],
    [73.5, 74],
    [-12, 0],
    [180, 100],
  ])("normalizes %s to %s", (raw, expected) => {
    expect(normalizeScore(raw)).toBe(expected);
  });

  it("reads values between 0 and 1 as fractions", () => {
    expect(normalizeScore(0.82)).toBe(82);
    expect(normalizeScore(1)).toBe(1);
  });

  it("rejects non-finite numbers", () => {
    expect(() => normalizeScore(Number.NaN)).toThrow(InvalidAnalysisError);
    expect(() => normalizeScore(Number.POSITIVE_INFINITY)).toThrow(InvalidAnalysisError);
  });
});

describe("scoreBand", () => {
  it.each([
    [100, "strong"],
    [75, "strong"],
    [74, "partial"],
    [50, "partial"],
    [49, "weak"],
    [0, "weak"],
  ] as const)("labels %s as %s", (score, band) => {
    expect(scoreBand(score)).toBe(band);
  });
});
