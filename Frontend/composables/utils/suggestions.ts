// Tudo o que o app sugere, avisa ou escolhe sozinho (Fase 17, item 9): por que aparece e qual chave desliga. As que não
// têm chave própria nas configurações entram em `mutedSuggestions` (a lista do servidor é `MUTABLE_SUGGESTIONS`).
import type { Settings } from '~/composables/useSettings';

type BooleanKey = {
  [K in keyof Settings]-?: Settings[K] extends boolean ? K : never;
}[keyof Settings];

/** O que precisa estar ligado para a sugestão poder aparecer. */
type Need = 'notifications' | 'game' | 'monitoring';

interface Suggestion {
  name: string;
  /** Uma frase, com os números que a própria pessoa escolheu. */
  why: (s: Settings) => string;
  /** A chave que já existia; sem ela, vale `mutedSuggestions`. */
  key?: BooleanKey | 'freshStart';
  needs?: Need;
}

const AVISOS = {
  deadline: {
    name: 'Prazo chegando',
    why: (s) =>
      `Uma missão vence ${s.deadlineReminderLeadDays ? 'amanhã' : 'hoje'}. Avisa uma vez, a partir das ${s.deadlineReminderHour}h.`,
    key: 'notifyDeadline',
    needs: 'notifications',
  },
  idle: {
    name: 'Voltar ao foco',
    why: (s) =>
      `Há uma missão em andamento, o relógio está parado e você ficou ${s.idleMinutes} minutos sem mexer no app.`,
    key: 'notifyIdle',
    needs: 'notifications',
  },
  shutdown: {
    name: 'Hora de encerrar o dia',
    why: (s) => `Passou das ${s.shutdownHour}h e o dia ainda não foi encerrado. Avisa uma vez por dia.`,
    key: 'notifyShutdown',
    needs: 'notifications',
  },
  'weekly-review': {
    name: 'Revisão semanal',
    why: () => 'Faz 7 dias ou mais desde a sua última revisão. Avisa uma vez por dia.',
    needs: 'notifications',
  },
  'risk-alerts': {
    name: 'Alertas de tarefa em risco',
    why: () =>
      'A tarefa está atrasada, ou vence hoje ou amanhã e ainda não começou. Fica na aba Alertas da ficha.',
  },
  'time-deviation': {
    name: 'Desvio de tempo',
    why: () => 'O tempo gasto na tarefa passou em 25% ou mais do que você tinha estimado.',
  },
  vitals: {
    name: 'Vital crítico',
    why: () => 'Vida, Energia ou Sanidade ficou abaixo de 25. No máximo um aviso por dia para cada uma.',
    key: 'vitalAlertsEnabled',
    needs: 'game',
  },
  noise: {
    name: 'O dia virou ruído',
    why: () => 'Você já fez mais de 3 tarefas triviais hoje, e cada nova rende menos.',
    key: 'noiseWarnings',
    needs: 'game',
  },
  'quota-notice': {
    name: 'Cota do Guardião perto do fim',
    why: () =>
      'Você usou 80% dos minutos que reservou para uma fonte. As suas próprias regras continuam valendo.',
    needs: 'monitoring',
  },
} satisfies Record<string, Suggestion>;

