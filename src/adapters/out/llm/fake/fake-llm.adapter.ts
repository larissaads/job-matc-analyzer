import type { LLMAnalysisInput, LLMPort, RawAnalysis } from "../../../../application/ports/out/llm.port.js";
import { requestValidatedAnalysis } from "../shared/request-validated-analysis.js";
import { findSkills } from "./skills.js";

/**
 * A scripted answer for tests: a raw model text, an object (sent as JSON)
 * or an Error (simulates a network failure).
 */
export type ScriptedResponse = string | object | Error;

export interface FakeLLMOptions {
  /** When given, answers are returned in order instead of using the keyword heuristic. */
  responses?: ScriptedResponse[];
}

/**
 * Deterministic, offline "LLM". By default it compares a fixed list of skills found
 * in the job posting with the ones found in the resume. It is not AI: it exists so the
 * project runs without API keys and so tests never touch the network.
 *
 * Its answers go through the same validation + retry pipeline as the real adapters.
 */
export class FakeLLMAdapter implements LLMPort {
  readonly name = "fake";
  private readonly script: ScriptedResponse[] | undefined;
  private callCount = 0;

  constructor(options: FakeLLMOptions = {}) {
    this.script = options.responses ? [...options.responses] : undefined;
  }

  /** How many times the "model" was called (useful to assert retries). */
  get calls(): number {
    return this.callCount;
  }

  analyze(input: LLMAnalysisInput): Promise<RawAnalysis> {
    return requestValidatedAnalysis(this.name, async () => {
      this.callCount++;
      const response = this.script ? this.nextScripted() : heuristicAnalysis(input);
      if (response instanceof Error) throw response;
      return typeof response === "string" ? response : JSON.stringify(response);
    });
  }

  private nextScripted(): ScriptedResponse {
    const response = this.script?.shift();
    if (response === undefined) throw new Error("FakeLLMAdapter: no scripted response left");
    return response;
  }
}

function heuristicAnalysis(input: LLMAnalysisInput): RawAnalysis {
  const required = findSkills(input.job);
  const offered = new Set(findSkills(input.resume));
  const matched = required.filter((skill) => offered.has(skill));
  const missing = required.filter((skill) => !offered.has(skill));

  const score = required.length === 0 ? 50 : (matched.length / required.length) * 100;

  return {
    score,
    strengths: matched.map((skill) => `Mentions ${skill}, which the job asks for.`),
    gaps: missing.map((skill) => `The job mentions ${skill}, but the resume does not.`),
    suggestions: [
      missing[0]
        ? `If you have experience with ${missing[0]}, add a concrete example of it.`
        : "Quantify your main achievements (numbers, scale, impact).",
      missing[1]
        ? `If you have worked with ${missing[1]}, make it visible in your experience section.`
        : "Mirror the job posting's wording for the skills you already have.",
      matched[0]
        ? `Bring your ${matched[0]} experience closer to the top of the resume.`
        : "Add a short summary at the top that targets this role.",
    ],
  };
}
