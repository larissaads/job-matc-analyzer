# Job Match Analyzer

> 🇺🇸 [Read in English](README.md)

O Job Match Analyzer compara um currículo com uma vaga de emprego e devolve uma análise estruturada: nota de aderência (0–100), pontos fortes do candidato para a vaga, lacunas (requisitos que o currículo não mostra) e três sugestões práticas para melhorar o currículo para aquela vaga.

É um projeto pequeno feito para demonstrar **arquitetura hexagonal (portas e adaptadores) aplicada a uma aplicação com IA**: o LLM é só mais um adaptador. Dá para trocar entre Anthropic, OpenAI, um modelo local via Ollama ou um fake offline com uma variável de ambiente, sem mudar nenhuma linha de código.

## Arquitetura

```mermaid
flowchart LR
  subgraph driving["Adaptadores de entrada"]
    HTTP["API HTTP<br/>(Fastify)"]
    CLI["CLI"]
  end

  subgraph core["Núcleo: sem framework, sem SDK, sem I/O"]
    direction TB
    IN(["Portas de entrada<br/>AnalyzeMatchUseCase<br/>GetAnalysisHistoryUseCase"])
    UC["Casos de uso<br/>AnalyzeMatch · GetAnalysisHistory"]
    DOMAIN["Domínio<br/>Resume · JobPosting · MatchAnalysis<br/>regras de nota e de análise"]
    OUT(["Portas de saída<br/>LLMPort<br/>AnalysisRepositoryPort"])
    IN --> UC
    UC --> DOMAIN
    UC --> OUT
  end

  subgraph driven["Adaptadores de saída"]
    direction TB
    ANTHROPIC["SDK Anthropic"]
    OPENAI["SDK OpenAI"]
    OLLAMA["Ollama (HTTP)"]
    FAKE["Fake (offline)"]
    MEMORY["Em memória"]
    JSON["Arquivo JSON"]
  end

  HTTP --> IN
  CLI --> IN
  ANTHROPIC -. implementa .-> OUT
  OPENAI -. implementa .-> OUT
  OLLAMA -. implementa .-> OUT
  FAKE -. implementa .-> OUT
  MEMORY -. implementa .-> OUT
  JSON -. implementa .-> OUT

  MAIN["main.ts<br/>composition root"] -. conecta .-> driving
  MAIN -. conecta .-> driven
```

As dependências sempre apontam para dentro. `domain/` e `application/` não podem importar adaptadores, configuração, módulos nativos do Node nem nenhum pacote npm (nem o Zod). Uma regra do ESLint garante isso e quebra o build se for violada, e [um teste](tests/architecture/boundaries.test.ts) prova que a regra dispara.

```
src/
  domain/              regras de negócio puras: entidades, normalização da nota, regras da análise, erros
  application/
    ports/in/          casos de uso oferecidos ao mundo externo
    ports/out/         o que o núcleo precisa: LLMPort, AnalysisRepositoryPort
    use-cases/         AnalyzeMatch, GetAnalysisHistory
  adapters/
    in/http/           rotas Fastify
    in/cli/            comando de terminal
    out/llm/           anthropic/ · openai/ · ollama/ · fake/ · shared/ (schema Zod, prompt, retry)
    out/persistence/   in-memory/ · json-file/
  config/              variáveis de ambiente, validadas
  main.ts              composition root: escolhe um adaptador por porta e liga tudo à mão
```

## Por que hexagonal?

O modelo é a parte mais volátil de um produto com IA. Provedores, nomes de modelo, preços e SDKs mudam a cada poucos meses, e é comum querer comparar fornecedores ou migrar para um modelo local por custo ou privacidade. Aqui, a pergunta de negócio ("quão aderente é este currículo a esta vaga?") vive no núcleo. O LLM é um detalhe de infraestrutura atrás de uma porta pequena:

```ts
interface LLMPort {
  readonly name: string;
  analyze(input: { resume: string; job: string }): Promise<RawAnalysis>;
}
```

Isso traz:

- **Provedores trocáveis.** Cada adaptador cuida do formato do próprio prompt, do seu SDK e da leitura da resposta. Nenhum tipo da Anthropic ou da OpenAI entra no núcleo.
- **Um só lugar para as regras de negócio.** Seja qual for a resposta do modelo (`0.82`, `140`, itens duplicados, cinco sugestões), o domínio normaliza do mesmo jeito: nota inteira de 0 a 100, uma faixa (`strong`, `partial`, `weak`), listas limpas e exatamente três sugestões.
- **Saída não confiável tratada como não confiável.** Toda resposta do modelo é validada com Zod. Se vier inválida, o adaptador tenta de novo uma vez e devolve ao modelo o motivo da rejeição. Se a segunda resposta também for inválida, ele lança um erro de domínio claro (`LLM_INVALID_RESPONSE`, HTTP 502).
- **Testes rápidos e offline.** Os casos de uso são testados com um adaptador fake determinístico. Uma suíte de contrato compartilhada roda as mesmas verificações contra todos os adaptadores de LLM, e os reais só rodam quando a chave de API está presente.
- **Sem mágica.** Não há framework de injeção de dependência. O [`src/main.ts`](src/main.ts) mostra todo o grafo de dependências em um arquivo.

## Como rodar

Requisito: Node.js 22 ou mais recente.

```bash
git clone <este-repo> && cd job-match-analyzer
npm install
```

O modo padrão usa o adaptador **fake** e armazenamento **em memória**, então tudo funciona sem chave de API. O fake não é IA: ele compara uma lista fixa de habilidades encontradas na vaga com as encontradas no currículo.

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

