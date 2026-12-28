# ADR-042: Consulta de arquitetura diretamente nas ADRs

## Contexto

A rota `POST /ai/wiki-query` consultava documentos duplicados, embeddings e um grafo gerado que não eram mantidos de forma confiável.
As decisões arquiteturais vigentes já estão registradas em `Project/adr`, então uma cópia indexada criava trabalho de atualização
sem benefício suficiente para o uso atual.

## Decisão

1. A consulta lê os arquivos Markdown numerados de `Project/adr` ao iniciar o Backend.
2. A recuperação é lexical e determinística, usando BM25 sobre o conteúdo das ADRs.
3. Os documentos mais relevantes são devolvidos como fontes e, quando Gemini está configurado, enviados ao executor de IA para síntese.
4. Sem fontes correspondentes, a rota informa isso sem chamar a IA. Sem disponibilidade da IA, a busca continua útil em modo offline.
5. O contrato da resposta contém apenas `answer` e `sources`; não há grafo, embeddings ou índice gerado.

## Consequências

### Positivas

- As decisões consultadas são as mesmas mantidas pelos contribuidores em `Project/adr`.
- Não há pipeline de indexação nem artefatos derivados para manter sincronizados.
- A busca local funciona sem credenciais externas e fornece fontes rastreáveis.

### Trade-offs

- A consulta cobre decisões registradas em ADRs, não código-fonte, wiki ou materiais do projeto.
- Recuperação lexical pode não encontrar documentos quando a consulta usa termos muito diferentes dos documentos.
- Uma ADR ausente ou inválida no diretório é um erro de inicialização explícito, não uma resposta vazia.

## Onde no código

- `Backend/src/ai/services/wiki/ai-wiki.service.ts`
- `Backend/src/ai/dto/wiki-query.dto.ts`
- `Backend/src/ai/controllers/wiki/ai-wiki.controller.ts`
- `Dockerfile` e `.dockerignore`

## Validação

- Testes cobrem recuperação de fonte, contexto passado à IA, consulta sem correspondências e falha da síntese.
- O contêiner inclui as ADRs como arquivos de runtime.

## ADRs relacionadas

- [ADR-003: Integração com Gemini](003-gemini-integration.md)
- [ADR-010: Graph RAG (substituída)](010-graph-rag-llm-wiki.md)