const TELAS = {
  'next-step': {
    name: 'Próximo passo',
    why: () =>
      'Vem primeiro o que está em andamento; depois contam os adiamentos, o atraso, os passos já feitos, a prioridade e o prazo.',
  },
  'task-flow': {
    name: 'Etiquetas Decompor e Batch',
    why: () =>
      'Decompor: tarefa difícil, com 4 pomodoros ou mais, ou adiada 2 vezes. Batch: tarefa fácil, curta ou repetitiva.',
  },
  'flow-leveling': {
    name: 'Nivelamento dinâmico de Flow',
    why: () =>
      'Cruza suas correções (“foi fácil”, “na medida”, “foi difícil”), o esforço percebido e adiamentos dos últimos 28 dias para sugerir o nível de desafio ideal. Nada muda sem você.',
  },
  techniques: {
    name: 'Suas técnicas na tarefa',
    why: () => 'Uma técnica que você escreveu combina com a situação desta tarefa.',
  },
  'vague-task': {
    name: 'Tarefa sem critério de pronto',
    why: () =>
      'Falta de clareza já travou várias tarefas suas, e esta está sem critério, sem passos e quase sem descrição.',
  },
  'start-help': {
    name: 'Ajuda para começar',
    why: () => 'Você adiou esta tarefa 2 vezes ou mais. O botão “Difícil começar?” fica na folha dela.',
  },
  'start-help-learning': {
    name: 'Destacar o que ajuda você a começar',
    why: (s) => {
      const r = s.learningReward;
      const extras = [
        r?.completedSameDay?.enabled && 'concluir no mesmo dia',
        r?.postponedAgain?.enabled && 'adiar de novo',
        r?.ignoredSuggestion?.enabled && 'dispensar sugestão',
      ].filter(Boolean);
      const signals = extras.length
        ? `as respostas de “Ajudou?” e ${extras.join(', ')}`
        : 'as suas respostas de “Ajudou a começar?”';
      return `Usa ${signals} e a situação do momento. Às vezes destaca um jeito menos usado, para conhecer. O placar e os sinais ficam na Evolução e em Configurações → Cognitivo.`;
    },
  },
  'effort-forecast': {
    name: 'Quanto a missão deve gastar',
    why: () =>
      'É a duração vezes o esforço que você deu a missões parecidas. Sem respostas suas, usa a dificuldade.',
  },
  'anchor-substitute': {
    name: 'Outra âncora no lugar',
    why: () => 'Uma âncora de hoje passou sem registro, e ainda há outra mais tarde.',
  },
  'light-week': {
    name: 'Semana leve',
    why: () =>
      'A sua carga recente está bem acima do seu costume, ou ficou acima dele por três semanas seguidas. Espera se outra ajuda já estiver na vez.',
  },
  'cycle-plan': {
    name: 'Tarefas do seu plano',
    why: () =>
      'Você montou um plano de algumas semanas, e a meta desta semana ainda não foi cumprida. O plano pesa menos que qualquer prazo, e nenhuma tarefa sai da lista por causa dele.',
  },
  'week-adjust': {
    name: 'Ajustar a semana',
    why: () =>
      'O que vence nos próximos 7 dias, somado ao que falta da meta do seu plano, passa do tempo livre até lá. Mudar uma data por aqui não conta como adiamento.',
  },
  'night-plan': {
    name: 'Sugestão para hoje',
    why: () =>
      'De madrugada, uma regra escolhe até 3 focos: primeiro o que você deixou preparado, depois os prazos, a prioridade e o que ficou de ontem, até caber no tempo livre e na sua Energia. A IA só escreve o motivo. Nada muda sem você aceitar.',
  },
  'small-wins': {
    name: 'Modo vitórias pequenas',
    why: () =>
      'Os últimos 3 dias fecharam sem nenhuma tarefa ou manutenção concluída. Espera se outra ajuda já estiver na vez.',
    needs: 'game',
  },
  'fresh-start': {
    name: 'Marco de recomeço',
    why: () =>
      'Hoje é segunda-feira, dia 1º ou o dia seguinte a um feriado, e nenhuma outra ajuda está na vez.',
    key: 'freshStart',
  },
  'guardian-rule': {
    name: 'Ideia de regra da semana',
    why: () =>
      'Você abriu a mesma fonte 5 vezes ou mais em 7 dias, por 30 minutos ou mais, e nenhuma regra sua cuida dela.',
    needs: 'monitoring',
  },
} satisfies Record<string, Suggestion>;

const ESCOLHAS = {
  'day-mode': {
    name: 'Modo do dia',
    why: () =>
      'Compara a Energia desta manhã com a sua média. Baixa, o dia cabe só 60%; alta, oferece 120%.',
    key: 'dayModesEnabled',
    needs: 'game',
  },
  'short-today': {
    name: 'Lista Hoje curta',
    why: () => 'Mostra as 7 tarefas mais importantes e guarda o resto em “mais N”.',
    key: 'minimalToday',
  },
  'closing-prep': {
    name: 'Tarefas sugeridas para amanhã',
    why: () =>
      'Ao encerrar o dia, mostra até 8 quests abertas, das mais prioritárias e com prazo mais perto.',
  },
} satisfies Record<string, Suggestion>;

