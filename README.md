# Job Match Analyzer

> 🇧🇷 [Leia em português](README.pt-BR.md)

Job Match Analyzer compares a resume with a job posting and returns a structured analysis: a match score (0–100), the candidate's strengths for the role, the gaps (requirements the resume does not show) and three practical suggestions to improve the resume for that job.

It is a small project built to show **hexagonal architecture (ports and adapters) applied to an AI application**: the LLM is just one adapter among others, and you can swap Anthropic, OpenAI, a local Ollama model or an offline fake with an environment variable, without touching a line of code.

## Architecture

```mermaid
flowchart LR
  subgraph driving["Driving adapters"]
    HTTP["HTTP API<br/>(Fastify)"]
    CLI["CLI"]
  end

  subgraph core["Core: no framework, no SDK, no I/O"]
    direction TB
    IN(["Inbound ports<br/>AnalyzeMatchUseCase<br/>GetAnalysisHistoryUseCase"])
    UC["Use cases<br/>AnalyzeMatch · GetAnalysisHistory"]
    DOMAIN["Domain<br/>Resume · JobPosting · MatchAnalysis<br/>score and analysis rules"]
    OUT(["Outbound ports<br/>LLMPort<br/>AnalysisRepositoryPort"])
    IN --> UC
    UC --> DOMAIN
    UC --> OUT
  end

  subgraph driven["Driven adapters"]
    direction TB
    ANTHROPIC["Anthropic SDK"]
    OPENAI["OpenAI SDK"]
    OLLAMA["Ollama (HTTP)"]
    FAKE["Fake (offline)"]
    MEMORY["In-memory"]
    JSON["JSON file"]
  end

  HTTP --> IN
  CLI --> IN
  ANTHROPIC -. implements .-> OUT
  OPENAI -. implements .-> OUT
  OLLAMA -. implements .-> OUT
  FAKE -. implements .-> OUT
  MEMORY -. implements .-> OUT
  JSON -. implements .-> OUT

  MAIN["main.ts<br/>composition root"] -. wires .-> driving
  MAIN -. wires .-> driven
```

Dependencies always point inwards. `domain/` and `application/` cannot import adapters, config, Node built-ins or any npm package (not even Zod). An ESLint rule enforces this and fails the build otherwise, and [a test](tests/architecture/boundaries.test.ts) proves that the rule fires.

```
src/
  domain/              pure business rules: entities, score normalization, analysis rules, errors
  application/
    ports/in/          use cases offered to the outside world
    ports/out/         what the core needs: LLMPort, AnalysisRepositoryPort
    use-cases/         AnalyzeMatch, GetAnalysisHistory
  adapters/
    in/http/           Fastify routes
    in/cli/            terminal command
    out/llm/           anthropic/ · openai/ · ollama/ · fake/ · shared/ (Zod schema, prompt, retry)
    out/persistence/   in-memory/ · json-file/
  config/              environment variables, validated
  main.ts              composition root: picks one adapter per port and wires everything by hand
```

## Why hexagonal?

The model is the most volatile part of an AI product. Providers, model names, prices and SDKs change every few months, and teams often want to compare vendors or move to a local model for cost or privacy. Here the business question ("how well does this resume match this job?") lives in the core. The LLM is an infrastructure detail behind a small port:

```ts
interface LLMPort {
  readonly name: string;
  analyze(input: { resume: string; job: string }): Promise<RawAnalysis>;
}
```

This gives:

- **Swappable providers.** Each adapter owns its prompt format, its SDK and its response parsing. No Anthropic or OpenAI type crosses into the core.
- **One place for business rules.** Whatever the model answers (`0.82`, `140`, duplicated items, five suggestions), the domain normalizes it the same way: integer score from 0 to 100, a band (`strong`, `partial`, `weak`), clean lists, exactly three suggestions.
- **Untrusted output treated as untrusted.** Every model answer is validated with Zod. If it is invalid, the adapter retries once and sends the reason back to the model. If the second answer is also invalid, it throws a clear domain error (`LLM_INVALID_RESPONSE`, HTTP 502).
- **Fast, offline tests.** Use cases are tested with a deterministic fake adapter. A shared contract suite runs the same checks against every LLM adapter, and the real ones run only when their API key is present.
- **No magic.** There is no DI framework. [`src/main.ts`](src/main.ts) shows the whole dependency graph in one file.

## Getting started

Requirements: Node.js 22 or newer.

```bash
git clone <this-repo> && cd job-match-analyzer
npm install
```

The default mode uses the **fake** adapter and **in-memory** storage, so everything works without an API key. The fake is not AI: it compares a fixed list of skills found in the job posting with the ones found in the resume.

### CLI

```bash
npm run cli -- examples/resume.txt examples/job-posting.txt
npm run cli -- examples/resume.txt examples/job-posting.txt --json
```

```text
Match score: 57/100 (partial)
Provider:    fake

Strengths
  + Mentions TypeScript, which the job asks for.
  + Mentions Node.js, which the job asks for.
  ...

Gaps
  - The job mentions Kubernetes, but the resume does not.
  - The job mentions AWS, but the resume does not.
  ...

Suggestions
  1. If you have experience with Kubernetes, add a concrete example of it.
  2. If you have worked with AWS, make it visible in your experience section.
  3. Bring your TypeScript experience closer to the top of the resume.
```

### HTTP API

