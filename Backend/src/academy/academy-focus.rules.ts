export const COPING_KINDS = ['micro-exercise', 'worked-example', 'active-break'] as const;
export type CopingKind = (typeof COPING_KINDS)[number];

export const COPING_USED_VALUES = [...COPING_KINDS, 'none'] as const;
export type CopingUsed = (typeof COPING_USED_VALUES)[number];

export const BLOCK_SIGNAL_CODES = [
  'excessive-time',
  'long-session',
  'high-rpe',
  'repeated-sessions',
  'explicit-stuck',
] as const;
export type BlockSignalCode = (typeof BLOCK_SIGNAL_CODES)[number];

export type BlockSeverity = 'none' | 'mild' | 'high';

export interface StudyBlockSignal {
  code: BlockSignalCode;
  label: string;
  detail: string;
}

export interface StudyBlockDiagnostics {
  blocked: boolean;
  severity: BlockSeverity;
  signals: StudyBlockSignal[];
  summary: string;
  recommendedKind: CopingKind;
}

export interface CopingIntervention {
  kind: CopingKind;
  title: string;
  durationMinutes: number;
  intro: string;
  steps: string[];
  workedExample: string;
  checkPrompt: string;
  source: 'ai' | 'rule';
}

export const ESTIMATE_DEVIATION_RATIO = 1.25;
export const LONG_SESSION_MINUTES = 60;
export const HIGH_RPE_THRESHOLD = 8;
export const HIGH_AVG_RPE_THRESHOLD = 7.5;
export const REPEATED_SESSIONS_THRESHOLD = 3;

export function averageRpe(values: readonly number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v) && v >= 1 && v <= 10);
  if (!valid.length) return null;
  const avg = valid.reduce((sum, v) => sum + v, 0) / valid.length;
  return Math.round(avg * 10) / 10;
}

function chooseRecommendedCoping(signals: readonly StudyBlockSignal[]): CopingKind {
  const codes = new Set(signals.map((s) => s.code));
  if (codes.has('high-rpe') || codes.has('long-session')) return 'active-break';
  if (codes.has('excessive-time') || codes.has('repeated-sessions')) return 'worked-example';
  return 'micro-exercise';
}

/**
 * Detecta bloqueios cognitivos e fadiga de estudo de forma determinística (Fase 18, Item 11):
 * - desvio ≥ 25% acima da estimativa do módulo
 * - sessão única longa (≥ 60 min sem pausa)
 * - esforço percebido (RPE) alto (último ≥ 8 ou média recente ≥ 7.5)
 * - 3+ sessões no mesmo módulo ainda não concluído
 * - sinal explícito de travamento reportado pelo estudante
 */
export function detectStudyBlock(input: {
  estimatedMinutes: number;
  totalLoggedMinutes: number;
  moduleCompleted: boolean;
  sessionCount: number;
  latestDurationMinutes: number;
  recentRpes: readonly number[];
  recentStuckCount: number;
}): StudyBlockDiagnostics {
  const signals: StudyBlockSignal[] = [];
  const estimated = Math.max(15, Math.round(input.estimatedMinutes || 45));

  if (input.totalLoggedMinutes >= Math.ceil(estimated * ESTIMATE_DEVIATION_RATIO)) {
    const pct = Math.round(((input.totalLoggedMinutes - estimated) / estimated) * 100);
    signals.push({
      code: 'excessive-time',
      label: 'Tempo acima da estimativa',
      detail: `${input.totalLoggedMinutes} min acumulados neste módulo (+${pct}% sobre a estimativa de ${estimated} min).`,
    });
  }

  if (input.latestDurationMinutes >= LONG_SESSION_MINUTES) {
    signals.push({
      code: 'long-session',
      label: 'Sessão longa contínua',
      detail: `A última sessão durou ${input.latestDurationMinutes} min seguidos — uma pausa curta ajuda a consolidar.`,
    });
  }

  const latestRpe = input.recentRpes[0];
  const avgRpe = averageRpe(input.recentRpes.slice(0, 3));
  if (
    (typeof latestRpe === 'number' && latestRpe >= HIGH_RPE_THRESHOLD) ||
    (avgRpe !== null && avgRpe >= HIGH_AVG_RPE_THRESHOLD)
  ) {
    signals.push({
      code: 'high-rpe',
      label: 'Fadiga / esforço alto (RPE)',
      detail:
        typeof latestRpe === 'number' && latestRpe >= HIGH_RPE_THRESHOLD
          ? `Esforço subjetivo registrado em ${latestRpe}/10 na última sessão.`
          : `Média recente de esforço em ${avgRpe}/10 nas últimas sessões.`,
    });
  }

  if (!input.moduleCompleted && input.sessionCount >= REPEATED_SESSIONS_THRESHOLD) {
    signals.push({
      code: 'repeated-sessions',
      label: 'Várias tentativas no mesmo módulo',
      detail: `${input.sessionCount} sessões registradas nesta etapa sem concluir — vale trocar de estratégia.`,
    });
  }

  if (input.recentStuckCount > 0) {
    signals.push({
      code: 'explicit-stuck',
      label: 'Travamento sinalizado',
      detail: 'Você indicou dificuldade nesta etapa — vamos reduzir o atrito com uma intervenção curta.',
    });
  }

  const severity: BlockSeverity =
    signals.length >= 2 || signals.some((s) => s.code === 'high-rpe' || s.code === 'explicit-stuck')
      ? 'high'
      : signals.length === 1
        ? 'mild'
        : 'none';

  const recommendedKind = chooseRecommendedCoping(signals);
  const summary =
    signals.length === 0
      ? 'Ritmo saudável: nenhum sinal de bloqueio ou sobrecarga detectado neste módulo.'
      : severity === 'high'
        ? 'Detectamos sinais claros de fadiga ou bloqueio. Escolha uma intervenção leve abaixo antes de forçar mais leitura.'
        : 'Pequeno sinal de atrito neste módulo. Um ajuste rápido agora evita cansaço desnecessário.';

  return {
    blocked: signals.length > 0,
    severity,
    signals,
    summary,
    recommendedKind,
  };
}

