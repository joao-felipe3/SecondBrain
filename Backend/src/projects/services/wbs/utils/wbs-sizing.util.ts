/**
 * Dimensionamento da WBS pelo esforço: quantos pacotes de trabalho (nós folha) gerar para cobrir o
 * orçamento de horas respeitando a regra 8/80, sem fixar "3-4 entregas × 2-4 pacotes".
 */

/** Tamanho-alvo de um pacote: no meio da faixa 8/80, bom para fatiar em ondas depois */
export const TARGET_PACKAGE_HOURS = 40;
/** Teto prático de pacotes numa única resposta da IA (acima disso, pacotes maiores) */
export const MAX_PACKAGES = 50;
const MIN_PACKAGES = 3;
const MAX_PACKAGE_HOURS = 70;

export function targetPackageCount(budgetHours: number): number {
  const budget = Number(budgetHours);
  if (!Number.isFinite(budget) || budget <= 0) return MIN_PACKAGES;
  let count = Math.round(budget / TARGET_PACKAGE_HOURS);
  count = Math.min(MAX_PACKAGES, Math.max(MIN_PACKAGES, count));
  // Orçamentos enormes: se cada pacote passar de ~70h, aumenta a contagem para manter 8/80
  if (budget / count > MAX_PACKAGE_HOURS) count = Math.ceil(budget / MAX_PACKAGE_HOURS);
  return count;
}