```bash
npm run dev          # development, with reload
# or
npm run build && npm start
```

Analyze a resume against a job (`POST /analyses`):

```bash
curl -s http://localhost:3000/analyses \
  -H "content-type: application/json" \
  -d '{
    "resume": "Backend developer, 5 years with Node.js, TypeScript, PostgreSQL and Docker.",
    "job": "Senior Backend Engineer: Node.js, TypeScript, PostgreSQL, Docker, Kubernetes and AWS."
  }'
```

Or send the example files (requires `jq`):

```bash
curl -s http://localhost:3000/analyses \
  -H "content-type: application/json" \
  -d "$(jq -n --rawfile resume examples/resume.txt --rawfile job examples/job-posting.txt '{resume: $resume, job: $job}')"
```

Response (`201 Created`):

```json
{
  "id": "f006203a-f3bb-4ed2-87a1-72360d6e5d02",
  "score": 57,
  "band": "partial",
  "strengths": ["Mentions TypeScript, which the job asks for.", "..."],
  "gaps": ["The job mentions Kubernetes, but the resume does not.", "..."],
  "suggestions": [
    "If you have experience with Kubernetes, add a concrete example of it.",
    "If you have worked with AWS, make it visible in your experience section.",
    "Bring your TypeScript experience closer to the top of the resume."
  ],
  "provider": "fake",
  "createdAt": "2026-12-11T20:55:45.504Z"
}
```

List past analyses, most recent first (`GET /analyses?limit=10`, default 20, max 100):

```bash
curl -s "http://localhost:3000/analyses?limit=10"
```

Errors use one format, `{ "error": { "code": "...", "message": "..." } }`:

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | body is missing fields or has wrong types |
| 400 | `INVALID_INPUT` | domain rule broken (text shorter than 30 or longer than 20,000 characters, bad `limit`) |
| 502 | `LLM_INVALID_RESPONSE` | the model answered invalid data twice |
| 503 | `LLM_UNAVAILABLE` | the provider could not be reached or refused the request |

`GET /health` returns `{ "status": "ok" }`.

### Choosing the LLM and the storage

Copy `.env.example` to `.env` (it is loaded automatically) or set the variables in your shell:

| Variable | Values | Default |
| --- | --- | --- |
| `LLM_PROVIDER` | `fake`, `anthropic`, `openai`, `ollama` | `fake` |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | your key / model id | – / `claude-opus-5-5` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | your key / model id | – / `gpt-5.4-mini` |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | URL / local model | `http://localhost:11434` / `llama3.2` |
| `STORAGE` | `memory`, `json` | `memory` |
| `JSON_STORAGE_PATH` | file path | `data/analyses.json` |
| `HOST` / `PORT` / `LOG_LEVEL` | | `127.0.0.1` / `3000` / `info` |

```bash
LLM_PROVIDER=anthropic ANTHROPIC_API_KEY=sk-ant-... STORAGE=json npm run dev
```

Invalid combinations fail at startup with a clear message (for example `LLM_PROVIDER=openai` without `OPENAI_API_KEY`).

### Docker

```bash
docker build -t job-match-analyzer .
docker run --rm -p 3000:3000 job-match-analyzer
docker run --rm -p 3000:3000 -e LLM_PROVIDER=openai -e OPENAI_API_KEY=sk-... job-match-analyzer
```

## Tests

```bash
npm test        # Vitest
npm run lint    # ESLint, including the architecture boundaries
npm run typecheck
```

| Suite | What it covers |
| --- | --- |
| `tests/unit/domain` | score normalization, bands, list rules, entity invariants |
| `tests/unit/application` | use cases with the fake LLM and the in-memory repository |
| `tests/unit/adapters` | validation and retry policy, and each real adapter with a stubbed SDK (offline) |
| `tests/contract` | **one suite, every adapter**: the same `LLMPort` contract runs against fake, Anthropic, OpenAI and Ollama, and the same repository contract runs against in-memory and JSON file |
| `tests/integration` | HTTP routes with Fastify `inject`, CLI, and the composition root |
| `tests/architecture` | the lint rule really blocks forbidden imports |

Real providers are skipped unless their credentials are in the environment:

```bash
ANTHROPIC_API_KEY=sk-ant-... npm test
OPENAI_API_KEY=sk-... npm test
OLLAMA_BASE_URL=http://localhost:11434 npm test
```

## Adding a new LLM provider

1. **Create the adapter** in `src/adapters/out/llm/<provider>/`: a class that implements `LLMPort`. Build the request in the provider's own format and return the model's text from `requestValidatedAnalysis(this.name, callModel)`. You get Zod validation, the retry with feedback and the domain errors for free. [`ollama-llm.adapter.ts`](src/adapters/out/llm/ollama/ollama-llm.adapter.ts) is a good template (about 50 lines, no SDK).
2. **Add its settings** in [`src/config/env.ts`](src/config/env.ts): a new value in `LLM_PROVIDER`, its variables, and a new case in `LLMConfig`.
3. **Wire it** in `createLLM` in [`src/main.ts`](src/main.ts). TypeScript fails to compile until the new case is handled.
4. **Run the contract** by registering it in [`tests/contract/llm-adapters.contract.test.ts`](tests/contract/llm-adapters.contract.test.ts), skipped when its key is missing. Then document the variables in `.env.example`.

The domain, the use cases, the HTTP API and the CLI do not change.

## License

[MIT](LICENSE)