/** Plano B determinístico de coping antiprocrastinação (Fase 18, Item 12). */
export function buildFallbackCoping(input: {
  topic: string;
  moduleTitle: string;
  moduleSummary: string;
  objectives: readonly string[];
  kind: CopingKind;
}): CopingIntervention {
  const mod = input.moduleTitle.trim() || input.topic.trim();
  const firstObjective = input.objectives[0]?.trim() || `identificar a ideia central de "${mod}"`;

  if (input.kind === 'active-break') {
    return {
      kind: 'active-break',
      title: `Pausa ativa de 5 min — descarregar fadiga de "${mod}"`,
      durationMinutes: 5,
      intro:
        'Forçar leitura com fadiga alta reduz a retenção. Uma pausa ativa curta devolve clareza sem quebrar seu hábito.',
      steps: [
        'Afaste-se da tela e olhe para um ponto distante por 20 segundos.',
        'Faça 5 respirações lentas (inspire em 4s, solte em 6s) e alongue ombros e pescoço.',
        'Beba água e anote em 1 linha qual era exatamente a dúvida que travou.',
        `Ao voltar, releia apenas o objetivo "${firstObjective}" por 2 minutos.`,
      ],
      workedExample: '',
      checkPrompt: 'Sua energia mental melhorou de 1 a 10 depois dos 5 minutos?',
      source: 'rule',
    };
  }

  if (input.kind === 'worked-example') {
    const context =
      input.moduleSummary.trim() ||
      `Exemplo guiado focado no mecanismo essencial de "${mod}" dentro de ${input.topic}.`;
    return {
      kind: 'worked-example',
      title: `Exemplo comentado pronto — destravar "${mod}"`,
      durationMinutes: 4,
      intro:
        'Estudar um exemplo resolvido passo a passo alivia a memória de trabalho antes de tentar resolver do zero.',
      steps: [
        'Leia o roteiro comentado abaixo sem tentar memorizar — apenas siga a lógica de causa e efeito.',
        'Sublinhe ou anote qual passo ainda parece obscuro.',
        'Troque apenas um detalhe do exemplo com suas próprias palavras nas notas rápidas.',
      ],
      workedExample: [
        `// Contexto: ${context}`,
        `1. Entrada / Situação inicial → escolha o caso mais simples possível de "${mod}".`,
        `2. Regra central aplicada → aplique diretamente o conceito ligado a "${firstObjective}".`,
        `3. Verificação → observe o resultado esperado e compare com um caso onde a regra falha.`,
      ].join('\n'),
      checkPrompt:
        'Qual passo desse exemplo ficou mais claro e qual ainda merece uma pergunta ao tutor?',
      source: 'rule',
    };
  }

  return {
    kind: 'micro-exercise',
    title: `Micro-exercício de 2 min — primeiro passo em "${mod}"`,
    durationMinutes: 2,
    intro:
      'Esqueça terminar o módulo inteiro agora. O único objetivo destes 2 minutos é conquistar uma primeira micro-vitória.',
    steps: [
      'Inicie o cronômetro em 2 minutos na barra ao lado.',
      `Escreva nas notas rápidas 2 frases explicando "${mod}" como se fosse um lembrete para você amanhã.`,
      `Escolha apenas 1 ponto de "${firstObjective}" e liste 1 dúvida concreta que surgiu.`,
    ],
    workedExample: '',
    checkPrompt:
      'Depois desses 2 minutos, você topa estender por mais 10 min ou prefere fazer uma pausa?',
    source: 'rule',
  };
}
