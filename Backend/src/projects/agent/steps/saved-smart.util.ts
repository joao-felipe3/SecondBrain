/** O SMART salvo em texto, para a IA não perguntar nem apagar o que já está decidido. */
export function describeSavedSmart(smart: object): string {
  const s = smart as Record<string, unknown>;
  const deadline = s.deadline ? new Date(s.deadline as string | Date) : null;
  const lines: Array<[string, unknown]> = [
    ['Resumo', s.summary],
    ['Específico', s.specific],
    ['Mensurável', s.measurable],
    ['Alcançável', s.achievable],
    ['Relevante', s.relevant],
    ['Temporal', s.temporal],
    ['Horas por semana', s.weeklyHours],
    [
      'Prazo',
      deadline && !Number.isNaN(deadline.getTime()) ? deadline.toISOString().slice(0, 10) : null,
    ],
  ];
  return lines
    .flatMap(([label, value]) =>
      typeof value === 'string' || typeof value === 'number' ? [`${label}: ${value}`] : [],
    )
    .join('\n');
}
