import { describe, expect, it } from "vitest";
import { InMemoryAnalysisRepository } from "../../../src/adapters/out/persistence/in-memory/in-memory-analysis.repository.js";
import { GetAnalysisHistory } from "../../../src/application/use-cases/get-analysis-history.js";
import { createMatchAnalysis } from "../../../src/domain/entities/match-analysis.js";
import { InvalidInputError } from "../../../src/domain/errors.js";

function analysisAt(id: string, isoDate: string) {
  return createMatchAnalysis({
    id,
    score: 60,
    strengths: [],
    gaps: [],
    suggestions: ["a", "b", "c"],
    provider: "fake",
    createdAt: new Date(isoDate),
  });
}

async function setup(count: number) {
  const repository = new InMemoryAnalysisRepository();
  for (let day = 1; day <= count; day++) {
    await repository.save(analysisAt(`id-${day}`, `2026-01-${String(day).padStart(2, "0")}T00:00:00Z`));
  }
  return new GetAnalysisHistory({ repository });
}

describe("GetAnalysisHistory", () => {
  it("lists analyses from the most recent", async () => {
    const history = await setup(3);
    const ids = (await history.execute()).map((analysis) => analysis.id);
    expect(ids).toEqual(["id-3", "id-2", "id-1"]);
  });

  it("returns at most 20 analyses by default", async () => {
    const history = await setup(25);
    expect(await history.execute()).toHaveLength(20);
  });

  it("honors a custom limit", async () => {
    const history = await setup(5);
    expect(await history.execute({ limit: 2 })).toHaveLength(2);
  });

  it.each([0, -1, 1.5, 101])("rejects limit %s", async (limit) => {
    const history = await setup(1);
    await expect(history.execute({ limit })).rejects.toThrow(InvalidInputError);
  });
});
