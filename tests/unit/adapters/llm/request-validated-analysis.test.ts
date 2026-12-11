import { describe, expect, it } from "vitest";
import { FakeLLMAdapter } from "../../../../src/adapters/out/llm/fake/fake-llm.adapter.js";
import { buildAnalysisRequest } from "../../../../src/adapters/out/llm/shared/prompt.js";
import { parseRawAnalysis } from "../../../../src/adapters/out/llm/shared/raw-analysis.schema.js";
import { requestValidatedAnalysis } from "../../../../src/adapters/out/llm/shared/request-validated-analysis.js";
import { LLMResponseError, LLMUnavailableError } from "../../../../src/domain/errors.js";

const VALID = { score: 70, strengths: ["s"], gaps: ["g"], suggestions: ["1", "2", "3"] };
const input = { resume: "resume text", job: "job text" };

describe("parseRawAnalysis", () => {
  it("accepts JSON wrapped in a markdown fence", () => {
    const result = parseRawAnalysis("Here you go:\n```json\n" + JSON.stringify(VALID) + "\n```");
    expect(result).toEqual({ success: true, data: VALID });
  });

  it("explains what is wrong with an invalid shape", () => {
    const result = parseRawAnalysis(JSON.stringify({ ...VALID, suggestions: ["only one"] }));
    expect(result.success).toBe(false);
    expect(!result.success && result.error).toMatch(/at least 3/);
  });
});

describe("validation and retry (through the fake adapter)", () => {
  it("retries once when the first answer is invalid", async () => {
    const llm = new FakeLLMAdapter({ responses: ["{ broken", VALID] });

    await expect(llm.analyze(input)).resolves.toEqual(VALID);
    expect(llm.calls).toBe(2);
  });

  it("gives up with a clear domain error after the second invalid answer", async () => {
    const llm = new FakeLLMAdapter({ responses: [{ score: "high" }, { score: "very high" }, VALID] });

    await expect(llm.analyze(input)).rejects.toThrow(LLMResponseError);
    await expect(new FakeLLMAdapter({ responses: ["x", "y"] }).analyze(input)).rejects.toThrow(
      /fake returned an invalid analysis 2 times/,
    );
    expect(llm.calls).toBe(2);
  });

  it("turns transport failures into LLMUnavailableError without retrying", async () => {
    const llm = new FakeLLMAdapter({ responses: [new Error("connection refused"), VALID] });

    await expect(llm.analyze(input)).rejects.toThrow(LLMUnavailableError);
    expect(llm.calls).toBe(1);
  });

  it("sends the rejection reason to the model on the retry", async () => {
    const feedbacks: (string | undefined)[] = [];
    await requestValidatedAnalysis("test", async (feedback) => {
      feedbacks.push(feedback);
      return feedbacks.length === 1 ? "no json here" : JSON.stringify(VALID);
    });

    expect(feedbacks).toEqual([undefined, "the answer does not contain a JSON object"]);
    expect(buildAnalysisRequest(input, feedbacks[1])).toContain("Your previous answer was rejected");
  });
});
