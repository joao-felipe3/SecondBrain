export interface YearlyGoalsPromptYear {
  year: number;
  hours: number;
  /** frentes do ano, as com mais horas primeiro */
  packages: string[];
  milestones: string[];
}

/** "Metas por Ano": um resultado conferível para cada ano ainda sem meta */
export function buildYearlyGoalsPrompt(input: {
  context: string;
  years: YearlyGoalsPromptYear[];
  written: Array<{ year: number; goal: string }>;
}): string {
  const years = input.years
    .map(
      (y) =>
        `- ${y.year}: ${y.hours}h planejadas. Frentes: ${y.packages.join(', ') || 'não definidas'}.` +
        (y.milestones.length ? ` Marcos: ${y.milestones.join('; ')}.` : ''),
    )
    .join('\n');
  const written = input.written.map((w) => `- ${w.year}: ${w.goal}`).join('\n');

  return `Você ajuda uma pessoa a desdobrar um objetivo PESSOAL de vários anos em uma meta por ano.

PROJETO:
${input.context}

${written ? `METAS JÁ ESCRITAS PELA PESSOA (mantenha a coerência com elas, sem repeti-las):\n${written}\n\n` : ''}ANOS SEM META:
${years}

Regras:
- Uma meta por ano listado, em uma frase curta (no máximo 120 caracteres), em português.
- A meta é um resultado que dê para conferir no fim do ano (prova, número, entrega concreta), não uma atividade como "estudar mais".
- Seja realista para as horas planejadas naquele ano e coerente com as frentes e marcos.
- As metas devem progredir de um ano para o outro até o objetivo final.

Responda SOMENTE com JSON:
{"goals":[{"year":2027,"goal":"..."}]}`;
}
