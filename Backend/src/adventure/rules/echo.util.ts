import type { CampaignState, DecisionId, Mark } from '../adventure.types';

/**
 * O Eco de Aldren: um ponto para cada sinal de que dá para voltar ao que ficou por fazer. A tabela está em
 * Project/roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-SALAO.md. É oculto, nunca desce, e a tela não mostra o número.
 * A cena "O Retorno" dá mais um ponto a cada volta, até dois.
 */
const BY_MARK: Mark[][] = [
  ['verdade-bram'],
  ['molde-gloin', 'molde-guardado'],
  ['pagina'],
  ['cancao-verdade'],
  ['partitura-achada'],
  ['nara', 'nara-resgatada'],
  // Nara desde a Floresta: ela reconhece o Cavaleiro
  ['nara'],
  ['fita-de-lio'],
  ['rosto-de-lio'],
  ['resposta-lio', 'resposta-aldren'],
  ['manto-de-lio'],
];
const BY_ANSWER: [DecisionId, string][] = [
  ['commission', 'you-knew'],
  ['guilt', 'heard'],
  ['portico', 'aldren'],
  ['wall', 'lio'],
];

export const MAX_RETURNS = 2;

export function echoOf({
  marks,
  answers,
  returns = 0,
}: Pick<CampaignState, 'marks' | 'answers' | 'returns'>): number {
  const byMark = BY_MARK.filter((any) => any.some((mark) => marks.includes(mark))).length;
  const byAnswer = BY_ANSWER.filter(([decision, option]) => answers?.[decision] === option).length;
  return byMark + byAnswer + Math.min(MAX_RETURNS, returns);
}
