import { describe, expect, it } from "vitest";
import type { LLMPort } from "../../src/application/ports/out/llm.port.js";
import { createMatchAnalysis } from "../../src/domain/entities/match-analysis.js";
import { normalizeScore } from "../../src/domain/services/score.js";
import { JOB_BACKEND, RESUME_MATCHING, RESUME_UNRELATED } from "../fixtures/documents.js";

export interface ContractOptions {
  /** Skip the suite (e.g. no API key in the environment). */
  skip?: boolean;
  /** Real providers need more than Vitest's default 5 s. */
  timeoutMs?: number;
}

/**
 * Behaviour every LLMPort implementation must have, whatever the provider.
 * The same suite runs against the fake and against every real adapter.
 */
export function describeLLMPortContract(label: string, createAdapter: () => LLMPort, options: ContractOptions = {}) {
  const timeout = options.timeoutMs ?? 5_000;

  describe.skipIf(options.skip ?? false)(`LLMPort contract: ${label}`, () => {
    it("has a non-empty name to identify the provider", () => {
      expect(createAdapter().name.trim()).not.toBe("");
    });

    it(
      "returns a raw analysis the domain accepts",
      async () => {
        const raw = await createAdapter().analyze({ resume: RESUME_MATCHING, job: JOB_BACKEND });

        expect(Number.isFinite(raw.score)).toBe(true);
        expect(raw.suggestions.length).toBeGreaterThanOrEqual(3);
        for (const item of [...raw.strengths, ...raw.gaps, ...raw.suggestions]) {
          expect(typeof item).toBe("string");
        }
        expect(() =>
          createMatchAnalysis({ ...raw, id: "contract", provider: "contract", createdAt: new Date() }),
        ).not.toThrow();
      },
      timeout,
    );

    it(
      "scores a matching resume higher than an unrelated one",
      async () => {
        const adapter = createAdapter();
        const matching = await adapter.analyze({ resume: RESUME_MATCHING, job: JOB_BACKEND });
        const unrelated = await adapter.analyze({ resume: RESUME_UNRELATED, job: JOB_BACKEND });

        expect(normalizeScore(matching.score)).toBeGreaterThan(normalizeScore(unrelated.score));
      },
      timeout * 2,
    );
  });
}
