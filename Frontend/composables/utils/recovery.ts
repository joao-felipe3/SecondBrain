// Quests de Recuperação e pausa ultradiana (Fase 14, itens 20 a 26): formatos do servidor e as contas da tela.
import type { CharacterSnapshot } from './character';
import type { PomodoroState } from './pomodoroMachine';

export type RecoveryQuestId = 'sigh' | 'walk';

export interface RhythmView {
  minutes: number;
  source: 'default' | 'learned' | 'fixed';
  samples: number;
}

export interface RecoveryView {
  active: boolean;
  quests: Record<RecoveryQuestId, { seconds: number; sanity: number; energy: number }>;
  rewards: { left: number; nextAt: string | null };
  rhythm: RhythmView;
}

export interface RecoveryResult {
  rewarded: boolean;
  gained: { sanity: number; energy: number; xp: number; herbs: number };
  rewards: RecoveryView['rewards'];
  character: CharacterSnapshot;
}

export const RECOVERY_QUEST_INFO: Record<
  RecoveryQuestId,
  { name: string; icon: string; about: string }
> = {
  sigh: {
    name: 'Suspiro fisiológico',
    icon: '🌬️',
    about: 'Duas inspirações pelo nariz e uma expiração longa pela boca, por 2 minutos.',
  },
  walk: {
    name: 'Caminhada',
    icon: '🥾',
    about: 'Dez minutos andando, com o olhar solto no que estiver longe.',
  },
};

/** Quanto dura cada uma, em segundos. */
export const QUEST_SECONDS: Record<RecoveryQuestId, number> = { sigh: 120, walk: 600 };

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Quantos prêmios restam hoje, sem cobrança. */
export function rewardsText({ left, nextAt }: RecoveryView['rewards']): string {
  if (!left) return 'Os prêmios de hoje acabaram. As quests continuam aqui para você descansar.';
  if (nextAt) return `A próxima volta a dar prêmio às ${hhmm(nextAt)}.`;
  return left === 1 ? 'Resta 1 quest com prêmio hoje.' : `Restam ${left} quests com prêmio hoje.`;
}

/** "+12 de Sanidade, +5 XP e 1 erva" */
export function gainedText(gained: Partial<RecoveryResult['gained']>): string {
  const parts = [
    gained.sanity ? `+${gained.sanity} de Sanidade` : '',
    gained.energy ? `+${gained.energy} de Energia` : '',
    gained.xp ? `+${gained.xp} XP` : '',
    gained.herbs ? `${gained.herbs} erva` : '',
  ].filter(Boolean);
  if (parts.length < 2) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
}

/** Sequências longas que o servidor pede antes de aprender. */
const SAMPLES_TO_LEARN = 10;

export function rhythmText({ minutes, source, samples }: RhythmView): string {
  if (source === 'fixed') return `Você fixou em ${minutes} min.`;
  if (source === 'learned') {
    return `Aprendido com ${samples} sequências longas: você costuma parar, se cansar ou ser interrompido por volta de ${minutes} min.`;
  }
  const missing = Math.max(1, SAMPLES_TO_LEARN - samples);
  const wait = missing === 1 ? 'Falta 1 sequência' : `Faltam ${missing} sequências`;
  return `Por enquanto, ${minutes} min. ${wait} de 45 min ou mais para aprender o seu ritmo.`;
}

export type BreathPhase = 'inhale' | 'top-up' | 'exhale';

/** O suspiro: 3 s inspirando, 1 s completando e 6 s soltando. */
export function breathPhase(elapsedSeconds: number): BreathPhase {
  const second = Math.floor(elapsedSeconds) % 10;
  if (second < 3) return 'inhale';
  return second < 4 ? 'top-up' : 'exhale';
}

/** Segundos que faltam na etapa atual: guia também quem usa o sistema com menos animação. */
export function breathCount(elapsedSeconds: number): number {
  const second = Math.floor(elapsedSeconds) % 10;
  if (second < 3) return 3 - second;
  return second < 4 ? 1 : 10 - second;
}

