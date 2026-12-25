import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  allocateDay,
  fitsWindow,
  type DayChip,
  type DayWindow,
} from '~/composables/utils/dayAllocation';
import {
  canSkipAnchor,
  firstQuestCandidates,
  isAnsweredAnchor,
  lockedTasks,
  withLocks,
} from '~/composables/utils/anchorStack';
import type { AnchorDayItem } from '~/features/day/composables/useDay';
import { useAnchorPanel } from '~/features/day/composables/useAnchorPanel';

const api = vi.hoisted(() => ({ post: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    post: (body: unknown) => api.post(path, body),
    remove: () => api.remove(path),
  }),
}));

const task = (id: string, over: Partial<AnchorDayItem['stack'][number]> = {}) => ({
  id,
  name: `T${id}`,
  state: 'locked',
  concluded: false,
  kind: 'quest' as const,
  ...over,
});
const anchor = (over: Partial<AnchorDayItem> = {}): AnchorDayItem => ({
  blockId: 'lunch',
  name: 'Almoço',
  kind: 'meal',
  start: 750,
  end: 810,
  status: 'upcoming',
  completedAt: null,
  stack: [],
  substitute: null,
  ...over,
});
const chip = (id: string, minutes = 30): DayChip => ({ id, name: `T${id}`, minutes });
const windows: DayWindow[] = [
  { start: 420, end: 480, minutes: 60, fit: 'maker' },
  { start: 810, end: 900, minutes: 90, fit: 'maker' },
];

describe('bloqueio pela âncora', () => {
  it('só bloqueia antes do evento; concluída ou "não registrada" libera', () => {
    const stack = [task('a'), task('b', { concluded: true })];
    expect(lockedTasks([anchor({ stack })])).toEqual({ a: { name: 'Almoço', start: 750 } });
    expect(lockedTasks([anchor({ stack, status: 'due' })])).toHaveProperty('a');
    expect(lockedTasks([anchor({ stack, status: 'done' })])).toEqual({});
    expect(lockedTasks([anchor({ stack, status: 'unregistered' })])).toEqual({});
    expect(lockedTasks([anchor({ stack, status: 'skipped' })])).toEqual({});
  });

  it('"Pulei" só existe numa refeição que já chegou e ainda não foi respondida', () => {
    const can = (over: Partial<AnchorDayItem>) => canSkipAnchor(anchor(over));
    expect(can({ status: 'due' })).toBe(true);
    expect(can({ status: 'unregistered' })).toBe(true);
    expect(can({ status: 'upcoming' })).toBe(false);
    expect(can({ status: 'done' })).toBe(false);
    expect(can({ status: 'skipped' })).toBe(false);
    expect(can({ status: 'due', kind: 'commute' })).toBe(false);
    expect(isAnsweredAnchor(anchor({ status: 'skipped' }))).toBe(true);
    expect(isAnsweredAnchor(anchor({ status: 'due' }))).toBe(false);
  });

  it('a ficha bloqueada não entra em janela antes da âncora', () => {
    const [locked] = withLocks([chip('a')], [anchor({ stack: [task('a')] })]);
    expect(locked).toMatchObject({ lockedBy: 'Almoço', notBefore: 750 });
    expect(fitsWindow(windows, 0, locked!, {}, [locked!])).toBe(false);
    expect(fitsWindow(windows, 1, locked!, {}, [locked!])).toBe(true);
    expect(allocateDay(windows, [locked!], 240, {}).assignments).toEqual({ a: 1 });
  });
});

describe('primeira Quest depois da âncora', () => {
  it('vem a pilha (só Quests abertas) e depois o plano que cabe na janela seguinte', () => {
    const done = anchor({
      status: 'done',
      stack: [task('a'), task('u', { kind: 'upkeep' }), task('c', { concluded: true })],
    });
    const list = firstQuestCandidates(done, [chip('a'), chip('p'), chip('grande', 120)], windows);
    expect(list.map((q) => [q.id, q.stacked])).toEqual([
      ['a', true],
      ['p', false],
    ]);
  });

  it('sem janela depois, sobra só a pilha; ficha presa a outra âncora não é sugerida', () => {
    expect(firstQuestCandidates(anchor({ start: 1300 }), [chip('p')], windows)).toEqual([]);
    const other = { ...chip('x'), lockedBy: 'Jantar' };
    expect(firstQuestCandidates(anchor(), [other], windows)).toEqual([]);
  });
});

describe('useAnchorPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.post.mockResolvedValue({ data: {}, error: null });
    api.remove.mockResolvedValue({ data: {}, error: null });
    useAnchorPanel().dismiss();
  });

  it('prender e soltar chamam o servidor e avisam a sala', async () => {
    const panel = useAnchorPanel();
    const before = panel.version.value;
    expect(await panel.attach('a', 'lunch', '2026-12-10')).toBe(true);
    expect(api.post).toHaveBeenCalledWith(expect.stringContaining('/attach'), {
      taskId: 'a',
      blockId: 'lunch',
      day: '2026-12-10',
    });
    expect(await panel.detach('a')).toBe(true);
    expect(api.remove).toHaveBeenCalledWith(expect.stringContaining('/attach/a'));
    expect(panel.version.value).toBe(before + 2);
  });

  it('âncora cheia: mostra o motivo do servidor e não avisa a sala', async () => {
    api.post.mockResolvedValue({ data: null, error: { message: 'A âncora já tem 3 tarefas presas' } });
    const panel = useAnchorPanel();
    const before = panel.version.value;
    expect(await panel.attach('a', 'lunch', '2026-12-10')).toBe(false);
    expect(panel.message.value).toContain('3 tarefas');
    expect(panel.version.value).toBe(before);
  });

  it('passar para a substituta move só as abertas e abre o painel dela', async () => {
    const panel = useAnchorPanel();
    const from = anchor({
      status: 'unregistered',
      stack: [task('a'), task('b', { concluded: true })],
      substitute: { blockId: 'home', name: 'Chegar em casa', start: 1080 },
    });
    expect(await panel.moveToSubstitute(from, '2026-12-10')).toBe(true);
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(panel.blockId.value).toBe('home');
  });
});
