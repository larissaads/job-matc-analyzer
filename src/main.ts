/**
 * Composition root: the only place that knows every concrete class.
 * It reads the configuration, picks one adapter per port and wires them to the use cases.
 * No DI framework on purpose: the whole dependency graph is visible in this file.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { runCli } from "./adapters/in/cli/cli.js";
import { buildServer } from "./adapters/in/http/server.js";
import { AnthropicLLMAdapter } from "./adapters/out/llm/anthropic/anthropic-llm.adapter.js";
import { FakeLLMAdapter } from "./adapters/out/llm/fake/fake-llm.adapter.js";
import { OllamaLLMAdapter } from "./adapters/out/llm/ollama/ollama-llm.adapter.js";
import { OpenAILLMAdapter } from "./adapters/out/llm/openai/openai-llm.adapter.js";
import { InMemoryAnalysisRepository } from "./adapters/out/persistence/in-memory/in-memory-analysis.repository.js";
import { JsonFileAnalysisRepository } from "./adapters/out/persistence/json-file/json-file-analysis.repository.js";
import type { AnalyzeMatchUseCase } from "./application/ports/in/analyze-match.use-case.js";
import type { GetAnalysisHistoryUseCase } from "./application/ports/in/get-analysis-history.use-case.js";
import type { AnalysisRepositoryPort } from "./application/ports/out/analysis-repository.port.js";
import type { LLMPort } from "./application/ports/out/llm.port.js";
import { AnalyzeMatch } from "./application/use-cases/analyze-match.js";
import { GetAnalysisHistory } from "./application/use-cases/get-analysis-history.js";
import { loadConfig, type AppConfig, type LLMConfig, type StorageConfig } from "./config/env.js";

export interface Application {
  analyzeMatch: AnalyzeMatchUseCase;
  getAnalysisHistory: GetAnalysisHistoryUseCase;
  llm: LLMPort;
}

export function createLLM(config: LLMConfig): LLMPort {
  switch (config.provider) {
    case "fake":
      return new FakeLLMAdapter();
    case "anthropic":
      return AnthropicLLMAdapter.create({ apiKey: config.apiKey, model: config.model });
    case "openai":
      return OpenAILLMAdapter.create({ apiKey: config.apiKey, model: config.model });
    case "ollama":
      return new OllamaLLMAdapter({ baseUrl: config.baseUrl, model: config.model });
  }
}

export function createRepository(config: StorageConfig): AnalysisRepositoryPort {
  switch (config.kind) {
    case "memory":
      return new InMemoryAnalysisRepository();
    case "json":
      return new JsonFileAnalysisRepository(config.path);
  }
}

export function compose(config: AppConfig): Application {
  const llm = createLLM(config.llm);
  const repository = createRepository(config.storage);

  return {
    llm,
    analyzeMatch: new AnalyzeMatch({ llm, repository, now: () => new Date(), generateId: randomUUID }),
    getAnalysisHistory: new GetAnalysisHistory({ repository }),
  };
}

async function startHttpServer(app: Application, config: AppConfig): Promise<void> {
  const server = buildServer({ ...app, logger: { level: config.http.logLevel } });

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => void server.close());
  }

  await server.listen({ host: config.http.host, port: config.http.port });
  server.log.info({ llm: app.llm.name, storage: config.storage.kind }, "Job Match Analyzer is ready");
}

async function main(args: string[]): Promise<void> {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const config = loadConfig();
  const app = compose(config);

  const [command = "serve", ...rest] = args;
  switch (command) {
    case "serve":
      return startHttpServer(app, config);
    case "cli":
      process.exitCode = await runCli(rest, { analyzeMatch: app.analyzeMatch });
      return;
    default:
      console.error(`Unknown command "${command}". Available: serve (default), cli`);
      process.exitCode = 2;
  }
}

const isEntryPoint = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