export const BREATH_LABELS: Record<BreathPhase, string> = {
  inhale: 'Inspire pelo nariz',
  'top-up': 'Mais um pouco de ar',
  exhale: 'Solte devagar pela boca',
};

/** A mandala abre quase toda, completa com o segundo ar e fecha devagar. */
export const BREATH_STEPS: { id: BreathPhase; text: string; seconds: number; level: number }[] = [
  { id: 'inhale', text: 'Inspire 3s', seconds: 3, level: 0.7 },
  { id: 'top-up', text: 'Complete 1s', seconds: 1, level: 1.05 },
  { id: 'exhale', text: 'Solte 6s', seconds: 6, level: 0 },
];

/** Intervalo que conta como pausa (o mesmo do servidor). */
export const BREAK_MS = 3 * 60_000;

/** A sequência de foco sem pausa deste navegador e o que já foi feito do aviso dela. */
export interface FocusTrack {
  startedAt: number;
  lastActiveAt: number;
  /** Trecho contínuo do relógio: muda a cada sessão e a cada retomada. */
  segment: string;
  phase: 'none' | 'asked' | 'snoozed' | 'accepted' | 'closed';
  snoozeUntil: number;
}

const isFocusRunning = (state: PomodoroState) =>
  state.status === 'running' && ['focus', 'maker', 'sprint'].includes(state.kind);
const segmentOf = (state: PomodoroState) => `${state.startedAt}:${state.endsAt}`;

/** Há quanto tempo (ms) a pessoa está parada, ou ficou antes do trecho atual. */
export function restOf(track: FocusTrack, state: PomodoroState, now: number): number {
  if (!isFocusRunning(state)) return Math.max(0, now - track.lastActiveAt);
  if (track.segment === segmentOf(state)) return 0;
  // sessão nova: começou em `startedAt`; retomada: começou agora há pouco
  const started = state.startedAt ?? now;
  return Math.max(0, (started > track.lastActiveAt ? started : now) - track.lastActiveAt);
}

/** Atualiza a sequência com o estado do relógio. Uma pausa de 3 min começa outra. */
export function observeFocus(
  track: FocusTrack | null,
  state: PomodoroState,
  now: number,
): FocusTrack | null {
  if (!isFocusRunning(state)) return track;
  const segment = segmentOf(state);
  const lastActiveAt = Math.min(now, state.endsAt ?? now);
  if (track && restOf(track, state, now) < BREAK_MS) return { ...track, segment, lastActiveAt };
  const started = state.startedAt ?? now;
  return {
    startedAt: !track || started > track.lastActiveAt ? started : now,
    lastActiveAt,
    segment,
    phase: 'none',
    snoozeUntil: 0,
  };
}

export const trackMinutes = (track: FocusTrack) => (track.lastActiveAt - track.startedAt) / 60_000;

/** A hora (ms) em que a pausa vai ser sugerida, se o relógio seguir. Nulo: já foi, ou a sequência ainda não o viu. */
export function breakAt(
  track: FocusTrack | null,
  state: PomodoroState,
  limitMinutes: number,
): number | null {
  if (!track || !isFocusRunning(state) || track.segment !== segmentOf(state)) return null;
  const limit = track.startedAt + limitMinutes * 60_000;
  if (track.phase === 'snoozed') return Math.max(limit, track.snoozeUntil);
  return track.phase === 'none' ? limit : null;
}

/** Hora de sugerir a pausa: passou do limite e ainda não houve aviso (ou o adiamento venceu). */
export const breakIsDue = (track: FocusTrack, limitMinutes: number, now: number): boolean =>
  trackMinutes(track) >= limitMinutes &&
  (track.phase === 'none' || (track.phase === 'snoozed' && now >= track.snoozeUntil));