### API HTTP

```bash
npm run dev          # desenvolvimento, com reload
# ou
npm run build && npm start
```

Analisar um currículo contra uma vaga (`POST /analyses`):

```bash
curl -s http://localhost:3000/analyses \
  -H "content-type: application/json" \
  -d '{
    "resume": "Backend developer, 5 years with Node.js, TypeScript, PostgreSQL and Docker.",
    "job": "Senior Backend Engineer: Node.js, TypeScript, PostgreSQL, Docker, Kubernetes and AWS."
  }'
```

Ou enviar os arquivos de exemplo (requer `jq`):

```bash
curl -s http://localhost:3000/analyses \
  -H "content-type: application/json" \
  -d "$(jq -n --rawfile resume examples/resume.txt --rawfile job examples/job-posting.txt '{resume: $resume, job: $job}')"
```

Resposta (`201 Created`):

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

Listar análises anteriores, da mais recente para a mais antiga (`GET /analyses?limit=10`, padrão 20, máximo 100):

```bash
curl -s "http://localhost:3000/analyses?limit=10"
```

Os erros seguem um único formato, `{ "error": { "code": "...", "message": "..." } }`:

| Status | Código | Quando |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | corpo sem campos obrigatórios ou com tipos errados |
| 400 | `INVALID_INPUT` | regra de domínio violada (texto com menos de 30 ou mais de 20.000 caracteres, `limit` inválido) |
| 502 | `LLM_INVALID_RESPONSE` | o modelo respondeu dados inválidos duas vezes |
| 503 | `LLM_UNAVAILABLE` | o provedor não respondeu ou recusou a requisição |

`GET /health` retorna `{ "status": "ok" }`.

### Escolhendo o LLM e o armazenamento

Copie `.env.example` para `.env` (ele é carregado automaticamente) ou defina as variáveis no shell:

| Variável | Valores | Padrão |
| --- | --- | --- |
| `LLM_PROVIDER` | `fake`, `anthropic`, `openai`, `ollama` | `fake` |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | sua chave / id do modelo | – / `claude-opus-5-5` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | sua chave / id do modelo | – / `gpt-5.4-mini` |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | URL / modelo local | `http://localhost:11434` / `llama3.2` |
| `STORAGE` | `memory`, `json` | `memory` |
| `JSON_STORAGE_PATH` | caminho do arquivo | `data/analyses.json` |
| `HOST` / `PORT` / `LOG_LEVEL` | | `127.0.0.1` / `3000` / `info` |

```bash
LLM_PROVIDER=anthropic ANTHROPIC_API_KEY=sk-ant-... STORAGE=json npm run dev
```

Combinações inválidas falham na inicialização com uma mensagem clara (por exemplo, `LLM_PROVIDER=openai` sem `OPENAI_API_KEY`).

### Docker

```bash
docker build -t job-match-analyzer .
docker run --rm -p 3000:3000 job-match-analyzer
docker run --rm -p 3000:3000 -e LLM_PROVIDER=openai -e OPENAI_API_KEY=sk-... job-match-analyzer
```

## Testes

```bash
npm test        # Vitest
npm run lint    # ESLint, incluindo as fronteiras da arquitetura
npm run typecheck
```

| Suíte | O que cobre |
| --- | --- |
| `tests/unit/domain` | normalização da nota, faixas, regras das listas, invariantes das entidades |
| `tests/unit/application` | casos de uso com o LLM fake e o repositório em memória |
| `tests/unit/adapters` | validação e política de retry, e cada adaptador real com o SDK substituído por stub (offline) |
| `tests/contract` | **uma suíte, todos os adaptadores**: o mesmo contrato da `LLMPort` roda contra fake, Anthropic, OpenAI e Ollama, e o mesmo contrato de repositório roda contra memória e arquivo JSON |
| `tests/integration` | rotas HTTP com `inject` do Fastify, CLI e composition root |
| `tests/architecture` | a regra de lint bloqueia de fato os imports proibidos |

Os provedores reais são pulados se as credenciais não estiverem no ambiente:

```bash
ANTHROPIC_API_KEY=sk-ant-... npm test
OPENAI_API_KEY=sk-... npm test
OLLAMA_BASE_URL=http://localhost:11434 npm test
```

## Como adicionar um novo provedor de LLM

1. **Crie o adaptador** em `src/adapters/out/llm/<provedor>/`: uma classe que implementa `LLMPort`. Monte a requisição no formato do provedor e devolva o texto do modelo dentro de `requestValidatedAnalysis(this.name, callModel)`. Assim você ganha a validação com Zod, o retry com feedback e os erros de domínio sem escrever nada a mais. O [`ollama-llm.adapter.ts`](src/adapters/out/llm/ollama/ollama-llm.adapter.ts) é um bom modelo (cerca de 50 linhas, sem SDK).
2. **Adicione as configurações** em [`src/config/env.ts`](src/config/env.ts): um novo valor em `LLM_PROVIDER`, suas variáveis e um novo caso em `LLMConfig`.
3. **Conecte o adaptador** em `createLLM`, no [`src/main.ts`](src/main.ts). O TypeScript não compila enquanto o novo caso não for tratado.
4. **Rode o contrato** registrando o adaptador em [`tests/contract/llm-adapters.contract.test.ts`](tests/contract/llm-adapters.contract.test.ts), pulado quando a chave não existir. Depois documente as variáveis no `.env.example`.

O domínio, os casos de uso, a API HTTP e a CLI não mudam.

## Licença

[MIT](LICENSE)
