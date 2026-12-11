import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { z } from "zod";
import type { AnalyzeMatchUseCase } from "../../../application/ports/in/analyze-match.use-case.js";
import type { GetAnalysisHistoryUseCase } from "../../../application/ports/in/get-analysis-history.use-case.js";
import type { MatchAnalysis } from "../../../domain/entities/match-analysis.js";
import { DomainError } from "../../../domain/errors.js";

export interface HttpDependencies {
  analyzeMatch: AnalyzeMatchUseCase;
  getAnalysisHistory: GetAnalysisHistoryUseCase;
  logger?: FastifyServerOptions["logger"];
}

const AnalyzeMatchBody = z.object({
  resume: z.string({ error: "resume must be a string" }),
  job: z.string({ error: "job must be a string" }),
});

const HistoryQuery = z.object({
  limit: z.coerce.number({ error: "limit must be a number" }).optional(),
});

/** Domain error code -> HTTP status. The core never knows about HTTP. */
const STATUS_BY_DOMAIN_CODE: Record<string, number> = {
  INVALID_INPUT: 400,
  INVALID_ANALYSIS: 502,
  LLM_INVALID_RESPONSE: 502,
  LLM_UNAVAILABLE: 503,
};

class RequestValidationError extends Error {}

function parseRequest<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value ?? {});
  if (!result.success) throw new RequestValidationError(z.prettifyError(result.error));
  return result.data;
}

/** Public JSON contract of an analysis, decoupled from the entity. */
export function toAnalysisResponse(analysis: MatchAnalysis) {
  return {
    id: analysis.id,
    score: analysis.score,
    band: analysis.band,
    strengths: analysis.strengths,
    gaps: analysis.gaps,
    suggestions: analysis.suggestions,
    provider: analysis.provider,
    createdAt: analysis.createdAt.toISOString(),
  };
}

/** Driving adapter: HTTP requests in, use case calls out. */
export function buildServer(deps: HttpDependencies): FastifyInstance {
  const app = Fastify({ logger: deps.logger ?? false, bodyLimit: 256 * 1024 });

  app.get("/health", async () => ({ status: "ok" }));

  app.post("/analyses", async (request, reply) => {
    const command = parseRequest(AnalyzeMatchBody, request.body);
    const analysis = await deps.analyzeMatch.execute(command);
    return reply.code(201).send(toAnalysisResponse(analysis));
  });

  app.get("/analyses", async (request) => {
    const query = parseRequest(HistoryQuery, request.query);
    const analyses = await deps.getAnalysisHistory.execute(query);
    return { items: analyses.map(toAnalysisResponse) };
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof RequestValidationError) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: error.message } });
    }

    if (error instanceof DomainError) {
      const status = STATUS_BY_DOMAIN_CODE[error.code] ?? 500;
      if (status >= 500) request.log.warn({ err: error }, "analysis failed");
      return reply.code(status).send({ error: { code: error.code, message: error.message } });
    }

    // Errors raised by Fastify itself (malformed JSON, body too large...) carry their own 4xx status.
    const fastifyError = error as { statusCode?: number; code?: string; message?: string };
    if (fastifyError.statusCode !== undefined && fastifyError.statusCode < 500) {
      return reply.code(fastifyError.statusCode).send({
        error: { code: fastifyError.code ?? "BAD_REQUEST", message: fastifyError.message ?? "Bad request" },
      });
    }

    request.log.error({ err: error }, "unexpected error");
    return reply.code(500).send({ error: { code: "INTERNAL_ERROR", message: "Internal server error" } });
  });

  return app;
}
