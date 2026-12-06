/**
 * Resposta do wiki do projeto (busca na documentação). O texto é o mesmo que o `AiWikiService` montava na hora,
 * antes de o wiki passar pelo executor e pelo registro (Fase 7, Onda D).
 */
export function buildWikiAnswerPrompt(params: { contextSnippet: string; query: string }): string {
  return `Você é um assistente técnico do projeto SecondBrain. Responda à pergunta do usuário utilizando o contexto da documentação e arquitetura fornecido abaixo.

Contexto:
${params.contextSnippet}

Pergunta: ${params.query}
`;
}
