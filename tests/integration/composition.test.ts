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

  it.each([
    [{ LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "test-key" }, "anthropic:claude-opus-5-5"],
    [{ LLM_PROVIDER: "openai", OPENAI_API_KEY: "test-key", OPENAI_MODEL: "gpt-custom" }, "openai:gpt-custom"],
    [{ LLM_PROVIDER: "ollama" }, "ollama:llama3.2"],
  ])("picks the LLM adapter from the environment only: %o", (env, expectedName) => {
    expect(compose(loadConfig(env)).llm.name).toBe(expectedName);
  });

  it("picks the repository from the environment only", () => {
    expect(loadConfig({ STORAGE: "json" }).storage).toEqual({ kind: "json", path: "data/analyses.json" });
    expect(loadConfig({ STORAGE: "json", JSON_STORAGE_PATH: "/tmp/x.json" }).storage).toEqual({
      kind: "json",
      path: "/tmp/x.json",
    });
  });

  it.each(["anthropic", "openai"])("requires an API key for %s", (provider) => {
    expect(() => loadConfig({ LLM_PROVIDER: provider })).toThrow(/API_KEY/);
  });

  it("rejects unknown providers with a clear message", () => {
    expect(() => loadConfig({ LLM_PROVIDER: "skynet" })).toThrow(ConfigError);
    expect(() => loadConfig({ LLM_PROVIDER: "skynet" })).toThrow(/LLM_PROVIDER/);
  });
});
