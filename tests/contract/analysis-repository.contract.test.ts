import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { InMemoryAnalysisRepository } from "../../src/adapters/out/persistence/in-memory/in-memory-analysis.repository.js";
import { JsonFileAnalysisRepository } from "../../src/adapters/out/persistence/json-file/json-file-analysis.repository.js";
import type { AnalysisRepositoryPort } from "../../src/application/ports/out/analysis-repository.port.js";
import { createMatchAnalysis } from "../../src/domain/entities/match-analysis.js";

function analysis(id: string, isoDate: string) {
  return createMatchAnalysis({
    id,
    score: 81,
    strengths: ["Node.js"],
    gaps: ["Kubernetes"],
    suggestions: ["one", "two", "three"],
    provider: "fake",
    createdAt: new Date(isoDate),
  });
}

let tempDir: string;
beforeEach(async () => {
  tempDir = await mkdtemp(join(tmpdir(), "job-match-"));
});
afterEach(async () => {
  await rm(tempDir, { recursive: true, force: true });
});

/** Same behaviour expected from every AnalysisRepositoryPort implementation. */
describe.each([
  ["in-memory", (): AnalysisRepositoryPort => new InMemoryAnalysisRepository()],
  ["json-file", (): AnalysisRepositoryPort => new JsonFileAnalysisRepository(join(tempDir, "nested", "analyses.json"))],
])("AnalysisRepositoryPort contract: %s", (_, createRepository) => {
  it("starts empty", async () => {
    expect(await createRepository().list()).toEqual([]);
  });

  it("returns what was saved, equal to the original", async () => {
    const repository = createRepository();
    const saved = analysis("a", "2026-02-01T10:00:00.000Z");

    await repository.save(saved);

    expect(await repository.list()).toEqual([saved]);
  });

  it("lists the most recent first and honors the limit", async () => {
    const repository = createRepository();
    await repository.save(analysis("old", "2026-01-01T00:00:00.000Z"));
    await repository.save(analysis("new", "2026-03-01T00:00:00.000Z"));
    await repository.save(analysis("mid", "2026-02-01T00:00:00.000Z"));

    expect((await repository.list()).map((a) => a.id)).toEqual(["new", "mid", "old"]);
    expect((await repository.list({ limit: 1 })).map((a) => a.id)).toEqual(["new"]);
  });

  it("does not lose concurrent saves", async () => {
    const repository = createRepository();
    await Promise.all(["1", "2", "3", "4", "5"].map((id) => repository.save(analysis(id, "2026-01-01T00:00:00.000Z"))));

    expect(await repository.list()).toHaveLength(5);
  });
});

describe("JsonFileAnalysisRepository", () => {
  it("keeps analyses across instances (i.e. across restarts)", async () => {
    const path = join(tempDir, "analyses.json");
    await new JsonFileAnalysisRepository(path).save(analysis("persisted", "2026-01-01T00:00:00.000Z"));

    const [restored] = await new JsonFileAnalysisRepository(path).list();
    expect(restored?.id).toBe("persisted");
    expect(restored?.createdAt).toBeInstanceOf(Date);
  });

  it("fails clearly when the file is corrupted", async () => {
    const path = join(tempDir, "analyses.json");
    await writeFile(path, "{ not json", "utf8");

    await expect(new JsonFileAnalysisRepository(path).list()).rejects.toThrow(/is corrupted/);
  });
});
