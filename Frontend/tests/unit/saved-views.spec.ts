import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FACTORY_VIEWS,
  MAX_VIEW_NAME,
  compactFilters,
  expandFilters,
  isFactoryView,
  makeView,
  validateViewName,
  withRenamedView,
  withView,
  withoutView,
  type SavedView,
} from '~/composables/utils/savedViews';
import { DEFAULT_SETTINGS, resetSettingsState, useSettings } from '~/composables/useSettings';
import { useSavedViews } from '~/composables/useSavedViews';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), post: vi.fn() }));
const confirm = vi.hoisted(() => ({ askConfirm: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('~/composables/ui/useConfirm', () => confirm);

const view = (id: string, name: string): SavedView => ({
  id,
  name,
  filters: { dueFilter: 'week' },
  sort: { key: 'deadline', direction: 'asc' },
});

describe('visões de fábrica', () => {
  it('são Hoje, Esta semana e Backlog, e se reconhecem pelo id', () => {
    expect(FACTORY_VIEWS.map((v) => v.name)).toEqual(['Hoje', 'Esta semana', 'Backlog']);
    expect(FACTORY_VIEWS.map((v) => v.filters.dueFilter)).toEqual(['today', 'week', 'none']);
    expect(FACTORY_VIEWS.every((v) => isFactoryView(v.id))).toBe(true);
    expect(isFactoryView('view-1')).toBe(false);
  });
});

describe('validateViewName', () => {
  it('aceita um nome simples e aparado', () => {
    expect(validateViewName('  Foco  ', [])).toBeNull();
  });

  it('recusa nome vazio, só espaços e acima de 40 caracteres', () => {
    expect(validateViewName('', [])).toBe('Dê um nome à visão.');
    expect(validateViewName('   ', [])).toBe('Dê um nome à visão.');
    expect(validateViewName('x'.repeat(MAX_VIEW_NAME + 1), [])).toBe('Use até 40 caracteres.');
    expect(validateViewName('x'.repeat(MAX_VIEW_NAME), [])).toBeNull();
  });

  it('recusa nome repetido, sem ligar para caixa, inclusive o de uma visão de fábrica', () => {
    expect(validateViewName('foco', [view('a', 'Foco')])).toBe('Já existe uma visão com esse nome.');
    expect(validateViewName(' HOJE ', [])).toBe('Já existe uma visão com esse nome.');
  });

  it('ao renomear, o nome da própria visão não conta como repetido', () => {
    expect(validateViewName('Foco', [view('a', 'Foco')], 'a')).toBeNull();
    expect(validateViewName('Foco', [view('a', 'Foco'), view('b', 'Outra')], 'b')).toBe(
      'Já existe uma visão com esse nome.',
    );
  });
});

describe('filtros e visões', () => {
  it('compactFilters guarda só o que está ligado', () => {
    expect(
      compactFilters({ projectFilter: 'p', typeFilter: '', dueFilter: 'week', statusFilter: undefined }),
    ).toEqual({
      projectFilter: 'p',
      dueFilter: 'week',
    });
  });

  it('expandFilters devolve todos os campos, vazios quando a visão não usa', () => {
    expect(expandFilters({ dueFilter: 'today' })).toEqual({
      projectFilter: '',
      areaFilter: '',
      typeFilter: '',
      priorityFilter: '',
      statusFilter: '',
      difficultyFilter: '',
      dueFilter: 'today',
      searchQuery: '',
    });
  });

  it('makeView apara o nome, compacta os filtros, copia a ordenação e gera id único', () => {
    const sort = { key: 'priority', direction: 'desc' } as const;
    const a = makeView(
      '  Foco  ',
      { projectFilter: 'p', typeFilter: '' },
      sort,
      () => 1000,
      () => 0.5,
    );
    expect(a).toEqual({ id: 'view-1000-500000', name: 'Foco', filters: { projectFilter: 'p' }, sort });
    expect(a.sort).not.toBe(sort);
    expect(
      makeView(
        'x',
        {},
        sort,
        () => 1001,
        () => 0.5,
      ).id,
    ).not.toBe(a.id);
  });

  it('withView, withRenamedView e withoutView não alteram a lista original', () => {
    const list = [view('a', 'A'), view('b', 'B')];
    expect(withView(list, view('c', 'C')).map((v) => v.id)).toEqual(['a', 'b', 'c']);
    expect(withRenamedView(list, 'b', '  Novo ').map((v) => v.name)).toEqual(['A', 'Novo']);
    expect(withoutView(list, 'a').map((v) => v.id)).toEqual(['b']);
    expect(list.map((v) => v.name)).toEqual(['A', 'B']);
  });
});

describe('useSavedViews', () => {
  const filters = { dueFilter: 'week', projectFilter: '' };
  const sort = { key: 'deadline', direction: 'asc' } as const;

  beforeEach(() => {
    resetSettingsState();
    window.localStorage.clear();
    http.get.mockReset();
    http.patch.mockReset().mockImplementation(async (_url: string, body: any) => ({ ...body }));
    confirm.askConfirm.mockReset().mockResolvedValue(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  const withServerViews = async (views: SavedView[]) => {
    http.get.mockResolvedValue({ savedViews: views });
    const api = useSavedViews();
    await api.ensureSettings();
    return api;
  };

  it('junta as de fábrica com as do usuário, as de fábrica primeiro', async () => {
    const { allViews, userViews } = await withServerViews([view('v1', 'Minha')]);
    expect(userViews.value.map((v) => v.name)).toEqual(['Minha']);
    expect(allViews.value.map((v) => v.name)).toEqual(['Hoje', 'Esta semana', 'Backlog', 'Minha']);
  });

  it('sem visões no servidor (conta antiga), só as de fábrica', () => {
    expect(DEFAULT_SETTINGS.savedViews).toEqual([]);
    const { allViews } = useSavedViews();
    expect(allViews.value).toHaveLength(3);
  });

  it('saveCurrent grava a lista inteira (as antigas mais a nova) nas configurações do usuário', async () => {
    window.localStorage.setItem('userId', 'ana');
    const api = await withServerViews([view('v1', 'Minha')]);
    expect(await api.saveCurrent('Foco', filters, sort)).toBeNull();
    const [url, body] = http.patch.mock.calls.at(-1)!;
    expect(url).toBe('/settings/ana');
    expect(body.savedViews.map((v: SavedView) => v.name)).toEqual(['Minha', 'Foco']);
    expect(body.savedViews[1]).toMatchObject({ filters: { dueFilter: 'week' }, sort });
    expect(api.userViews.value.map((v) => v.name)).toEqual(['Minha', 'Foco']);
  });

  it('saveCurrent recusa nome inválido sem chamar o servidor', async () => {
    const api = await withServerViews([view('v1', 'Minha')]);
    expect(await api.saveCurrent('', filters, sort)).toBe('Dê um nome à visão.');
    expect(await api.saveCurrent('minha', filters, sort)).toBe('Já existe uma visão com esse nome.');
    expect(http.patch).not.toHaveBeenCalled();
  });

  it('saveCurrent recusa a 21ª visão', async () => {
    const twenty = Array.from({ length: 20 }, (_, i) => view(`v${i}`, `Visão ${i}`));
    const api = await withServerViews(twenty);
    expect(await api.saveCurrent('Mais uma', filters, sort)).toContain('20 visões');
    expect(http.patch).not.toHaveBeenCalled();
  });

  it('rename troca só o nome; as de fábrica não se renomeiam', async () => {
    const api = await withServerViews([view('v1', 'Minha')]);
    expect(await api.rename('v1', 'Nova')).toBeNull();
    expect(http.patch.mock.calls.at(-1)![1].savedViews[0].name).toBe('Nova');
    expect(await api.rename('factory:today', 'X')).toBe(
      'As visões de fábrica não podem ser renomeadas.',
    );
    expect(await api.rename('v1', '')).toBe('Dê um nome à visão.');
  });

  it('rename aceita trocar só a caixa do próprio nome (não é nome repetido)', async () => {
    const api = await withServerViews([view('v1', 'Minha')]);
    expect(await api.rename('v1', 'MINHA')).toBeNull();
    expect(http.patch.mock.calls.at(-1)![1].savedViews[0].name).toBe('MINHA');
  });

  it('remove pede confirmação, só apaga se confirmado e não mexe nas de fábrica', async () => {
    const api = await withServerViews([view('v1', 'Minha'), view('v2', 'Outra')]);
    confirm.askConfirm.mockResolvedValue(false);
    expect(await api.remove('v1')).toBeNull();
    expect(http.patch).not.toHaveBeenCalled();
    expect(confirm.askConfirm.mock.calls[0]![0]).toMatchObject({ danger: true, confirmText: 'Apagar' });

    confirm.askConfirm.mockResolvedValue(true);
    expect(await api.remove('v1')).toBeNull();
    expect(http.patch.mock.calls.at(-1)![1].savedViews.map((v: SavedView) => v.id)).toEqual(['v2']);
    expect(await api.remove('factory:week')).toBe('As visões de fábrica não podem ser apagadas.');
    expect(await api.remove('nao-existe')).toBeNull();
  });

  it('se o servidor falha, devolve o erro e mantém as visões', async () => {
    const api = await withServerViews([view('v1', 'Minha')]);
    http.patch.mockRejectedValue(new Error('500'));
    expect(await api.saveCurrent('Nova', filters, sort)).toBe('Não foi possível salvar as visões.');
    expect(api.userViews.value.map((v) => v.name)).toEqual(['Minha']);
    expect(useSettings().effective.value.savedViews).toHaveLength(1);
  });
});
