// Técnicas pessoais, "quando eu travo, eu faço X" (Fase 15B, Fatia 5, itens 29 e 30). Regras puras.
import type { MomentFacts } from '../../journal/rules/moment-facts.util';
import { matches, type PatternContext, type PatternTopic } from './patterns.util';

export const TECHNIQUE_LIMITS = { when: 120, then: 240, total: 100, suggested: 2 } as const;

/** A partir de quantos adiamentos uma técnica sem situação própria faz sentido numa tarefa. */
const STUCK_POSTPONES = 2;

/** O texto inicial da técnica que nasce de um padrão; a pessoa pode mudar depois. */
export const TECHNIQUE_TEXT: Record<PatternTopic, { when: string; then: string }> = {
  unclear: {
    when: 'eu não souber por onde começar',
    then: 'escrevo em uma frase quando a tarefa está pronta e divido em passos',
  },
  'too-big': {
    when: 'a tarefa parecer grande demais',
    then: 'divido em passos de até 25 minutos e faço só o primeiro',
  },
  'missing-material': {
    when: 'faltar material ou informação',
    then: 'separo tudo o que preciso antes de começar',
  },
  fatigue: {
    when: 'eu estiver sem energia',
    then: 'troco por uma tarefa leve ou faço uma pausa de 10 minutos',
  },
  interruptions: {
    when: 'uma interrupção quebrar o foco',
    then: 'silencio os avisos e retomo pelo último passo que fiz',
  },
  avoidance: {
    when: 'eu estiver evitando começar',
    then: 'faço só 5 minutos, sem compromisso de continuar',
  },
  postponed: {
    when: 'eu pensar em adiar de novo',
    then: 'faço só 5 minutos antes de mudar a data',
  },
};

export interface TaskSituation {
  facts: MomentFacts;
  postponeCount: number;
}

/** Esta técnica combina com a tarefa agora? Sem situação definida, só quando a tarefa já foi adiada. */
export function fitsTask(
  context: PatternContext | null,
  { facts, postponeCount }: TaskSituation,
): boolean {
  // "em missões" vale para quase tudo: não ajuda a escolher
  if (!context || context.type === 'any' || context.type === 'kind') {
    return postponeCount >= STUCK_POSTPONES;
  }
  return matches(context, facts) === true;
}
