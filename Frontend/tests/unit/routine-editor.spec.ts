import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  emptyForm,
  formFrom,
  formatDays,
  formatDuration,
  parseClock,
  sortBlocks,
  toClock,
  toPayload,
  type RoutineBlockView,
} from '~/composables/utils/routineEditor';
import { useRoutineEditor } from '~/features/day/composables/useRoutineEditor';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => api.get(path),
    post: (body: unknown) => api.post(path, body),
    patch: (body: unknown) => api.patch(path, body),
    remove: () => api.remove(path),
  }),
}));

const block = (over: Partial<RoutineBlockView> = {}): RoutineBlockView => ({
  id: 'b1',
  name: 'Aula',
  kind: 'class',
  daysOfWeek: [1, 2, 3, 4, 5],
  startMinute: 450,
  durationMinutes: 270,
  isAnchor: false,
  exceptions: [],
  templateId: null,
  ...over,
});

describe('formatação da rotina', () => {
  it('relógio e duração', () => {
    expect(toClock(450)).toBe('07:30');
    expect(toClock(0)).toBe('00:00');
    expect(parseClock('07:30')).toBe(450);
    expect(parseClock('7:05')).toBe(425);
    expect(parseClock('24:00')).toBeNull();
    expect(parseClock('abc')).toBeNull();
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(120)).toBe('2h');
    expect(formatDuration(270)).toBe('4h30');
  });

  it('dias da semana por extenso', () => {
    expect(formatDays([0, 1, 2, 3, 4, 5, 6])).toBe('Todos os dias');
    expect(formatDays([5, 1, 2, 3, 4])).toBe('Seg a Sex');
    expect(formatDays([6, 0])).toBe('Fim de semana');
    expect(formatDays([4, 2])).toBe('Ter, Qui');
    expect(formatDays([])).toBe('Nenhum dia');
  });

  it('ordena por horário e depois por nome', () => {
    const order = sortBlocks([
      block({ id: 'c', name: 'Z', startMinute: 600 }),
      block({ id: 'a', name: 'B', startMinute: 60 }),
      block({ id: 'b', name: 'A', startMinute: 60 }),
    ]).map((b) => b.id);
    expect(order).toEqual(['b', 'a', 'c']);
  });
});

describe('formulário do bloco', () => {
  it('converte um bloco em formulário e de volta para o corpo do pedido', () => {
    const checked = toPayload(formFrom(block({ daysOfWeek: [3, 1] })));
    expect(checked).toEqual({
      ok: true,
      payload: {
        name: 'Aula',
        kind: 'class',
        daysOfWeek: [1, 3],
        startMinute: 450,
        durationMinutes: 270,
        isAnchor: false,
        energyCost: null,
      },
    });
  });

  it('custo de Energia: guarda o número, aceita vazio e recusa fora de 0 a 100', () => {
    const base = { ...emptyForm(), name: 'X' };
    expect(toPayload({ ...base, energyCost: 25 })).toMatchObject({ payload: { energyCost: 25 } });
    expect(toPayload({ ...base, energyCost: '' })).toMatchObject({ payload: { energyCost: null } });
    expect(toPayload({ ...base, energyCost: 101 })).toMatchObject({ ok: false });
    expect(formFrom(block({ energyCost: 30 })).energyCost).toBe(30);
  });

  it('recusa nome vazio, sem dias, horário ruim e duração fora do limite', () => {
    const base = { ...emptyForm(), name: 'X' };
    expect(toPayload({ ...base, name: '  ' })).toMatchObject({ ok: false });
    expect(toPayload({ ...base, days: [] })).toMatchObject({ ok: false });
    expect(toPayload({ ...base, start: '99:00' })).toMatchObject({ ok: false });
    expect(toPayload({ ...base, duration: 3 })).toMatchObject({ ok: false });
    expect(toPayload({ ...base, duration: 1441 })).toMatchObject({ ok: false });
    expect(toPayload(base)).toMatchObject({ ok: true });
  });
});

describe('useRoutineEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useRoutineEditor().dismiss();
    api.get.mockImplementation(async (path: string) =>
      path.endsWith('/templates')
        ? { data: [{ id: 'student', name: 'Estudante', description: '', blockCount: 8 }], error: null }
        : { data: [block()], error: null },
    );
  });

  it('abre lendo os blocos e os modelos', async () => {
    const editor = useRoutineEditor();
    await editor.show();
    expect(editor.open.value).toBe(true);
    expect(editor.blocks.value.map((b) => b.name)).toEqual(['Aula']);
    expect(editor.templates.value).toHaveLength(1);
  });

  it('criar, editar, pular e apagar sobem a versão para o /day reler o orçamento', async () => {
    const editor = useRoutineEditor();
    await editor.show();
    const v0 = editor.version.value;

    api.post.mockResolvedValueOnce({
      data: block({ id: 'b2', name: 'Treino', startMinute: 1080 }),
      error: null,
    });
    expect(await editor.save({ ...emptyForm(), name: 'Treino', start: '18:00' })).toBe(true);
    expect(editor.blocks.value.map((b) => b.id).sort()).toEqual(['b1', 'b2']);

    api.patch.mockResolvedValueOnce({ data: block({ name: 'Aula nova' }), error: null });
    expect(await editor.save({ ...formFrom(block()), name: 'Aula nova' }, 'b1')).toBe(true);
    expect(api.patch.mock.calls[0]![0]).toMatch(/\/routine\/.+\/b1$/);
    expect(editor.blocks.value.find((b) => b.id === 'b1')?.name).toBe('Aula nova');

    api.post.mockResolvedValueOnce({ data: block({ exceptions: ['2026-12-10'] }), error: null });
    expect(await editor.setSkipped('b1', '2026-12-10', true)).toBe(true);
    expect(editor.blocks.value.find((b) => b.id === 'b1')?.exceptions).toEqual(['2026-12-10']);

    api.remove.mockResolvedValueOnce({ data: { deleted: true }, error: null });
    expect(await editor.remove('b2')).toBe(true);
    expect(editor.blocks.value.map((b) => b.id)).toEqual(['b1']);
    expect(editor.version.value).toBe(v0 + 4);
  });

  it('formulário inválido não chama o servidor e explica o motivo', async () => {
    const editor = useRoutineEditor();
    await editor.show();
    expect(await editor.save({ ...emptyForm(), name: '' })).toBe(false);
    expect(editor.message.value).toBe('Dê um nome ao bloco.');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('erro do servidor mostra a mensagem e não mexe na lista nem na versão', async () => {
    const editor = useRoutineEditor();
    await editor.show();
    const v0 = editor.version.value;
    api.remove.mockResolvedValueOnce({
      data: null,
      error: { message: 'Bloco da rotina não encontrado.' },
    });
    expect(await editor.remove('b1')).toBe(false);
    expect(editor.message.value).toBe('Bloco da rotina não encontrado.');
    expect(editor.blocks.value).toHaveLength(1);
    expect(editor.version.value).toBe(v0);
  });

  it('aplicar modelo troca a lista e avisa a sala; com rotina, manda replace', async () => {
    const editor = useRoutineEditor();
    await editor.show();
    api.post.mockResolvedValueOnce({ data: [block({ id: 'n1', name: 'Sono' })], error: null });
    expect(await editor.applyTemplate('student', true)).toBe(true);
    expect(api.post).toHaveBeenCalledWith(expect.stringContaining('/template'), {
      templateId: 'student',
      replace: true,
    });
    expect(editor.blocks.value.map((b) => b.name)).toEqual(['Sono']);
  });
});
