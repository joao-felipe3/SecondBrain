// Vitais do herói (Fase 14): o formato de `GET /character/:userId/vitals` e os textos das quatro barras (ADR-023).
import type { CharacterSnapshot } from './character';

export type VitalId = 'hp' | 'energy' | 'sanity' | 'durability';
export type VitalSource = 'manual' | 'app' | 'upkeep' | 'health';

export interface VitalView {
  vital: VitalId;
  enabled: boolean;
  value: number;
  max: number;
  level: 'ok' | 'low' | 'critical';
  estimated: boolean;
  effect: { kind: 'buff' | 'debuff'; name: string; description: string } | null;
  trend: { day: string; value: number | null }[];
  reasons: { at: string; delta: number | null; label: string; source: VitalSource }[];
}

export interface VitalsResponse {
  status: 'active' | 'paused' | 'disabled';
  today: string;
  vitals: VitalView[];
  /** O que tirou Sanidade nos 7 dias, da maior perda para a menor. */
  pressure?: { cause: string; label: string; count: number; delta: number }[];
}

export type StressLevel = 'calm' | 'normal' | 'high';

export const STRESS_OPTIONS: ReadonlyArray<{ value: StressLevel; label: string }> = [
  { value: 'calm', label: 'Calma' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'Alta' },
];

export const VITAL_INFO: Record<VitalId, { name: string; icon: string; about: string }> = {
  hp: { name: 'Vida', icon: '❤️', about: 'Resistência no jogo: cai com prazos vencidos e no combate.' },
  energy: { name: 'Energia', icon: '⚡', about: 'O combustível do dia, corpo e mente.' },
  sanity: {
    name: 'Sanidade',
    icon: '🌙',
    about: 'Pressão e estresse: prazos, interrupções e foco sem pausa.',
  },
  durability: { name: 'Durabilidade', icon: '🛡️', about: 'A manutenção da base: sono, comida e ordem.' },
};

export const SOURCE_LABELS: Record<VitalSource, string> = {
  manual: 'você registrou',
  app: 'automático',
  upkeep: 'manutenção',
  health: 'relógio',
};

export const LEVEL_LABELS: Record<VitalView['level'], string> = {
  ok: '',
  low: 'baixa',
  critical: 'crítica',
};

export const percentOf = (value: number, max: number) =>
  max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;

/** "▲ 12 desde 15/12", "▼ 5 desde..." ou "estável desde...": hoje contra o primeiro dia conhecido da tendência. */
export function trendSummary(trend: VitalView['trend']): string {
  const known = trend.filter((p): p is { day: string; value: number } => p.value !== null);
  if (known.length < 2) return 'sem histórico ainda';
  const diff = Math.round(known[known.length - 1]!.value - known[0]!.value);
  const [, month, day] = known[0]!.day.split('-');
  const since = `desde ${day}/${month}`;
  if (!diff) return `estável ${since}`;
  return `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff)} ${since}`;
}

/** Abaixo disto Vida, Energia e Sanidade ficam críticas (o mesmo corte do servidor). */
const CRITICAL_PERCENT = 25;

/** Os vitais críticos agora. A Durabilidade fica de fora: a armadura avariada já tem o aviso dela. */
export const criticalVitals = (snap: CharacterSnapshot | null): VitalId[] =>
  hudVitals(snap)
    .filter((b) => b.vital !== 'durability' && b.percent < CRITICAL_PERCENT)
    .map((b) => b.vital);

/** "A energia está no fim": os vitais que falam da pessoa, para a salvaguarda do Carrasco. A Vida é só do jogo. */
export function wellbeingWarning(snap: CharacterSnapshot | null): string {
  const critical = criticalVitals(snap);
  const energy = critical.includes('energy');
  const sanity = critical.includes('sanity');
  if (energy && sanity) return 'Sua Energia e sua Sanidade estão críticas';
  if (energy) return 'Sua Energia está crítica';
  return sanity ? 'Sua Sanidade está crítica' : '';
}

/** As barras do cabeçalho saem do snapshot, que já está carregado. Sem leitura ou desligada, a barra não aparece. */
export function hudVitals(snap: CharacterSnapshot | null) {
  if (!snap || snap.status === 'disabled') return [];
  const durability = snap.durability as { enabled?: boolean; value?: number } | null | undefined;
  const bars: { vital: VitalId; percent: number }[] = [
    { vital: 'hp', percent: percentOf(snap.hp, snap.maxHp) },
  ];
  if (typeof snap.energy === 'number') bars.push({ vital: 'energy', percent: snap.energy });
  if (typeof snap.sanity === 'number') bars.push({ vital: 'sanity', percent: snap.sanity });
  if (durability?.enabled && typeof durability.value === 'number') {
    bars.push({ vital: 'durability', percent: durability.value });
  }
  return bars;
}
