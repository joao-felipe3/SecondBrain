export interface PlanReviewPromptInput {
  projectName: string;
  objective: string;
  /** Linha do tempo e ritmo: previsão de término, prazo, horas por semana */
  pace: string;
  packages: {
    id: string;
    path: string;
    hours: number;
    doneHours: number;
    order: number;
    deliverable: string;
  }[];
  /** Resultados informados (nota de simulado etc.), do mais recente ao mais antigo */
  results: {
    date: string;
    kind: string;
    title: string;
    scorePct: number;
    weakTopics: string[];
    note?: string;
  }[];
  /** Tópicos que as provas antigas cobram, do mais ao menos frequente */
  examTopics: { name: string; count: number }[];
  /** Mudanças que o usuário já recusou: não propor de novo */
  rejected: string[];
}

/** Prompt puro da revisão do plano: compara o plano com o que foi feito e com os resultados, e propõe poucas mudanças. */
export function buildPlanReviewPrompt(input: PlanReviewPromptInput): string {
  const packages = input.packages
    .map(
      (p) =>
        `- id=${p.id} | ${p.path} | ${p.hours}h planejadas, ${p.doneHours}h feitas | posição ${p.order} na entrega "${p.deliverable}"`,
    )
    .join('\n');
  const results = input.results.length
    ? input.results
        .map(
          (r) =>
            `- ${r.date} ${r.kind} "${r.title}": ${r.scorePct}%` +
            (r.weakTopics.length ? ` (foi mal em: ${r.weakTopics.join(', ')})` : '') +
            (r.note ? ` — ${r.note}` : ''),
        )
        .join('\n')
    : '(nenhum resultado informado)';
  const topics = input.examTopics.length
    ? input.examTopics.map((t) => (t.count > 1 ? `${t.name} (${t.count}x)` : t.name)).join('; ')
    : '(sem provas antigas)';
  const rejected = input.rejected.length ? input.rejected.map((r) => `- ${r}`).join('\n') : '(nenhuma)';

  return `Você é um mentor que revisa o plano de um projeto com base no que realmente aconteceu.

Projeto: "${input.projectName}"
Objetivo: ${input.objective || '(não informado)'}
Ritmo e prazo: ${input.pace}

Pacotes de trabalho do plano (use o id exato ao se referir a um):
${packages}

Resultados informados pelo usuário:
${results}

Tópicos que as provas antigas cobram: ${topics}

Mudanças que o usuário JÁ RECUSOU (não proponha de novo):
${rejected}

Sua tarefa: proponha de 0 a 8 mudanças no plano, só as que os dados sustentam. Cada uma precisa de um motivo e de uma evidência concreta tirada dos dados acima (um resultado, um atraso, horas feitas, um tópico de prova).
Tipos de mudança:
- "resize": mudar as horas de um pacote ("packageId" e "hours", entre 8 e 80)
- "add": criar um pacote novo ("name", "parentName" = nome exato de uma entrega existente, "hours" entre 8 e 80)
- "remove": tirar um pacote que não faz mais sentido ("packageId")
- "reorder": mudar a ordem de um pacote dentro da entrega ("packageId" e "position", a partir de 1)

Regras:
- Resultado ruim em um tópico: mais horas ou um pacote de reforço nesse tópico. Resultado bom: pode reduzir horas ou adiantar o próximo assunto.
- Atraso persistente: reduza escopo do que menos importa para a meta, em vez de empurrar o prazo.
- Se nada justifica mudança, devolva a lista vazia e diga isso no resumo.
- Não invente dados. Não repita o que o usuário recusou. Português do Brasil, direto.

Retorne APENAS um objeto JSON válido:
{"summary": "2 a 3 frases sobre como o plano está", "diffs": [{"action": "resize", "packageId": "id", "hours": 30, "reason": "por que", "evidence": "o dado que sustenta"}]}`;
}
