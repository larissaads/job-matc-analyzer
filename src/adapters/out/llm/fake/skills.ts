/** Small, fixed skill dictionary used by the fake adapter. Label first, then aliases. */
const SKILLS: ReadonlyArray<readonly [label: string, ...aliases: string[]]> = [
  ["TypeScript", "typescript"],
  ["JavaScript", "javascript"],
  ["Node.js", "node.js", "nodejs", "node"],
  ["React", "react"],
  ["Angular", "angular"],
  ["Vue", "vue", "vue.js"],
  ["Python", "python"],
  ["Java", "java"],
  ["C#", "c#"],
  [".NET", ".net"],
  ["SQL", "sql"],
  ["PostgreSQL", "postgresql", "postgres"],
  ["MySQL", "mysql"],
  ["MongoDB", "mongodb"],
  ["Redis", "redis"],
  ["Docker", "docker"],
  ["Kubernetes", "kubernetes", "k8s"],
  ["AWS", "aws"],
  ["Azure", "azure"],
  ["GCP", "gcp", "google cloud"],
  ["Terraform", "terraform"],
  ["CI/CD", "ci/cd", "github actions"],
  ["Git", "git"],
  ["REST APIs", "rest api", "rest apis", "restful"],
  ["GraphQL", "graphql"],
  ["Microservices", "microservices"],
  ["Automated testing", "unit tests", "automated tests", "tdd", "jest", "vitest"],
  ["Kafka", "kafka"],
  ["Linux", "linux"],
  ["LLMs", "llm", "llms", "openai", "anthropic"],
  ["Machine learning", "machine learning"],
  ["Hexagonal architecture", "hexagonal", "ports and adapters", "clean architecture"],
  ["Agile", "agile", "scrum", "kanban"],
  ["English", "english"],
  ["Leadership", "leadership", "mentoring"],
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/** "node" must not match inside "nodes", "java" must not match "javascript", "node.js." at the end of a sentence is fine. */
function aliasPattern(alias: string): RegExp {
  return new RegExp(`(?<![a-z0-9+#.])${escapeRegExp(alias)}(?![a-z0-9+#]|\\.[a-z0-9])`, "i");
}

const MATCHERS = SKILLS.map(([label, ...aliases]) => ({
  label,
  patterns: aliases.map(aliasPattern),
}));

/** Skill labels found in the text, in dictionary order. */
export function findSkills(text: string): string[] {
  return MATCHERS.filter(({ patterns }) => patterns.some((pattern) => pattern.test(text))).map(
    ({ label }) => label,
  );
}
