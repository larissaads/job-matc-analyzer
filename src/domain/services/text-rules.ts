import { InvalidInputError } from "../errors.js";

export const MIN_DOCUMENT_LENGTH = 30;
export const MAX_DOCUMENT_LENGTH = 20_000;

/**
 * A resume or a job posting must have enough text to be analyzed,
 * and not so much that it becomes expensive or abusive to send to an LLM.
 * Returns the trimmed text.
 */
export function validateDocumentText(label: string, text: string): string {
  const trimmed = text.trim();

  if (trimmed.length < MIN_DOCUMENT_LENGTH) {
    throw new InvalidInputError(`${label} must have at least ${MIN_DOCUMENT_LENGTH} characters.`);
  }
  if (trimmed.length > MAX_DOCUMENT_LENGTH) {
    throw new InvalidInputError(`${label} must have at most ${MAX_DOCUMENT_LENGTH} characters.`);
  }

  return trimmed;
}
