import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

/**
 * Proves that the lint rule protecting the hexagon actually fires.
 * Files are virtual: nothing is written to disk.
 */
const eslint = new ESLint();

async function restrictedImports(filePath: string, code: string): Promise<number> {
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages.filter((message) => message.ruleId === "no-restricted-imports").length ?? 0;
}

describe("architecture boundaries", () => {
  it.each([
    ["an AI SDK", "@anthropic-ai/sdk"],
    ["fastify", "fastify"],
    ["zod", "zod"],
    ["a Node built-in", "node:fs"],
    ["an adapter", "../../adapters/out/llm/fake/fake-llm.adapter.js"],
    ["the config", "../../config/env.js"],
  ])("forbids the application layer from importing %s", async (_, specifier) => {
    const code = `import * as forbidden from "${specifier}";\nexport { forbidden };\n`;
    expect(await restrictedImports("src/application/use-cases/example.ts", code)).toBe(1);
  });

  it("forbids the domain from importing the application layer", async () => {
    const code = `import type { LLMPort } from "../../application/ports/out/llm.port.js";\nexport type X = LLMPort;\n`;
    expect(await restrictedImports("src/domain/entities/example.ts", code)).toBe(1);
  });

  it("allows the application layer to import the domain", async () => {
    const code = `import { createResume } from "../../domain/entities/resume.js";\nexport { createResume };\n`;
    expect(await restrictedImports("src/application/use-cases/example.ts", code)).toBe(0);
  });

  it("allows adapters to use SDKs and the core", async () => {
    const code = `import { z } from "zod";\nimport type { LLMPort } from "../../../../application/ports/out/llm.port.js";\nexport type X = LLMPort;\nexport { z };\n`;
    expect(await restrictedImports("src/adapters/out/llm/example/example.ts", code)).toBe(0);
  });
});
