import type Anthropic from "@anthropic-ai/sdk";
import type OpenAI from "openai";
import { describe, expect, it, vi } from "vitest";
import { AnthropicLLMAdapter } from "../../../../src/adapters/out/llm/anthropic/anthropic-llm.adapter.js";
import { OllamaLLMAdapter } from "../../../../src/adapters/out/llm/ollama/ollama-llm.adapter.js";
import { OpenAILLMAdapter } from "../../../../src/adapters/out/llm/openai/openai-llm.adapter.js";
import { LLMResponseError, LLMUnavailableError } from "../../../../src/domain/errors.js";

/**
 * Offline checks of the provider-specific glue (request shape, response extraction).
 * The SDKs are replaced by stubs: no network, no API keys.
 */
const VALID = { score: 64, strengths: ["Node.js"], gaps: ["Kubernetes"], suggestions: ["a", "b", "c"] };
const input = { resume: "the resume", job: "the job" };

describe("AnthropicLLMAdapter", () => {
  it("sends the instructions as system prompt and reads the text blocks", async () => {
    const create = vi.fn().mockResolvedValue({
      content: [
        { type: "text", text: "```json\n" },
        { type: "text", text: `${JSON.stringify(VALID)}\n\`\`\`` },
      ],
    });
    const adapter = new AnthropicLLMAdapter({ messages: { create } } as unknown as Anthropic, "claude-test");

    await expect(adapter.analyze(input)).resolves.toEqual(VALID);
    expect(adapter.name).toBe("anthropic:claude-test");
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ model: "claude-test", system: expect.stringContaining("JSON") }),
    );
  });

  it("wraps SDK failures in LLMUnavailableError", async () => {
    const create = vi.fn().mockRejectedValue(new Error("401 invalid x-api-key"));
    const adapter = new AnthropicLLMAdapter({ messages: { create } } as unknown as Anthropic, "claude-test");

    await expect(adapter.analyze(input)).rejects.toThrow(LLMUnavailableError);
  });
});

describe("OpenAILLMAdapter", () => {
  it("uses JSON mode and reads the first choice", async () => {
    const create = vi.fn().mockResolvedValue({ choices: [{ message: { content: JSON.stringify(VALID) } }] });
    const adapter = new OpenAILLMAdapter({ chat: { completions: { create } } } as unknown as OpenAI, "gpt-test");

    await expect(adapter.analyze(input)).resolves.toEqual(VALID);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ response_format: { type: "json_object" } }));
  });

  it("retries once, then fails with LLMResponseError", async () => {
    const create = vi.fn().mockResolvedValue({ choices: [{ message: { content: "{}" } }] });
    const adapter = new OpenAILLMAdapter({ chat: { completions: { create } } } as unknown as OpenAI, "gpt-test");

    await expect(adapter.analyze(input)).rejects.toThrow(LLMResponseError);
    expect(create).toHaveBeenCalledTimes(2);
  });
});

describe("OllamaLLMAdapter", () => {
  it("posts to /api/chat in JSON format and reads message.content", async () => {
    const fetchStub = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: { content: JSON.stringify(VALID) } }), { status: 200 }),
    );
    const adapter = new OllamaLLMAdapter({ baseUrl: "http://ollama:11434", model: "llama-test", fetch: fetchStub });

    await expect(adapter.analyze(input)).resolves.toEqual(VALID);

    const [url, init] = fetchStub.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://ollama:11434/api/chat");
    expect(JSON.parse(init.body as string)).toMatchObject({ model: "llama-test", format: "json", stream: false });
  });

  it("turns HTTP errors into LLMUnavailableError", async () => {
    const fetchStub = vi.fn().mockResolvedValue(new Response("model not found", { status: 404 }));
    const adapter = new OllamaLLMAdapter({ baseUrl: "http://ollama:11434", model: "missing", fetch: fetchStub });

    await expect(adapter.analyze(input)).rejects.toThrow(/HTTP 404: model not found/);
  });
});
