/**
 * Bloco que o agente acrescenta ao prompt quando o verificador reprovou a tentativa anterior: diz o que estava errado
 * e pede a correção sem mudar o formato da resposta. Vazio na primeira tentativa.
 */
export function agentFeedbackBlock(feedback?: string[]): string {
  const items = (feedback ?? []).map((item) => String(item).trim()).filter(Boolean);
  if (items.length === 0) return '';
  const list = items.map((item, i) => `${i + 1}. ${item}`).join('\n');
  return `

CORREÇÕES OBRIGATÓRIAS (a tentativa anterior foi reprovada na conferência):
${list}
Gere a resposta de novo corrigindo todos os pontos acima e mantendo exatamente o formato de resposta pedido.`;
}
