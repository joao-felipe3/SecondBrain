# ADR-010: Camada de Consulta Semântica e Graph RAG (LLM Wiki & Knowledge Base)

## Contexto

À medida que o **SecondBrain** cresceu em documentação (ADRs, guias de refatoração, especificações de requisitos, diagramas C4 e READMEs de módulo), tornou-se necessário oferecer aos desenvolvedores e ferramentas de IA uma forma de consultar rapidamente as decisões de arquitetura e o funcionamento do codebase.

Busca vetorial pura (RAG tradicional com embeddings) frequentemente falha em responder perguntas relacionais de arquitetura (ex: _"Quais serviços dependem do WbsService e qual ADR justifica essa escolha?"_), pois não preserva os nós de relacionamento e a hierarquia entre módulos.

## Decisão

Adotar uma arquitetura de **Graph RAG (Retrieval-Augmented Generation baseado em Grafos)**:

1. **Grafo de conhecimento próprio**: o script `Backend/scripts/index-wiki.ts` lê os documentos (`.md`) e o código (`.ts`) e monta os nós e as relações.
2. **Armazenamento em arquivos**:
   - Grafo em `Backend/src/ai/data/knowledge-graph.json`.
   - Embeddings em `Backend/src/ai/data/vector-index.json`, calculados localmente por padrão ou pela API Gemini quando `GEMINI_EMBEDDING_MODEL` é definido na indexação.
3. **Serviço de consulta `AiWikiService`**:
   - `POST /ai/wiki-query` compara a pergunta com os embeddings, devolve os vizinhos no grafo das melhores fontes e pede a resposta ao Gemini com os trechos encontrados.

> **Revisão 30/11/2026:** esta ADR descrevia o grafo gerado pelo Graphify e um banco vetorial Chroma. A implementação não usa nenhum dos dois. O Graphify continua no projeto como ferramenta de desenvolvimento, para os agentes consultarem a estrutura do código (ver `CLAUDE.md`).

## Drivers (por que essa escolha atende aos requisitos)

- **Respostas Relacionais e Rastreáveis**: O modelo recebe tanto os trechos de texto relevantes quanto o mapa de dependências (subgrafo), retornando respostas explicativas com referências exatas de arquivos.
- **Indexação Automatizada no CI**: Workflow GitHub Action `wiki-index.yml` que reindexa arquivos modificados em cada push para `docs/**` e `Project/**`.
- **Prevenção de Vazamento de Segredos**: Lista rigorosa de exclusão (`node_modules`, `.env`, arquivos de log) no pipeline de indexação.

## Detalhes de Aplicação no SecondBrain

### Pipeline de Indexação (`scripts/index-wiki.ts`)

- Interpreta os arquivos `.md` e `.ts` e grava `knowledge-graph.json`.
- Gera um embedding por nó e grava `vector-index.json`.

### Endpoint de Consulta (`Backend/src/ai/services/wiki/ai-wiki.service.ts`)

```typescript
@Post('wiki-query')
async queryWiki(@Body() dto: WikiQueryDto): Promise<WikiQueryResponse> {
  // 1. Busca por similaridade em vector-index.json
  // 2. Vizinhos das melhores fontes em knowledge-graph.json
  // 3. Síntese contextual com Gemini API
  return this.aiWikiService.processQuery(dto.query);
}
```

## Onde no código

- **Serviço Graph RAG**: `Backend/src/ai/services/wiki/ai-wiki.service.ts`
- **Script de Indexação**: `Backend/scripts/index-wiki.ts`
- **Grafo e embeddings**: `Backend/src/ai/data/`
- **Workflow de Automação**: `.github/workflows/wiki-index.yml`

## Consequências

### Positivas

- Resposta instantânea e contextualizada para desenvolvedores e agentes de IA sobre a arquitetura do projeto.
- Preservação da memória do projeto (rationale de decisões de código).

### Negativas / Trade-offs

- Necessidade de reindexar quando a documentação ou os módulos mudarem (`npm run wiki:index`).

## ADRs Relacionadas

- ADR-001: [001-why-nestjs-mongoose.md](001-why-nestjs-mongoose.md)
- ADR-003: [003-gemini-integration.md](003-gemini-integration.md)
- ADR-008: [008-cicd-quality-guardrails.md](008-cicd-quality-guardrails.md)
