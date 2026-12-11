import { validateDocumentText } from "../services/text-rules.js";

export interface JobPosting {
  readonly text: string;
}

export function createJobPosting(text: string): JobPosting {
  return Object.freeze({ text: validateDocumentText("Job posting", text) });
}
