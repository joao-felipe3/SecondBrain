# ADR-010: Camada de Consulta Semântica e Graph RAG (substituída)

> **Status: substituída pela [ADR-042](042-adr-based-architecture-query.md).**

Esta ADR registrava uma proposta de consulta arquitetural baseada em wiki, embeddings e grafo. A implementação dependia de documentos
duplicados em `Backend/llm-wiki` e de índices gerados que ficavam desatualizados; o grafo não era necessário para o uso atual.

O registro é mantido para preservar o histórico e as referências das ADRs relacionadas. A consulta atual lê os documentos de
`Project/adr` diretamente, conforme a ADR-042.
