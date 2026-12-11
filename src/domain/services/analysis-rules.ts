import { InvalidAnalysisError } from "../errors.js";

export const MAX_LIST_ITEMS = 8;
export const SUGGESTION_COUNT = 3;

export type Suggestions = readonly [string, string, string];

/** Trims items, drops empty ones, removes case-insensitive duplicates and caps the list size. */
export function cleanList(items: readonly string[], max: number = MAX_LIST_ITEMS): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of items) {
    const text = item.trim();
    const key = text.toLowerCase();
    if (text === "" || seen.has(key)) continue;

    seen.add(key);
    result.push(text);
    if (result.length === max) break;
  }

  return result;
}

/** An analysis always carries exactly 3 practical suggestions: extra ones are dropped, missing ones are an error. */
export function pickSuggestions(items: readonly string[]): Suggestions {
  const [first, second, third] = cleanList(items, SUGGESTION_COUNT);

  if (first === undefined || second === undefined || third === undefined) {
    throw new InvalidAnalysisError(`An analysis needs ${SUGGESTION_COUNT} distinct suggestions.`);
  }

  return [first, second, third];
}
