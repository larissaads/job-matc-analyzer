import { describe, expect, it } from "vitest";
import { runCli, USAGE } from "../../src/adapters/in/cli/cli.js";
import { FakeLLMAdapter } from "../../src/adapters/out/llm/fake/fake-llm.adapter.js";
import { InMemoryAnalysisRepository } from "../../src/adapters/out/persistence/in-memory/in-memory-analysis.repository.js";
import { AnalyzeMatch } from "../../src/application/use-cases/analyze-match.js";

function setup(llm = new FakeLLMAdapter()) {
  const out: string[] = [];
  const err: string[] = [];
  const analyzeMatch = new AnalyzeMatch({
    llm,
    repository: new InMemoryAnalysisRepository(),
    now: () => new Date("2026-01-01T00:00:00Z"),
    generateId: () => "cli-test",
  });
  const run = (args: string[]) =>
    runCli(args, { analyzeMatch, stdout: (t) => out.push(t), stderr: (t) => err.push(t) });
  return { run, out, err };
}

const EXAMPLES = ["examples/resume.txt", "examples/job-posting.txt"];

describe("CLI adapter", () => {
  it("prints a readable analysis of the example files", async () => {
    const { run, out } = setup();

    expect(await run(EXAMPLES)).toBe(0);
    expect(out.join("\n")).toMatch(/^Match score: \d+\/100 \((strong|partial|weak)\)/);
    expect(out.join("\n")).toContain("Suggestions\n  1. ");
  });

  it("prints JSON with --json", async () => {
    const { run, out } = setup();

    expect(await run([...EXAMPLES, "--json"])).toBe(0);
    expect(JSON.parse(out.join(""))).toMatchObject({ id: "cli-test", provider: "fake" });
  });

  it("shows usage when arguments are missing", async () => {
    const { run, err } = setup();

    expect(await run(["only-one.txt"])).toBe(2);
    expect(err).toEqual([USAGE]);
  });

  it("reports unreadable files", async () => {
    const { run, err } = setup();

    expect(await run(["missing.txt", "examples/job-posting.txt"])).toBe(1);
    expect(err[0]).toMatch(/Could not read the input files/);
  });

  it("reports domain errors with their code", async () => {
    const { run, err } = setup(new FakeLLMAdapter({ responses: ["nope", "nope"] }));

    expect(await run(EXAMPLES)).toBe(1);
    expect(err[0]).toMatch(/^LLM_INVALID_RESPONSE: /);
  });
});
