import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../../src/config/env.js";
import { compose } from "../../src/main.js";

describe("composition root", () => {
  it("defaults to the fake LLM and in-memory storage, so the project runs without API keys", () => {
    const config = loadConfig({});

    expect(config.llm).toEqual({ provider: "fake" });
    expect(config.storage).toEqual({ kind: "memory" });
    expect(compose(config).llm.name).toBe("fake");
  });

  it("treats empty variables as unset", () => {
    expect(loadConfig({ LLM_PROVIDER: "", STORAGE: "  " }).llm.provider).toBe("fake");
  });

  it("rejects unknown providers with a clear message", () => {
    expect(() => loadConfig({ LLM_PROVIDER: "skynet" })).toThrow(ConfigError);
    expect(() => loadConfig({ LLM_PROVIDER: "skynet" })).toThrow(/LLM_PROVIDER/);
  });
});
