import { describe, expect, it } from "vitest";
import { InvalidAnalysisError, InvalidInputError } from "../../../src/domain/errors.js";
import { cleanList, pickSuggestions } from "../../../src/domain/services/analysis-rules.js";
import { MIN_DOCUMENT_LENGTH, validateDocumentText } from "../../../src/domain/services/text-rules.js";

describe("cleanList", () => {
  it("trims, drops empty items and removes case-insensitive duplicates", () => {
    expect(cleanList(["  Docker ", "", "docker", "AWS", "   "])).toEqual(["Docker", "AWS"]);
  });

  it("caps the number of items", () => {
    expect(cleanList(["a", "b", "c", "d"], 2)).toEqual(["a", "b"]);
  });
});

describe("pickSuggestions", () => {
  it("keeps exactly 3 suggestions", () => {
    expect(pickSuggestions(["one", "two", "three", "four"])).toEqual(["one", "two", "three"]);
  });

  it("rejects fewer than 3 distinct suggestions", () => {
    expect(() => pickSuggestions(["one", "ONE", "two"])).toThrow(InvalidAnalysisError);
  });
});

describe("validateDocumentText", () => {
  it("returns the trimmed text", () => {
    const text = "x".repeat(MIN_DOCUMENT_LENGTH);
    expect(validateDocumentText("Resume", `  ${text}\n`)).toBe(text);
  });

  it("rejects texts that are too short, ignoring surrounding spaces", () => {
    const almost = " ".repeat(10) + "x".repeat(MIN_DOCUMENT_LENGTH - 1);
    expect(() => validateDocumentText("Resume", almost)).toThrow(InvalidInputError);
  });

  it("rejects texts that are too long", () => {
    expect(() => validateDocumentText("Job posting", "x".repeat(20_001))).toThrow(/at most/);
  });
});
