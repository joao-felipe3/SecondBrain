// "Se X, então Y" para cada padrão (Fase 15B, itens 19 e 21). Usa só gatilhos que o `if_then_rules` já sabe observar.
import type { IfThenAction, IfThenTrigger } from '../../monitoring/schemas/if-then-rule.schema';
import type { Pattern, PatternTopic } from './patterns.util';

export interface CopingRule {
  name: string;
  /** A regra inteira, como a pessoa a lê antes de confirmar. */
  text: string;
  trigger: IfThenTrigger;
  action: IfThenAction;
}

const onPostpone: IfThenTrigger = { type: 'task-postponed', minPostpones: 2 };
const onLowEnergy: IfThenTrigger = { type: 'low-checkin', maxRating: 2 };

const BY_TOPIC: Record<PatternTopic, CopingRule> = {
  unclear: {
    name: 'Adiada 2 vezes: definir melhor',
    text: 'Se eu adiar uma tarefa 2 vezes, então escrevo quando ela está pronta e divido em passos.',
    trigger: onPostpone,
    action: {
      type: 'suggest-decompose',
      message: 'Escreva quando ela está pronta e divida em passos pequenos.',
    },
  },
  'too-big': {
    name: 'Adiada 2 vezes: dividir',
    text: 'Se eu adiar uma tarefa 2 vezes, então divido em passos menores.',
    trigger: onPostpone,
    action: {
      type: 'suggest-decompose',
      message: 'Talvez ela esteja grande. Divida em passos menores.',
    },
  },
  'missing-material': {
    name: 'Adiada 2 vezes: conferir o material',
    text: 'Se eu adiar uma tarefa 2 vezes, então confiro se falta material ou informação.',
    trigger: onPostpone,
    action: {
      type: 'custom-message',
      message: 'Falta algum material ou informação? Separe isso primeiro.',
    },
  },
  fatigue: {
    name: 'Energia baixa: algo leve',
    text: 'Se meu check-in vier baixo, então escolho uma tarefa leve.',
    trigger: onLowEnergy,
    action: { type: 'suggest-upkeep', message: 'Energia baixa. Que tal algo leve agora?' },
  },
  interruptions: {
    name: 'Foco interrompido: retomar',
    text: 'Se meu foco for interrompido, então silencio os avisos e retomo.',
    trigger: { type: 'focus-interrupted' },
    action: { type: 'resume-mission', message: 'Silencie os avisos e retome de onde parou.' },
  },
  avoidance: {
    name: 'Adiada 2 vezes: só 5 minutos',
    text: 'Se eu adiar uma tarefa 2 vezes, então faço só 5 minutos dela.',
    trigger: onPostpone,
    action: {
      type: 'suggest-5min-sprint',
      message: 'Só 5 minutos, sem compromisso de continuar.',
      sprintMinutes: 5,
    },
  },
  postponed: {
    name: 'Adiada 2 vezes: só 5 minutos',
    text: 'Se eu adiar uma tarefa 2 vezes, então faço só 5 minutos dela.',
    trigger: onPostpone,
    action: {
      type: 'suggest-5min-sprint',
      message: 'Só 5 minutos, sem compromisso de continuar.',
      sprintMinutes: 5,
    },
  },
};

/** Nos adiamentos, a situação diz qual das respostas combina mais. */
export function copingRuleFor({ topic, context }: Pattern): CopingRule {
  if (topic === 'postponed' && context.type === 'vague') return BY_TOPIC.unclear;
  if (topic === 'postponed' && context.type === 'low-energy') return BY_TOPIC.fatigue;
  return BY_TOPIC[topic];
}
