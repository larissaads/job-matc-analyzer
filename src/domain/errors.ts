/**
 * Domain errors. Adapters translate them to their own language
 * (HTTP status codes, CLI exit codes...), so the core never needs to know about transports.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}

/** The resume or the job posting given by the user breaks a domain rule. */
export class InvalidInputError extends DomainError {
  readonly code = "INVALID_INPUT";
}

/** An analysis does not satisfy the domain invariants (e.g. fewer than 3 suggestions). */
export class InvalidAnalysisError extends DomainError {
  readonly code = "INVALID_ANALYSIS";
}

/** The analysis engine answered, but with something that could not be turned into an analysis. */
export class LLMResponseError extends DomainError {
  readonly code = "LLM_INVALID_RESPONSE";
}

/** The analysis engine could not be reached or refused the request. */
export class LLMUnavailableError extends DomainError {
  readonly code = "LLM_UNAVAILABLE";
}
