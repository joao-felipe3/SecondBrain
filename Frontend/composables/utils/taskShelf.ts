/**
 * Aberta, mas fora do caminho: guardada no "Encerrar o dia" ou arquivada. Some das listas, do calendário e da busca até
 * voltar pela Estante ou por "Arquivadas e lixeira". O hábito pausado não entra: ele continua no mural, com o botão de retomar.
 */
export const isPutAway = (
  task: { shelf?: string | null; isConcluded?: boolean } | null | undefined,
): boolean => task?.isConcluded !== true && (task?.shelf === 'parked' || task?.shelf === 'archived');
