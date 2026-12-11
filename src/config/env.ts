import { z } from "zod";

export class ConfigError extends Error {
  override name = "ConfigError";
}

const EnvSchema = z.object({
  LLM_PROVIDER: z.enum(["fake"]).default("fake"),
  STORAGE: z.enum(["memory"]).default("memory"),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export type LLMConfig = { provider: "fake" };

export type StorageConfig = { kind: "memory" };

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
    llm: { provider: vars.LLM_PROVIDER },
    storage: { kind: vars.STORAGE },
    http: { host: vars.HOST, port: vars.PORT, logLevel: vars.LOG_LEVEL },
  };
}
