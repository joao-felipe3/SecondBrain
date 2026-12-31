export interface RelationshipResearchPromptInput {
  kind: 'gift' | 'date' | 'itinerary';
  approvedPreviewText: string;
}

const KIND_LABELS: Record<RelationshipResearchPromptInput['kind'], string> = {
  gift: 'ideias reais de presente',
  date: 'ideias reais de encontro',
  itinerary: 'roteiro curto e prático',
};

/**
 * Prompt da Fase 20 — Fatia 6 (Itens 36–39).
 * Recebe EXCLUSIVAMENTE o texto mínimo aprovado pela pessoa na prévia (sem nomes, contatos, saúde ou brigas).
 * Nunca julga relações nem redige mensagens, cartas ou desculpas.
 */
export function buildRelationshipResearchPrompt(input: RelationshipResearchPromptInput): string {
  return [
    `Você é um assistente de pesquisa objetiva em português brasileiro para ${KIND_LABELS[input.kind]}.`,
    'Regras obrigatórias:',
    '1. Proponha apenas 3 a 4 opções concretas, curtas e práticas que atendam exatamente aos critérios abaixo.',
    '2. Cite preços aproximados ou necessidade de reserva quando aplicável.',
    '3. NUNCA escreva mensagens, cartas, declarações ou pedidos de desculpas, e NUNCA avalie ou julgue relacionamentos.',
    '4. Trate cada item apenas como sugestão para a pessoa decidir.',
    '5. Responda só com a lista, uma opção por linha, sem introdução nem fecho, neste formato: "1. Nome curto — o que é, preço aproximado e onde (site da fonte)".',
    `Critérios aprovados pelo usuário: "${input.approvedPreviewText.slice(0, 360)}"`,
  ].join('\n');
}
