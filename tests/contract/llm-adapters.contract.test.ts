import { AnthropicLLMAdapter } from "../../src/adapters/out/llm/anthropic/anthropic-llm.adapter.js";
import { FakeLLMAdapter } from "../../src/adapters/out/llm/fake/fake-llm.adapter.js";
import { OllamaLLMAdapter } from "../../src/adapters/out/llm/ollama/ollama-llm.adapter.js";
import { OpenAILLMAdapter } from "../../src/adapters/out/llm/openai/openai-llm.adapter.js";
import { DEFAULT_MODELS } from "../../src/config/env.js";
import { describeLLMPortContract } from "./llm-port.contract.js";

const env = process.env;
const REAL_PROVIDER_TIMEOUT = 90_000;

// Always runs: no network, deterministic.
describeLLMPortContract("fake", () => new FakeLLMAdapter());

// Real providers run only when their credentials are in the environment; otherwise they are skipped.
describeLLMPortContract(
  "anthropic",
  () => AnthropicLLMAdapter.create({ apiKey: env.ANTHROPIC_API_KEY ?? "", model: env.ANTHROPIC_MODEL || DEFAULT_MODELS.anthropic }),
  { skip: !env.ANTHROPIC_API_KEY, timeoutMs: REAL_PROVIDER_TIMEOUT },
);

describeLLMPortContract(
  "openai",
  () => OpenAILLMAdapter.create({ apiKey: env.OPENAI_API_KEY ?? "", model: env.OPENAI_MODEL || DEFAULT_MODELS.openai }),
  { skip: !env.OPENAI_API_KEY, timeoutMs: REAL_PROVIDER_TIMEOUT },
);

// Ollama has no API key: it runs when OLLAMA_BASE_URL points to a running server.
describeLLMPortContract(
  "ollama",
  () => new OllamaLLMAdapter({ baseUrl: env.OLLAMA_BASE_URL ?? "", model: env.OLLAMA_MODEL || DEFAULT_MODELS.ollama }),
  { skip: !env.OLLAMA_BASE_URL, timeoutMs: REAL_PROVIDER_TIMEOUT },
);
