import { addDays, normalizeTzOffset } from './game-days.util';
import { dayBounds, segmentsAround, type RoutineBlockData } from '../../routine/routine.util';

// Trava das fontes e passes (extensão da Fase 6, RF1 a RF22): regras puras, sem banco. A trava só existe porque a
// pessoa ligou, sempre tem prazo e sempre tem saída de emergência.

const MINUTE = 60_000;
const DAY_MINUTES = 1440;

export const LOCK_TUNING = {
  /** Sem renovar, a trava desliga (a ADR-019 não aceita bloqueio sem fim). */
  validDays: 30,
  /** Preço sugerido no formulário: 30 min custam 15 moedas. */
  coinsPerMinute: 0.5,
  dailyLimitMinutes: 60,
  dailyLimitMax: 480,
  freePassMinutes: 10,
  passMinutesMin: 5,
  passMinutesMax: 240,
  sourcesPerReward: 10,
} as const;

export const LOCK_SOURCE_TYPES = ['domain', 'app'] as const;
export interface LockSource {
  matchType: (typeof LOCK_SOURCE_TYPES)[number];
  /** Domínio sem `www.` nem caminho, ou o nome do programa (`leitor.exe`). Sempre minúsculo. */
  pattern: string;
}

export const sourceKey = (source: LockSource) => `${source.matchType}:${source.pattern}`;

// ------------------------------------------------------------------------------------------------ janela do dia

/** Um dia de trava, em ms desde 1970. */
export interface LockWindow {
  /** Dia local em que ela começa. */
  day: string;
  startsAt: number;
  endsAt: number;
}

export interface LockDayInput {
  routine: RoutineBlockData[];
  day: string;
  tzOffsetMinutes: number;
  /** Hora do encerramento nas Configurações: abre as fontes mesmo sem o ritual. */
  shutdownHour: number;
  /** Trancar também nos dias sem trabalho nem aula. */
  includeOffDays: boolean;
  /** Quando o ritual "Encerrar o dia" foi feito, se foi. */
  closedAt?: Date | string | null;
  /** Emergência ou folga por bem-estar: abre dali até o fim do dia. */
  releasedAt?: Date | string | null;
}

const msOf = (value: Date | string) => new Date(value).getTime();

/**
 * Do acordar da rotina ao encerramento do dia. O ritual só abre as fontes depois do último trabalho ou aula, para
 * encerrar cedo não virar atalho; a emergência abre na hora. `null`: nada se tranca neste dia.
 */
export function lockWindow(input: LockDayInput): LockWindow | null {
  const { routine, day, shutdownHour, includeOffDays, closedAt, releasedAt } = input;
  const segments = segmentsAround(routine, day);
  const work = segments.filter(
    (s) => (s.kind === 'work' || s.kind === 'class') && s.start >= 0 && s.start < DAY_MINUTES,
  );
  if (!work.length && !includeOffDays) return null;

  const midnight =
    Date.parse(`${day}T00:00:00.000Z`) + normalizeTzOffset(input.tzOffsetMinutes) * MINUTE;
  const at = (minutes: number) => midnight + minutes * MINUTE;
  const { wake } = dayBounds(segments);
  // encerrar à 1h é encerrar na madrugada seguinte
  const shutdown = shutdownHour * 60 > wake ? shutdownHour * 60 : shutdownHour * 60 + DAY_MINUTES;

  const startsAt = at(wake);
  let endsAt = at(shutdown);
  if (closedAt) {
    const workEnd = work.length ? at(Math.max(...work.map((s) => s.end))) : 0;
    endsAt = Math.min(endsAt, Math.max(msOf(closedAt), workEnd));
  }
  if (releasedAt) endsAt = Math.min(endsAt, msOf(releasedAt));
  return endsAt > startsAt ? { day, startsAt, endsAt } : null;
}

// --------------------------------------------------------------------------------------------- endurecer e afrouxar

/** O que uma recompensa que abre fontes promete: é nisto que afrouxar vale só amanhã. */
export interface UnlockTerms {
  active: boolean;
  /** Vazio: recompensa fora da tela, que não tranca nem abre nada. */
  sources: LockSource[];
  minutes: number;
  price: number;
  /** 0 = sem limite. */
  weeklyLimit: number;
}

const locks = (terms: UnlockTerms) => terms.active && terms.sources.length > 0;
const limitOf = (weeklyLimit: number) => (weeklyLimit > 0 ? weeklyLimit : Infinity);

/**
 * A mudança deixa mais fácil abrir uma fonte que já estava trancada? `lockedElsewhere` são as fontes de outras
 * recompensas ativas: ligar uma delas a uma recompensa mais barata também afrouxa.
 */
export function isLoosening(
  before: UnlockTerms | null,
  after: UnlockTerms,
  lockedElsewhere: ReadonlySet<string> = new Set(),
): boolean {
  const had = new Set(before && locks(before) ? before.sources.map(sourceKey) : []);
  const has = new Set(locks(after) ? after.sources.map(sourceKey) : []);
  const opensLocked = [...has].some((key) => !had.has(key) && lockedElsewhere.has(key));
  if (opensLocked) return true;
  if (!before || !had.size) return false;
  if ([...had].some((key) => !has.has(key) && !lockedElsewhere.has(key))) return true;
  if (!has.size) return false;
  return (
    after.price * before.minutes < before.price * after.minutes ||
    limitOf(after.weeklyLimit) > limitOf(before.weeklyLimit)
  );
}

/** O dia em que uma mudança que afrouxa passa a valer. */
export const looseningDay = (today: string) => addDays(today, 1);

// -------------------------------------------------------------------------------------------------- relógio do passe

export interface PassClock {
  /** Quanto falta, contado até `runningSince` se ele estiver correndo. */
  remainingMs: number;
  runningSince: Date | string | null;
}

export function remainingAt(clock: PassClock, now: Date): number {
  if (!clock.runningSince) return Math.max(0, clock.remainingMs);
  return Math.max(0, clock.remainingMs - Math.max(0, now.getTime() - msOf(clock.runningSince)));
}

export const runningUntil = (clock: PassClock): number | null =>
  clock.runningSince ? msOf(clock.runningSince) + clock.remainingMs : null;
