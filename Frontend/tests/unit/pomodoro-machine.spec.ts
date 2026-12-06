import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POMODORO_CONFIG as CFG,
  breakAfterFocus,
  finish,
  initialState,
  isFinished,
  pause,
  remaining,
  resume,
  secondsFor,
  start,
  type PomodoroConfig,
} from '~/composables/utils/pomodoroMachine';

const T = 1_800_000_000_000; // um instante qualquer, em ms
const iso = (ms: number) => new Date(ms).toISOString();
const running = (
  now = T,
  kind: 'focus' | 'short-break' | 'long-break' | 'sprint' = 'focus',
  cfg: PomodoroConfig = CFG,
) =>
  start(initialState(), now, kind, kind === 'short-break' || kind === 'long-break' ? null : 't1', cfg);

describe('secondsFor e start', () => {
  it('cada tipo usa a sua duração', () => {
    expect(secondsFor('focus', CFG)).toBe(1500);
    expect(secondsFor('short-break', CFG)).toBe(300);
    expect(secondsFor('long-break', CFG)).toBe(900);
    expect(secondsFor('sprint', CFG)).toBe(120);
  });

  it('start deixa a sessão rodando com o fim marcado no relógio', () => {
    const s = running();
    expect(s).toMatchObject({
      status: 'running',
      kind: 'focus',
      taskId: 't1',
      plannedSeconds: 1500,
      startedAt: T,
    });
    expect(s.endsAt).toBe(T + 1500_000);
    expect(s.remainingSeconds).toBeNull();
  });

  it('start mantém a contagem de focos do ciclo', () => {
    expect(start({ ...initialState(), focusDone: 3 }, T, 'focus', 't1', CFG).focusDone).toBe(3);
  });
});

describe('remaining e isFinished', () => {
  it('conta pelo relógio, arredondando para cima', () => {
    const s = running();
    expect(remaining(s, T)).toBe(1500);
    expect(remaining(s, T + 1)).toBe(1500); // 1499,999 s ainda mostra 25:00
    expect(remaining(s, T + 1000)).toBe(1499);
    expect(remaining(s, T + 1500_000 - 1)).toBe(1);
    expect(remaining(s, T + 1500_000)).toBe(0);
  });

  it('um relógio que passou muito do fim (aba dormindo) não fica negativo', () => {
    expect(remaining(running(), T + 99_999_999)).toBe(0);
    expect(isFinished(running(), T + 99_999_999)).toBe(true);
  });

  it('só termina quando está rodando e o tempo acabou', () => {
    expect(isFinished(running(), T + 1499_999)).toBe(false);
    expect(isFinished(running(), T + 1500_000)).toBe(true);
    expect(isFinished(initialState(), T + 9e9)).toBe(false);
    expect(isFinished(pause(running(), T + 10_000), T + 9e9)).toBe(false); // pausada não termina
  });

  it('parado, não falta tempo', () => {
    expect(remaining(initialState(), T)).toBe(0);
  });
});

describe('pause e resume', () => {
  it('pausar guarda o que faltava e o relógio deixa de contar', () => {
    const p = pause(running(), T + 600_000);
    expect(p).toMatchObject({ status: 'paused', remainingSeconds: 900, endsAt: null });
    expect(remaining(p, T + 600_000)).toBe(900);
    expect(remaining(p, T + 99_000_000)).toBe(900);
  });

  it('retomar põe um novo fim no relógio a partir de agora', () => {
    const p = pause(running(), T + 600_000);
    const r = resume(p, T + 5_000_000);
    expect(r.status).toBe('running');
    expect(r.endsAt).toBe(T + 5_000_000 + 900_000);
    expect(remaining(r, T + 5_000_000)).toBe(900);
    expect(r.remainingSeconds).toBeNull();
  });

  it('pausar fora de uma sessão rodando e retomar fora de uma pausada não mudam nada', () => {
    const idle = initialState();
    expect(pause(idle, T)).toBe(idle);
    const r = running();
    expect(resume(r, T)).toBe(r);
    const p = pause(r, T);
    expect(pause(p, T)).toBe(p);
  });
});

