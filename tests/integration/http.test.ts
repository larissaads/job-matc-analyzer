import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildServer } from "../../src/adapters/in/http/server.js";
import { FakeLLMAdapter } from "../../src/adapters/out/llm/fake/fake-llm.adapter.js";
import { InMemoryAnalysisRepository } from "../../src/adapters/out/persistence/in-memory/in-memory-analysis.repository.js";
import { AnalyzeMatch } from "../../src/application/use-cases/analyze-match.js";
import { GetAnalysisHistory } from "../../src/application/use-cases/get-analysis-history.js";
import { JOB_BACKEND, RESUME_MATCHING, RESUME_UNRELATED } from "../fixtures/documents.js";

let server: FastifyInstance | undefined;
let sequence = 0;

function setup(llm = new FakeLLMAdapter()) {
  const repository = new InMemoryAnalysisRepository();
  server = buildServer({
    analyzeMatch: new AnalyzeMatch({
      llm,
      repository,
      now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, ++sequence)),
      generateId: () => `id-${sequence}`,
    }),
    getAnalysisHistory: new GetAnalysisHistory({ repository }),
  });
  return server;
}

afterEach(async () => {
  await server?.close();
});

describe("HTTP adapter", () => {
  it("GET /health answers ok", async () => {
    const response = await setup().inject({ method: "GET", url: "/health" });
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("POST /analyses returns 201 with the analysis", async () => {
    const response = await setup().inject({
      method: "POST",
      url: "/analyses",
      payload: { resume: RESUME_MATCHING, job: JOB_BACKEND },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      id: expect.any(String),
      score: expect.any(Number),
      band: "strong",
      provider: "fake",
      createdAt: expect.stringMatching(/^2026-01-01T/),
    });
    expect(response.json().suggestions).toHaveLength(3);
  });

  it("GET /analyses lists the history, most recent first, with a limit", async () => {
    const app = setup();
    for (const resume of [RESUME_MATCHING, RESUME_UNRELATED]) {
      await app.inject({ method: "POST", url: "/analyses", payload: { resume, job: JOB_BACKEND } });
    }

    const all = await app.inject({ method: "GET", url: "/analyses" });
    const limited = await app.inject({ method: "GET", url: "/analyses?limit=1" });

    expect(all.json().items.map((item: { band: string }) => item.band)).toEqual(["weak", "strong"]);
    expect(limited.json().items).toHaveLength(1);
  });

  it.each([
    ["a missing field", { resume: RESUME_MATCHING }, "VALIDATION_ERROR"],
    ["a wrong type", { resume: RESUME_MATCHING, job: 42 }, "VALIDATION_ERROR"],
    ["a text too short for the domain", { resume: "short", job: JOB_BACKEND }, "INVALID_INPUT"],
  ])("POST /analyses returns 400 for %s", async (_, payload, code) => {
    const response = await setup().inject({ method: "POST", url: "/analyses", payload });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe(code);
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await setup().inject({
      method: "POST",
      url: "/analyses",
      headers: { "content-type": "application/json" },
      payload: "{ not json",
    });
    expect(response.statusCode).toBe(400);
  });

  it("returns 400 for an invalid history limit", async () => {
    const response = await setup().inject({ method: "GET", url: "/analyses?limit=0" });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("INVALID_INPUT");
  });

  it("returns 502 when the LLM keeps answering invalid data", async () => {
    const response = await setup(new FakeLLMAdapter({ responses: ["?", "?"] })).inject({
      method: "POST",
      url: "/analyses",
      payload: { resume: RESUME_MATCHING, job: JOB_BACKEND },
    });

    expect(response.statusCode).toBe(502);
    expect(response.json().error.code).toBe("LLM_INVALID_RESPONSE");
  });

  it("returns 503 when the LLM cannot be reached", async () => {
    const response = await setup(new FakeLLMAdapter({ responses: [new Error("ECONNREFUSED")] })).inject({
      method: "POST",
      url: "/analyses",
      payload: { resume: RESUME_MATCHING, job: JOB_BACKEND },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe("LLM_UNAVAILABLE");
  });
});
