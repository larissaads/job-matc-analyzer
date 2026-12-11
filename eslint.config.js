// @ts-check
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Architecture boundaries.
 *
 * The core (domain + application) may only use relative imports that stay inside the core.
 * Anything else (npm packages, Node built-ins, adapters, config, the composition root)
 * is an infrastructure detail and breaks the build.
 */
const coreMustStayPure = {
  regex: "^(?!\\.{1,2}/)",
  message:
    "The core (domain/application) must not depend on npm packages or Node built-ins. Define a port and implement it in an adapter.",
};

const coreMustNotReachOut = {
  group: ["**/adapters/**", "**/config/**", "**/main", "**/main.js"],
  message: "The core must not import adapters, config or the composition root. Dependencies point inwards.",
};

const domainMustNotKnowApplication = {
  group: ["**/application/**"],
  message: "The domain is the innermost layer: it must not import from application.",
};

export default defineConfig(
  { ignores: ["dist/", "coverage/", "data/", "node_modules/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    files: ["src/application/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [coreMustStayPure, coreMustNotReachOut] }],
    },
  },
  {
    files: ["src/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [coreMustStayPure, coreMustNotReachOut, domainMustNotKnowApplication] },
      ],
    },
  },
);
