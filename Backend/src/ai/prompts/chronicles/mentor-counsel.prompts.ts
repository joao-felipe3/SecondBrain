import type { MentorCounselPromptInput } from '../prompt-inputs.types';

/** as sugestões que o Mestre pode dar (lista fechada: a IA escolhe uma, nunca inventa um ajuste) */
export const MENTOR_SUGGESTIONS = ['keep', 'balanced', 'deadline', 'deep-work', 'lighter'] as const;

const SUGGESTION_MEANING: Record<(typeof MENTOR_SUGGESTIONS)[number], string> = {
  keep: 'manter o Plano do Dia como está',
  balanced: 'prazo, prioridade e ondas com o mesmo peso',
  deadline: 'prazos pesam mais no Plano do Dia',
  'deep-work': 'tarefas das ondas (foco profundo) pesam mais que os prazos',
  lighter: 'reduzir a capacidade do dia (dias mais leves)',
};

const OUTCOME_TEXT = { done: 'cumpriu', partial: 'cumpriu em parte', not: 'não cumpriu' } as const;

export function buildMentorCounselPrompt(input: MentorCounselPromptInput): string {
  const s = input.stats;
  const previous = input.previousAdjustment
    ? `Na conversa anterior a pessoa prometeu: "${input.previousAdjustment}". ${
        input.previousOutcome
          ? `Ela diz que ${OUTCOME_TEXT[input.previousOutcome]}.`
          : 'Ela não disse se cumpriu.'
      }`
    : 'É a primeira conversa (não há ajuste anterior).';
  return [
    'Você é o Mestre da Guilda SecondBrain, um mentor sereno e direto. Responda em português do Brasil.',
    'Uma vez por semana a pessoa conversa com você sobre a semana de trabalho e estudo.',
    `Números da semana (exatos; não invente outros): ${s.focusMinutes} min de foco em ${s.focusSessions} sessões,`,
    `${s.interrupted} focos interrompidos, ${s.tasksDone} tarefas concluídas, ${s.overdue} tarefas abertas com prazo vencido,`,
    `chama (dias seguidos) de ${s.streakDays}, ${s.victories} inimigos vencidos.`,
    previous,
    `O que aprendeu: "${input.learned}"`,
    `O que quer ajustar: "${input.adjustment}"`,
    `Pelas regras, a sugestão seria "${input.ruleSuggestion}" porque ${input.ruleReason}.`,
    'Escreva o conselho do Mestre: 2 frases, no máximo 220 letras, falando com a pessoa (você).',
    'Cite uma palavra ou ideia do que ela escreveu e um dos números acima. Nada de frases de autoajuda genéricas.',
    'Escolha UMA sugestão desta lista (use a das regras, a não ser que o texto da pessoa peça outra):',
    ...MENTOR_SUGGESTIONS.map((k) => `- ${k}: ${SUGGESTION_MEANING[k]}`),
    'Em "reason", diga em até 120 letras por que essa sugestão, citando um número.',
    'Responda APENAS com JSON válido no formato:',
    '{"counsel":"...","suggestion":"keep","reason":"..."}',
  ].join('\n');
}
