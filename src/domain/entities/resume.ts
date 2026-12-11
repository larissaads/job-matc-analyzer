import { validateDocumentText } from "../services/text-rules.js";

export interface Resume {
  readonly text: string;
}

export function createResume(text: string): Resume {
  return Object.freeze({ text: validateDocumentText("Resume", text) });
}
