import { z } from "zod";

export class ConfigError extends Error {
  override name = "ConfigError";
}

export const DEFAULT_MODELS = {
  anthropic: "claude-opus-5-5",
  openai: "gpt-5.4-mini",
  ollama: "llama3.2",
} as const;

const EnvSchema = z
  .object({
    LLM_PROVIDER: z.enum(["fake", "anthropic", "openai", "ollama"]).default("fake"),
    STORAGE: z.enum(["memory", "json"]).default("memory"),
    JSON_STORAGE_PATH: z.string().default("data/analyses.json"),

    ANTHROPIC_API_KEY: z.string().optional(),
    ANTHROPIC_MODEL: z.string().default(DEFAULT_MODELS.anthropic),
    OPENAI_API_KEY: z.string().optional(),
    OPENAI_MODEL: z.string().default(DEFAULT_MODELS.openai),
    OLLAMA_BASE_URL: z.url().default("http://localhost:11434"),
    OLLAMA_MODEL: z.string().default(DEFAULT_MODELS.ollama),

    HOST: z.string().default("127.0.0.1"),
    PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  })
  .superRefine((vars, ctx) => {
    if (vars.LLM_PROVIDER === "anthropic" && !vars.ANTHROPIC_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["ANTHROPIC_API_KEY"], message: "is required when LLM_PROVIDER=anthropic" });
    }
    if (vars.LLM_PROVIDER === "openai" && !vars.OPENAI_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["OPENAI_API_KEY"], message: "is required when LLM_PROVIDER=openai" });
    }
  });

export type LLMConfig =
  | { provider: "fake" }
  | { provider: "anthropic"; apiKey: string; model: string }
  | { provider: "openai"; apiKey: string; model: string }
  | { provider: "ollama"; baseUrl: string; model: string };

export type StorageConfig = { kind: "memory" } | { kind: "json"; path: string };

export interface HttpConfig {
  host: string;
  port: number;
  logLevel: string;
}

export interface AppConfig {
  llm: LLMConfig;
  storage: StorageConfig;
  http: HttpConfig;
}

type EnvVars = z.infer<typeof EnvSchema>;

function toLLMConfig(vars: EnvVars): LLMConfig {
  switch (vars.LLM_PROVIDER) {
    case "fake":
      return { provider: "fake" };
    case "anthropic":
      return { provider: "anthropic", apiKey: vars.ANTHROPIC_API_KEY ?? "", model: vars.ANTHROPIC_MODEL };
    case "openai":
      return { provider: "openai", apiKey: vars.OPENAI_API_KEY ?? "", model: vars.OPENAI_MODEL };
    case "ollama":
      return { provider: "ollama", baseUrl: vars.OLLAMA_BASE_URL, model: vars.OLLAMA_MODEL };
  }
}

/** Reads and validates environment variables. Empty values (e.g. `KEY=` copied from .env.example) count as unset. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const defined = Object.fromEntries(
    Object.entries(env).filter(([, value]) => value !== undefined && value.trim() !== ""),
  );

  const parsed = EnvSchema.safeParse(defined);
  if (!parsed.success) {
    throw new ConfigError(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  }

  const vars = parsed.data;
  return {
    llm: toLLMConfig(vars),
    storage: vars.STORAGE === "json" ? { kind: "json", path: vars.JSON_STORAGE_PATH } : { kind: "memory" },
    http: { host: vars.HOST, port: vars.PORT, logLevel: vars.LOG_LEVEL },
  };
}
