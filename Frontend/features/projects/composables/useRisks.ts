// Registro de riscos do projeto pessoal (dados de /projects/:id/risks; ver risk.service.ts no Backend).

export type RiskSeverity = 'baixa' | 'média' | 'alta';
export type RiskStatus = 'identificado' | 'mitigando' | 'resolvido' | 'aceito';

export type RiskResponse = 'watch' | 'habit' | 'plan' | 'once' | 'accept';
export type SignalMetric = 'weekly_hours' | 'weeks_without_session' | 'wave_delay_days' | 'manual';

export interface RiskSignal {
  metric: SignalMetric;
  threshold: number;
  weeks: number;
}

export interface SignalReading {
  state: 'ok' | 'triggered' | 'ask' | 'no_data';
  detail: string;
}

export type RiskBucket = 'triggered' | 'decide' | 'watching' | 'closed';

export interface RiskBoardItem {
  risk: Risk;
  bucket: RiskBucket;
  reading: SignalReading | null;
}

export interface RiskBoard {
  items: RiskBoardItem[];
  packages: Array<{ id: string; name: string }>;
  weeklyHours: number | null;
}

export interface Risk {
  _id: string;
  projectId: string;
  description: string;
  probability: number;
  impact: number;
  severity: RiskSeverity;
  mitigationPlan?: string | null;
  trigger?: string | null;
  status: RiskStatus;
  source?: 'ai' | 'manual';
  taskId?: string | null;
  habitTaskId?: string | null;
  response?: RiskResponse | null;
  suggestedResponse?: RiskResponse | null;
  signal?: RiskSignal | null;
  reviewAt?: string | null;
  createdAt?: string;
}

const SEVERITY_ORDER: Record<RiskSeverity, number> = { alta: 0, média: 1, baixa: 2 };
export function severityMeta(severity: RiskSeverity): { label: string; tone: string } {
  if (severity === 'alta') return { label: 'Alta', tone: 'high' };
  if (severity === 'média') return { label: 'Média', tone: 'medium' };
  return { label: 'Baixa', tone: 'low' };
}

/** "Provável (60%)" — a probabilidade em palavras, com o número ao lado */
export function probabilityLabel(probability: number): string {
  const p = Math.max(0, Math.min(100, Math.round(Number(probability) || 0)));
  const word = p >= 70 ? 'Muito provável' : p >= 45 ? 'Provável' : p >= 20 ? 'Possível' : 'Improvável';
  return `${word} (${p}%)`;
}

/** "Impacto grande (4/5)" */
export function impactLabel(impact: number): string {
  const i = Math.max(1, Math.min(5, Math.round(Number(impact) || 1)));
  const word = i >= 5 ? 'enorme' : i >= 4 ? 'grande' : i >= 3 ? 'médio' : i >= 2 ? 'pequeno' : 'mínimo';
  return `Impacto ${word} (${i}/5)`;
}

/** Mais graves primeiro (severidade, depois probabilidade × impacto) */
export function sortByWeight<T extends { risk: Risk }>(items: T[]): T[] {
  const score = (r: Risk) => (Number(r.probability) / 100) * Number(r.impact);
  return [...items].sort(
    (a, b) =>
      SEVERITY_ORDER[a.risk.severity] - SEVERITY_ORDER[b.risk.severity] || score(b.risk) - score(a.risk),
  );
}

export const BUCKETS: Array<{ id: RiskBucket; title: string; hint: string }> = [
  { id: 'triggered', title: '🔔 Pede atenção', hint: 'O sinal apareceu, ou é hora de responder.' },
  { id: 'decide', title: '🧭 Decidir', hint: 'Escolha o que fazer com cada risco.' },
  { id: 'watching', title: '👁️ Em vigia', hint: 'Você já decidiu; o app acompanha o sinal.' },
  { id: 'closed', title: '🗄️ Aceitos e resolvidos', hint: '' },
];

export const RESPONSES: Array<{
  value: RiskResponse;
  icon: string;
  title: string;
  description: string;
}> = [
  {
    value: 'watch',
    icon: '👁️',
    title: 'Se acontecer, faço',
    description: 'Guardo a ação e acompanho o sinal. Só aparece quando o sinal surgir.',
  },
  {
    value: 'habit',
    icon: '🔁',
    title: 'Virar hábito',
    description: 'Uma rotina que previne o risco, repetida no mural.',
  },
  {
    value: 'plan',
    icon: '🗺️',
    title: 'Ajustar o plano',
    description: 'A causa está no planejamento: espalhar um pacote ou rever horas e prazo.',
  },
  {
    value: 'once',
    icon: '⚔️',
    title: 'Fazer uma vez',
    description: 'Uma ação pontual resolve: vira tarefa na onda atual.',
  },
  {
    value: 'accept',
    icon: '🤝',
    title: 'Aceitar',
    description: 'Não vale agir agora. Volta para a mesa numa data de revisão.',
  },
];

export const responseMeta = (value?: RiskResponse | null) =>
  RESPONSES.find((r) => r.value === value) ?? null;

export const SIGNAL_METRICS: Array<{ value: SignalMetric; title: string }> = [
  { value: 'weekly_hours', title: 'Horas por semana abaixo de um mínimo' },
  { value: 'weeks_without_session', title: 'Semanas sem registrar estudo' },
  { value: 'wave_delay_days', title: 'Onda atual atrasada' },
  { value: 'manual', title: 'Perguntar para mim de tempos em tempos' },
];

const fmtN = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/** Descrição do sinal acompanhado, em uma frase */
export function signalSentence(signal?: RiskSignal | null): string {
  if (!signal) return '';
  switch (signal.metric) {
    case 'weekly_hours':
      return `Disparo se eu ficar ${signal.weeks} semana(s) abaixo de ${fmtN(signal.threshold)} h.`;
    case 'weeks_without_session':
      return `Disparo se eu ficar ${signal.weeks} semana(s) sem registrar estudo.`;
    case 'wave_delay_days':
      return `Disparo se a onda atual passar de ${signal.threshold} dias de atraso.`;
    default:
      return `Pergunto a cada ${signal.weeks} semana(s) se aconteceu.`;
  }
}

/** Resumo do topo: quantos pedem atenção e quantos esperam decisão */
export function boardSummary(items: Array<{ bucket: RiskBucket }>): string {
  if (items.length === 0) return '';
  const count = (b: RiskBucket) => items.filter((i) => i.bucket === b).length;
  const parts: string[] = [];
  const triggered = count('triggered');
  const decide = count('decide');
  const watching = count('watching');
  if (triggered) parts.push(`${triggered} ${triggered === 1 ? 'pede' : 'pedem'} atenção`);
  if (decide) parts.push(`${decide} para decidir`);
  if (watching) parts.push(`${watching} em vigia`);
  return parts.length ? `${parts.join(' · ')}.` : 'Nada em aberto.';
}