describe('breakAfterFocus', () => {
  it('a pausa longa vem a cada quarto foco completo', () => {
    expect([1, 2, 3, 4, 5, 8].map((n) => breakAfterFocus(n, CFG))).toEqual([
      'short-break',
      'short-break',
      'short-break',
      'long-break',
      'short-break',
      'long-break',
    ]);
    expect(breakAfterFocus(0, CFG)).toBe('short-break');
    expect(breakAfterFocus(2, { ...CFG, focusBeforeLongBreak: 2 })).toBe('long-break');
  });
});

describe('finish', () => {
  it('sem sessão, não há registro e nada muda', () => {
    const idle = initialState();
    expect(finish(idle, T, true, CFG)).toEqual({ record: null, next: idle });
  });

  it('foco completo gera o registro inteiro e já começa a pausa curta', () => {
    const end = T + 1500_000;
    const { record, next } = finish(running(), end, true, CFG);
    expect(record).toEqual({
      kind: 'focus',
      taskId: 't1',
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
      switchReason: null,
      startedAt: iso(T),
      endedAt: iso(end),
    });
    expect(next).toMatchObject({
      status: 'running',
      kind: 'short-break',
      taskId: null,
      plannedSeconds: 300,
      focusDone: 1,
    });
    expect(next.endsAt).toBe(end + 300_000);
  });

  it('o quarto foco completo leva à pausa longa', () => {
    const s = { ...running(), focusDone: 3 };
    const { next } = finish(s, T + 1500_000, true, CFG);
    expect(next).toMatchObject({ kind: 'long-break', plannedSeconds: 900, focusDone: 4 });
  });

  it('a pausa longa terminada recomeça o ciclo e para', () => {
    const s = { ...running(T, 'long-break'), focusDone: 4 };
    const { record, next } = finish(s, T + 900_000, true, CFG);
    expect(record).toMatchObject({ kind: 'long-break', taskId: null, completed: true });
    expect(next).toEqual({ ...initialState(), focusDone: 0 });
  });

  it('a pausa curta terminada para e mantém a contagem de focos', () => {
    const s = { ...running(T, 'short-break'), focusDone: 2 };
    const { next } = finish(s, T + 300_000, true, CFG);
    expect(next).toEqual({ ...initialState(), focusDone: 2 });
  });

  it('pular um foco registra só o tempo que passou, como não completo, e não começa pausa', () => {
    const { record, next } = finish(running(), T + 600_000, false, CFG);
    expect(record).toMatchObject({ plannedSeconds: 1500, actualSeconds: 600, completed: false });
    expect(next).toEqual(initialState());
    expect(next.focusDone).toBe(0); // foco não completo não conta no ciclo
  });

  it('o tempo registrado nunca passa do previsto nem fica negativo', () => {
    expect(finish(running(), T + 99_999_999, false, CFG).record!.actualSeconds).toBe(1500);
    expect(finish(running(), T - 5_000, false, CFG).record!.actualSeconds).toBe(0);
  });

  it('pausada, o registro usa o que faltava na pausa (o relógio parado não conta)', () => {
    const p = pause(running(), T + 600_000);
    const { record } = finish(p, T + 99_000_000, false, CFG);
    expect(record!.actualSeconds).toBe(600);
  });

  it('a razão de troca só vai em foco e sprint', () => {
    expect(finish(running(), T + 1000, false, CFG, 'blocked').record!.switchReason).toBe('blocked');
    expect(finish(running(T, 'sprint'), T + 1000, false, CFG, 'blocked').record!.switchReason).toBe(
      'blocked',
    );
    expect(
      finish(running(T, 'short-break'), T + 1000, false, CFG, 'blocked').record!.switchReason,
    ).toBeNull();
  });

  it('sprint completo não conta como foco do ciclo nem começa pausa', () => {
    const { record, next } = finish(running(T, 'sprint'), T + 120_000, true, CFG);
    expect(record).toMatchObject({
      kind: 'sprint',
      plannedSeconds: 120,
      actualSeconds: 120,
      completed: true,
    });
    expect(next).toEqual(initialState());
  });
});

describe('finish: terminar antes do tempo', () => {
  it('conta como completo, com o tempo que passou, e começa a pausa', () => {
    const s = running();
    const { record, next } = finish(s, T + 600_000, true, CFG, null, true);
    expect(record).toMatchObject({ completed: true, actualSeconds: 600 });
    expect(next.kind).toBe('short-break');
    expect(next.focusDone).toBe(1);
  });
});
