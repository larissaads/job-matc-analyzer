import { readFile } from "node:fs/promises";
import type { AnalyzeMatchUseCase } from "../../../application/ports/in/analyze-match.use-case.js";
import type { MatchAnalysis } from "../../../domain/entities/match-analysis.js";
import { DomainError } from "../../../domain/errors.js";

export const USAGE = "Usage: npm run cli -- <resume.txt> <job-posting.txt> [--json]";

export interface CliDependencies {
  analyzeMatch: AnalyzeMatchUseCase;
  readTextFile?: (path: string) => Promise<string>;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
}

/** Driving adapter: turns command-line arguments into a use case call. Returns the exit code. */
export async function runCli(args: string[], deps: CliDependencies): Promise<number> {
  const read = deps.readTextFile ?? ((path: string) => readFile(path, "utf8"));
  const stdout = deps.stdout ?? ((text: string) => console.log(text));
  const stderr = deps.stderr ?? ((text: string) => console.error(text));

  const asJson = args.includes("--json");
  const files = args.filter((arg) => arg !== "--json");
  const [resumePath, jobPath] = files;

  if (files.length !== 2 || resumePath === undefined || jobPath === undefined) {
    stderr(USAGE);
    return 2;
  }

  let resume: string;
  let job: string;
  try {
    [resume, job] = await Promise.all([read(resumePath), read(jobPath)]);
  } catch (error) {
    stderr(`Could not read the input files: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }

  try {
    const analysis = await deps.analyzeMatch.execute({ resume, job });
    stdout(asJson ? JSON.stringify(analysis, null, 2) : formatAnalysis(analysis));
    return 0;
  } catch (error) {
    if (error instanceof DomainError) {
      stderr(`${error.code}: ${error.message}`);
      return 1;
    }
    throw error;
  }
}

export function formatAnalysis(analysis: MatchAnalysis): string {
  const section = (title: string, items: readonly string[], bullet: (index: number) => string) =>
    [title, ...(items.length > 0 ? items.map((item, i) => `  ${bullet(i)} ${item}`) : ["  (none)"])].join("\n");

  return [
    `Match score: ${analysis.score}/100 (${analysis.band})`,
    `Provider:    ${analysis.provider}`,
    "",
    section("Strengths", analysis.strengths, () => "+"),
    "",
    section("Gaps", analysis.gaps, () => "-"),
    "",
    section("Suggestions", analysis.suggestions, (i) => `${i + 1}.`),
  ].join("\n");
}
