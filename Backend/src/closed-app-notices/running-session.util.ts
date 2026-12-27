import type { PushPayload } from '../notifications-push/push.service';
import type { SessionKind } from '../pomodoro/pomodoro-session.schema';

/** Com o app aberto quem avisa é a tela, e o servidor espera este tanto pela palavra dela. */
export const GRACE_MS = 4_000;
/** Aviso mais atrasado do que isto (o servidor estava desligado) já não ajuda. */
export const TOO_LATE_MS = 10 * 60_000;

export interface NextSession {
  kind: SessionKind;
  seconds: number;
}

/** A hora de sugerir a pausa, por volta de 80 min de foco sem parar. `stretch`: quando essa sequência começou. */
export interface UltradianBreak {
  stretch: string;
  at: Date;
}

export interface Clock {
  kind: SessionKind;
  endsAt: Date;
  next: NextSession | null;
  ultradian: UltradianBreak | null;
}

export interface EndedSession {
  kind: SessionKind;
  at: Date;
}

export const dueAtOf = ({ endsAt, ultradian }: Clock): Date =>
  new Date(Math.min(endsAt.getTime(), ultradian?.at.getTime() ?? Infinity) + GRACE_MS);

export interface Advance {
  clock: Clock | null;
  /** O que acabou por último: quem chega tarde não recebe uma fila de avisos. */
  ended: EndedSession | null;
  /** A sequência de foco que pede a pausa agora. */
  stretch: string | null;
}

/** Leva o relógio até `now`. */
export function advance(start: Clock, now: Date): Advance {
  const isPast = (at: Date) => at.getTime() + GRACE_MS <= now.getTime();
  let clock: Clock | null = start;
  let ended: EndedSession | null = null;
  while (clock && isPast(clock.endsAt)) {
    const { kind, endsAt, next }: Clock = clock;
    ended = { kind, at: endsAt };
    clock = next && {
      kind: next.kind,
      endsAt: new Date(endsAt.getTime() + next.seconds * 1000),
      next: null,
      ultradian: null,
    };
  }
  // o foco que acabou não pede mais a pausa
  const due: UltradianBreak | null =
    clock?.ultradian && isPast(clock.ultradian.at) ? clock.ultradian : null;
  if (clock && due) clock = { ...clock, ultradian: null };
  return { clock, ended, stretch: due?.stretch ?? null };
}

const BREAK_OVER = { title: 'Pausa terminada', body: 'Volte ao foco quando estiver pronto.' };

/** Os mesmos textos da tela (`usePomodoro.ts`). Nada aqui cita a missão: não há o que esconder no modo privado. */
export const END_NOTICES: Record<SessionKind, Pick<PushPayload, 'title' | 'body'>> = {
  focus: { title: 'Pomodoro completo', body: 'Hora da pausa.' },
  sprint: { title: 'Sprint feito', body: 'Que tal um pomodoro inteiro?' },
  maker: { title: 'Bloco Maker concluído', body: 'Hora do esfriamento de 45 s.' },
  'short-break': BREAK_OVER,
  'long-break': BREAK_OVER,
};