const INTERVENCOES = {
  'distraction-streak': {
    name: 'Retomada depois de distrações',
    why: (s) =>
      `A Vigília viu ${s.distractionStreakThreshold} ou mais momentos seguidos fora de foco. Espera 45 minutos entre um aviso e outro.`,
    needs: 'monitoring',
  },
  break: {
    name: 'Pausa no foco longo',
    why: (s) =>
      s.ultradianBreakMinutes
        ? `Você está em foco há cerca de ${s.ultradianBreakMinutes} minutos, o tempo que escolheu.`
        : 'Você está em foco há mais tempo do que costuma manter antes de cansar (80 minutos no começo).',
    key: 'ultradianBreakEnabled',
    needs: 'game',
  },
  'effort-question': {
    name: 'Perguntas de esforço e de qualidade',
    why: () =>
      'Você concluiu uma missão ou sessão de 25 minutos ou mais. As respostas ajudam a prever o seu esforço.',
    key: 'rpePromptEnabled',
  },
  debrief: {
    name: 'Conversa ao encerrar o dia',
    why: () =>
      'Uma tarefa levou o dobro ou a metade do plano, ou foi adiada 3 vezes. No máximo uma conversa por dia.',
    key: 'debriefEnabled',
  },
} satisfies Record<string, Suggestion>;

const ALL = { ...AVISOS, ...TELAS, ...ESCOLHAS, ...INTERVENCOES };
export type SuggestionId = keyof typeof ALL;
export const SUGGESTIONS: Record<SuggestionId, Suggestion> = ALL;

const ids = (group: object) => Object.keys(group) as SuggestionId[];
export const SUGGESTION_GROUPS: Array<{ title: string; ids: SuggestionId[] }> = [
  { title: 'Avisos', ids: ids(AVISOS) },
  { title: 'Sugestões nas telas', ids: ids(TELAS) },
  { title: 'O que o app escolhe por você', ids: ids(ESCOLHAS) },
  { title: 'Intervenções e perguntas', ids: ids(INTERVENCOES) },
];

export function isSuggestionOn(s: Settings, id: SuggestionId): boolean {
  const { key } = SUGGESTIONS[id];
  if (key === 'freshStart') return s.enabledModules?.freshStart !== false;
  return key ? s[key] !== false : !s.mutedSuggestions?.includes(id);
}

/** O que mandar para `/settings` ao ligar ou desligar uma sugestão. */
export function suggestionPatch(s: Settings, id: SuggestionId, on: boolean): Partial<Settings> {
  const { key } = SUGGESTIONS[id];
  if (key === 'freshStart') return { enabledModules: { ...s.enabledModules, freshStart: on } };
  if (key) return { [key]: on };
  const others = (s.mutedSuggestions ?? []).filter((muted) => muted !== id);
  return { mutedSuggestions: on ? others : [...others, id] };
}

/** Por que uma sugestão ligada não aparece agora; vazio quando nada a impede. */
export function suggestionBlocked(s: Settings, id: SuggestionId): string {
  const { needs } = SUGGESTIONS[id];
  if (needs === 'notifications' && s.silenceNotifications) return 'As notificações estão silenciadas.';
  if (needs === 'game' && !s.gamificationEnabled) return 'Só aparece com o jogo ligado.';
  if (needs === 'monitoring' && !s.monitoringEnabled) return 'Só aparece com a Vigília ligada.';
  return '';
}

/** De qual sugestão veio um aviso do servidor; `null` nas regras que a própria pessoa escreveu. */
export function interventionSuggestion(log: {
  ruleId?: string | null;
  triggerType: string;
}): SuggestionId | null {
  if (log.ruleId) return null;
  const byTrigger: Record<string, SuggestionId> = {
    'distraction-streak': 'distraction-streak',
    'dopamine-quota': 'quota-notice',
    'vital-critical': 'vitals',
    'ultradian-break': 'break',
  };
  return byTrigger[log.triggerType] ?? null;
}
