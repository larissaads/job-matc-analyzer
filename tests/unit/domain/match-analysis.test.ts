import { describe, expect, it } from "vitest";
import { createMatchAnalysis, type MatchAnalysisProps } from "../../../src/domain/entities/match-analysis.js";
import { InvalidAnalysisError } from "../../../src/domain/errors.js";

const props: MatchAnalysisProps = {
  id: "analysis-1",
  score: 0.78,
  strengths: ["TypeScript", " typescript ", "Node.js"],
  gaps: ["Kubernetes"],
  suggestions: ["Add metrics", "Mention Docker", "Shorten summary", "Extra one"],
  provider: "fake",
  createdAt: new Date("2026-01-01T10:00:00Z"),
};

describe("createMatchAnalysis", () => {
  it("applies every domain rule to the raw values", () => {
    const analysis = createMatchAnalysis(props);

    expect(analysis).toMatchObject({
      id: "analysis-1",
      score: 78,
      band: "strong",
      strengths: ["TypeScript", "Node.js"],
      gaps: ["Kubernetes"],
      suggestions: ["Add metrics", "Mention Docker", "Shorten summary"],
      provider: "fake",
    });
  });

  it("is idempotent, so stored analyses can be rebuilt", () => {
    const once = createMatchAnalysis(props);
    expect(createMatchAnalysis(once)).toEqual(once);
  });

  it("is immutable", () => {
    const analysis = createMatchAnalysis(props);
    expect(Object.isFrozen(analysis)).toBe(true);
    expect(Object.isFrozen(analysis.strengths)).toBe(true);
  });

  it.each([
    ["an empty id", { id: " " }],
    ["an empty provider", { provider: "" }],
    ["an invalid date", { createdAt: new Date("not a date") }],
    ["fewer than 3 suggestions", { suggestions: ["only one"] }],
  ])("rejects %s", (_, override) => {
    expect(() => createMatchAnalysis({ ...props, ...override })).toThrow(InvalidAnalysisError);
  });
});
