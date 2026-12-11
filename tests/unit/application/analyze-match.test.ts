import { describe, expect, it } from "vitest";
import { FakeLLMAdapter } from "../../../src/adapters/out/llm/fake/fake-llm.adapter.js";
import { InMemoryAnalysisRepository } from "../../../src/adapters/out/persistence/in-memory/in-memory-analysis.repository.js";
import type { LLMPort } from "../../../src/application/ports/out/llm.port.js";
import { AnalyzeMatch } from "../../../src/application/use-cases/analyze-match.js";
import { InvalidInputError, LLMResponseError } from "../../../src/domain/errors.js";
import { JOB_BACKEND, RESUME_MATCHING, RESUME_UNRELATED } from "../../fixtures/documents.js";

const NOW = new Date("2026-03-01T12:00:00Z");

function setup(llm: LLMPort = new FakeLLMAdapter()) {
  const repository = new InMemoryAnalysisRepository();
  const useCase = new AnalyzeMatch({ llm, repository, now: () => NOW, generateId: () => "id-1" });
  return { useCase, repository };
}

describe("AnalyzeMatch", () => {
  it("returns an analysis built from the LLM answer and saves it", async () => {
    const { useCase, repository } = setup();

    const analysis = await useCase.execute({ resume: RESUME_MATCHING, job: JOB_BACKEND });

    expect(analysis).toMatchObject({ id: "id-1", provider: "fake", createdAt: NOW });
    expect(analysis.score).toBeGreaterThanOrEqual(75);
    expect(analysis.band).toBe("strong");
    expect(analysis.gaps).toEqual(["The job mentions Kubernetes, but the resume does not."]);
    expect(analysis.suggestions).toHaveLength(3);
    expect(await repository.list()).toEqual([analysis]);
  });

  it("scores an unrelated resume lower", async () => {
    const { useCase } = setup();

    const matching = await useCase.execute({ resume: RESUME_MATCHING, job: JOB_BACKEND });
    const unrelated = await useCase.execute({ resume: RESUME_UNRELATED, job: JOB_BACKEND });

    expect(unrelated.score).toBeLessThan(matching.score);
    expect(unrelated.band).toBe("weak");
  });

  it("validates the input before calling the LLM", async () => {
    const llm = new FakeLLMAdapter();
    const { useCase } = setup(llm);

    await expect(useCase.execute({ resume: "too short", job: JOB_BACKEND })).rejects.toThrow(InvalidInputError);
    expect(llm.calls).toBe(0);
  });

  it("normalizes whatever the LLM returns using domain rules", async () => {
    const llm = new FakeLLMAdapter({
      responses: [{ score: 0.9, strengths: ["A", "a"], gaps: [], suggestions: ["1", "2", "3", "4"] }],
    });
    const { useCase } = setup(llm);

    const analysis = await useCase.execute({ resume: RESUME_MATCHING, job: JOB_BACKEND });

    expect(analysis).toMatchObject({ score: 90, strengths: ["A"], suggestions: ["1", "2", "3"] });
  });

  it("does not save anything when the LLM keeps answering garbage", async () => {
    const llm = new FakeLLMAdapter({ responses: ["not json", "still not json"] });
    const { useCase, repository } = setup(llm);

    await expect(useCase.execute({ resume: RESUME_MATCHING, job: JOB_BACKEND })).rejects.toThrow(LLMResponseError);
    expect(await repository.list()).toEqual([]);
  });
});
