/**
 * Aberta, mas guardada em "Um dia" (o banco ainda separa `parked`, do "Encerrar o dia", de `archived`; para a pessoa é uma
 * coisa só). Some das listas, do calendário e da busca até voltar. O hábito pausado não entra: ele continua no mural, com o
 * botão de retomar.
 */
export const isPutAway = (
  task: { shelf?: string | null; isConcluded?: boolean } | null | undefined,
): boolean => task?.isConcluded !== true && (task?.shelf === 'parked' || task?.shelf === 'archived');
