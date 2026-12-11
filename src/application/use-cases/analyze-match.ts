import { createJobPosting } from "../../domain/entities/job-posting.js";
import { createMatchAnalysis, type MatchAnalysis } from "../../domain/entities/match-analysis.js";
import { createResume } from "../../domain/entities/resume.js";
import type { AnalyzeMatchCommand, AnalyzeMatchUseCase } from "../ports/in/analyze-match.use-case.js";
import type { AnalysisRepositoryPort } from "../ports/out/analysis-repository.port.js";
import type { LLMPort } from "../ports/out/llm.port.js";

export interface AnalyzeMatchDependencies {
  llm: LLMPort;
  repository: AnalysisRepositoryPort;
  /** Injected so the core has no hidden dependency on the clock or on Node's crypto. */
  now: () => Date;
  generateId: () => string;
}

export class AnalyzeMatch implements AnalyzeMatchUseCase {
  private readonly deps: AnalyzeMatchDependencies;

  constructor(deps: AnalyzeMatchDependencies) {
    this.deps = deps;
  }

  async execute(command: AnalyzeMatchCommand): Promise<MatchAnalysis> {
    // 1. Validate the input with domain rules before spending an LLM call.
    const resume = createResume(command.resume);
    const job = createJobPosting(command.job);

    // 2. Ask the engine, whatever it is.
    const raw = await this.deps.llm.analyze({ resume: resume.text, job: job.text });

    // 3. Apply domain rules to the raw answer, then persist.
    const analysis = createMatchAnalysis({
      ...raw,
      id: this.deps.generateId(),
      provider: this.deps.llm.name,
      createdAt: this.deps.now(),
    });

    await this.deps.repository.save(analysis);
    return analysis;
  }
}
