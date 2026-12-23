import {
  isLoosening,
  lockWindow,
  remainingAt,
  runningUntil,
  type UnlockTerms,
} from '@src/gamification/rules/source-lock.util';
import { cleanLockSources } from '@src/gamification/rules/lock-source-input.util';
import type { RoutineBlockData } from '@src/routine/routine.util';

const block = (over: Partial<RoutineBlockData>): RoutineBlockData => ({
  id: 'b',
  name: 'b',
  kind: 'work',
  daysOfWeek: [1, 2, 3, 4, 5],
  startMinute: 9 * 60,
  durationMinutes: 8 * 60,
  ...over,
});
const SLEEP = block({
  kind: 'sleep',
  daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
  startMinute: 23 * 60,
  durationMinutes: 480,
});
const ROUTINE = [SLEEP, block({})];
// 2026-12-09 é quarta; o fuso do Brasil é 180
const at = (time: string, day = '2026-12-09') => new Date(`${day}T${time}:00-03:00`);
const window = (over: Partial<Parameters<typeof lockWindow>[0]> = {}) =>
  lockWindow({
    routine: ROUTINE,
    day: '2026-12-09',
    tzOffsetMinutes: 180,
    shutdownHour: 22,
    includeOffDays: false,
    ...over,
  });

describe('janela da trava (RF6)', () => {
  it('vai do acordar da rotina à hora do encerramento', () => {
    expect(window()).toEqual({
      day: '2026-12-09',
      startsAt: at('07:00').getTime(),
      endsAt: at('22:00').getTime(),
    });
  });

  it('o ritual abre as fontes, mas nunca antes do fim do trabalho', () => {
    expect(window({ closedAt: at('19:30') })?.endsAt).toBe(at('19:30').getTime());
    expect(window({ closedAt: at('10:00') })?.endsAt).toBe(at('17:00').getTime());
    // encerrado só na manhã seguinte: vale a hora das configurações
    expect(window({ closedAt: at('08:00', '2026-12-10') })?.endsAt).toBe(at('22:00').getTime());
  });

  it('a emergência abre na hora, mesmo no meio do trabalho', () => {
    expect(window({ releasedAt: at('10:00') })?.endsAt).toBe(at('10:00').getTime());
    expect(window({ releasedAt: at('06:00') })).toBeNull();
  });

  it('dia sem trabalho nem aula fica livre, a não ser que a pessoa inclua', () => {
    const saturday = { day: '2026-12-12' };
    expect(window(saturday)).toBeNull();
    expect(window({ ...saturday, includeOffDays: true })?.startsAt).toBe(
      at('07:00', '2026-12-12').getTime(),
    );
    expect(window({ routine: [SLEEP, block({ exceptions: ['2026-12-09'] })] })).toBeNull();
  });

  it('encerramento de madrugada é o da noite seguinte', () => {
    expect(window({ shutdownHour: 1 })?.endsAt).toBe(at('01:00', '2026-12-10').getTime());
    expect(window({ shutdownHour: 0 })?.endsAt).toBe(at('00:00', '2026-12-10').getTime());
  });
});

describe('endurecer e afrouxar (RF9)', () => {
  const manga = { matchType: 'domain' as const, pattern: 'manga.com' };
  const game = { matchType: 'app' as const, pattern: 'jogo.exe' };
  const terms = (over: Partial<UnlockTerms> = {}): UnlockTerms => ({
    active: true,
    sources: [manga],
    minutes: 30,
    price: 15,
    weeklyLimit: 3,
    ...over,
  });

  it.each([
    ['baixar o preço', { price: 10 }],
    ['mais minutos pelo mesmo preço', { minutes: 60 }],
    ['mais resgates por semana', { weeklyLimit: 5 }],
    ['tirar o limite da semana', { weeklyLimit: 0 }],
    ['desativar', { active: false }],
    ['tirar a fonte', { sources: [game] }],
    ['virar recompensa fora da tela', { sources: [], minutes: 0 }],
  ])('%s afrouxa', (_name, change) => {
    expect(isLoosening(terms(), terms(change))).toBe(true);
  });

  it.each([
    ['subir o preço', { price: 20 }],
    ['o dobro do tempo pelo dobro do preço', { minutes: 60, price: 30 }],
    ['menos resgates', { weeklyLimit: 1 }],
    ['mais uma fonte', { sources: [manga, game] }],
    ['nada', {}],
  ])('%s não afrouxa', (_name, change) => {
    expect(isLoosening(terms(), terms(change))).toBe(false);
  });

  it('outra recompensa para uma fonte já trancada afrouxa; para uma nova, não', () => {
    const locked = new Set(['domain:manga.com']);
    expect(isLoosening(null, terms({ price: 1 }), locked)).toBe(true);
    expect(isLoosening(null, terms({ sources: [game] }), locked)).toBe(false);
    // a fonte continua trancada pela outra recompensa
    expect(isLoosening(terms(), terms({ active: false }), locked)).toBe(false);
  });
});

describe('relógio do passe', () => {
  it('só anda enquanto corre e nunca passa de zero', () => {
    const paused = { remainingMs: 600_000, runningSince: null };
    expect(remainingAt(paused, at('10:00'))).toBe(600_000);
    expect(runningUntil(paused)).toBeNull();
    const running = { remainingMs: 600_000, runningSince: at('10:00') };
    expect(remainingAt(running, at('10:04'))).toBe(360_000);
    expect(remainingAt(running, at('11:00'))).toBe(0);
    // relógio atrasado não dá tempo a mais
    expect(remainingAt(running, at('09:00'))).toBe(600_000);
    expect(runningUntil(running)).toBe(at('10:10').getTime());
  });
});

describe('fontes que podem ser trancadas (RF3)', () => {
  it('limpa o endereço e recusa o essencial e o navegador inteiro', () => {
    expect(cleanLockSources([{ matchType: 'domain', pattern: 'https://www.Manga.com/cap/3' }])).toEqual([
      { matchType: 'domain', pattern: 'manga.com' },
    ]);
    const lock = (matchType: 'domain' | 'app', pattern: string) => () =>
      cleanLockSources([{ matchType, pattern }]);
    expect(lock('domain', 'docs.google.com')).toThrow('essencial');
    expect(lock('domain', 'www.receita.gov.br')).toThrow('essencial');
    expect(lock('app', 'code')).toThrow('essencial');
    expect(lock('app', 'chrome.exe')).toThrow('Escolha o site');
    expect(lock('domain', 'nada')).toThrow('domínio válido');
  });
});
