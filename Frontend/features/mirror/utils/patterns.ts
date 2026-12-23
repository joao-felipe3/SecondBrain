// Padrões do Espelho (Fase 15B, Fatia 3): tipos e textos, sem Vue.
import { BOTTLENECK_LABELS, WAY_LABELS } from './debrief';

export interface PatternView {
  key: string;
  topic: string;
  context: { type: string; value: string | null };
  count: number;
  total: number;
  rule: string;
  ruleActive: boolean;
}
export interface PatternsView {
  windowDays: number;
  minCount: number;
  conversations: number;
  patterns: PatternView[];
  helped: Array<{ way: string; count: number }>;
}

const PERIODS = ['de madrugada', 'de manhã', 'à tarde', 'à noite'];

function contextText({ type, value }: PatternView['context']): string {
  switch (type) {
    case 'tag':
      // sem etiqueta, o projeto faz as vezes de uma, e o id dele não diz nada a quem lê
      return value?.startsWith('project:') ? 'num mesmo projeto' : `em “${value}”`;
    case 'period':
      return PERIODS[Number(value)] ?? '';
    case 'kind':
      return value === 'upkeep' ? 'em manutenções' : 'em missões';
    case 'low-energy':
      return 'com a energia baixa';
    case 'vague':
      return 'em tarefas sem uma definição clara';
    default:
      return 'em situações variadas';
  }
}

/** "Cansaço aparece mais à noite" */
export const patternTitle = ({ topic, context }: PatternView): string => {
  const what = topic === 'postponed' ? 'Adiar' : (BOTTLENECK_LABELS[topic] ?? topic);
  const verb = context.type === 'any' ? 'se repete' : 'aparece mais';
  return `“${what}” ${verb} ${contextText(context)}`;
};

/** Em quantas vezes se baseia. */
export const patternBasis = ({ topic, count, total, context }: PatternView): string =>
  topic === 'postponed'
    ? `${count} adiamentos em ${total} momentos parecidos`
    : `${count} de ${total} conversas${context.type === 'any' ? '' : ' nessa situação'}`;

export const helpedText = (helped: PatternsView['helped']): string =>
  helped
    .slice(0, 3)
    .map(({ way, count }) => `${WAY_LABELS[way] ?? way} (${count})`)
    .join(' · ');
