// Áreas da vida (Fase 17B, itens 8 e 26): a lista, o que cada área junta, o filtro e o mês por área.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/composables/api/http', async (original) => ({
  ...(await original<typeof import('~/composables/api/http')>()),
  apiRequest: request,
}));

import { resetLifeAreas, useLifeAreas } from '~/composables/useLifeAreas';
import { commitAll } from '~/composables/ui/useUndo';
import {
  NO_AREA,
  areaIdOf,
  contentsByArea,
  contentsText,
  inheritedArea,
} from '~/composables/utils/lifeAreas';
import { matchesTaskFilters } from '~/composables/utils/taskFilters';
import { describeActiveFilters } from '~/composables/utils/taskFilterOptions';
import { resetExtraTaskFilters, useTaskFilterState } from '~/composables/utils/useTaskFilterState';
import LifeAreasSettings from '~/features/areas/components/LifeAreasSettings.vue';
import { areaRows } from '~/features/evolution/utils/month';
import { buildProjectList } from '~/features/projects/composables/useProjectList';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

const AREAS = [
  { id: 'a1', name: 'Saúde' },
  { id: 'a2', name: 'Casa' },
];
const projects = [
  { _id: 'p1', name: 'Correr 10 km', areaId: 'a1' },
  { _id: 'p2', name: 'Reforma', areaId: 'a2', status: 'archived' },
  { _id: 'p3', name: 'Livro' },
];
const habit = (_id: string, extra: object = {}) => ({
  _id,
  name: `Hábito ${_id}`,
  microTaskType: 'habit',
  ...extra,
});

beforeEach(() => {
  setActivePinia(createPinia());
  resetLifeAreas();
  resetExtraTaskFilters();
  request.mockReset();
});

describe('regras', () => {
  it('a área do hábito vale mais que a do projeto', () => {
    expect(areaIdOf({ project: 'p1' }, projects)).toBe('a1');
    expect(areaIdOf({ project: 'p1', areaId: 'a2' }, projects)).toBe('a2');
    expect(areaIdOf({ project: 'p3' }, projects)).toBeNull();
    expect(inheritedArea(AREAS, projects[0])).toBe('Saúde (do projeto)');
    expect(inheritedArea(AREAS, projects[2])).toBe('Sem área');
  });

  it('junta projetos abertos e cada hábito uma vez só', () => {
    const tasks = [
      habit('h1', { project: 'p1', parentRecurringId: 's' }),
      habit('h2', { project: 'p1', parentRecurringId: 's' }),
      habit('h3', { areaId: 'a2' }),
      { _id: 't', name: 'Tarefa', project: 'p1' },
    ];
    const inside = contentsByArea(AREAS, projects, tasks);
    expect(contentsText(inside.get('a1')!)).toBe('1 projeto e 1 hábito');
    // o projeto arquivado fica fora
    expect(contentsText(inside.get('a2')!)).toBe('1 hábito');
    expect(contentsText({ projects: [], habits: [], notes: [] })).toBe('vazia');
  });

  it('a lista de projetos filtra por área, ou pelos que não têm', () => {
    const names = (area: string) =>
      buildProjectList(projects as any, '', new Date(), area).map(({ name }) => name);
    expect(names('a1')).toEqual(['Correr 10 km']);
    expect(names(NO_AREA)).toEqual(['Livro']);
    expect(names('')).toHaveLength(3);
  });

  it('o mês por área diz o tempo e o que foi concluído, com "Sem área" no fim', () => {
    const view = {
      areas: [
        { id: 'a1', name: 'Saúde', minutes: 90, minutesBefore: 30, tasks: 12 },
        { id: null, name: null, minutes: 0, minutesBefore: null, tasks: 1 },
      ],
    } as any;
    expect(areaRows(view).map(({ name, text }) => [name, text])).toEqual([
      ['Saúde', '1h30 · 12 concluídas · antes 30 min'],
      ['Sem área', '0 min · 1 concluída'],
    ]);
    expect(areaRows({} as any)).toEqual([]);
  });
});

describe('filtro do mural', () => {
  it('acha a tarefa pelo projeto e o hábito pela área dele', async () => {
    request.mockResolvedValue(AREAS);
    useProjectStore().projects = projects as any;
    await useLifeAreas().ensure();
    const { state, extraFilters, activeExtraCount } = useTaskFilterState();
    state.areaFilter = 'a1';
    const passes = (task: object) => matchesTaskFilters(task, extraFilters.value);
    expect(passes({ project: 'p1' })).toBe(true);
    expect(passes({ project: 'p3' })).toBe(false);
    expect(passes({ project: 'p1', areaId: 'a2' })).toBe(false);
    expect(passes({ areaId: 'a1' })).toBe(true);
    expect(activeExtraCount.value).toBe(1);
    expect(describeActiveFilters(extraFilters.value, projects, AREAS)).toEqual(['Área Saúde']);
  });

  it('uma área que não existe mais não esconde nada', async () => {
    request.mockResolvedValue(AREAS);
    await useLifeAreas().ensure();
    const { state, extraFilters, activeExtraCount } = useTaskFilterState();
    state.areaFilter = 'apagada';
    expect(matchesTaskFilters({ project: 'p3' }, extraFilters.value)).toBe(true);
    expect(activeExtraCount.value).toBe(0);
  });
});

describe('LifeAreasSettings', () => {
  const open = async () => {
    request.mockImplementation(async (path: string) => (path === '/life-areas' ? AREAS : []));
    useProjectStore().projects = projects as any;
    useProjectStore().loadProjects = vi.fn(async () => undefined) as any;
    useTaskStore().loadTasks = vi.fn(async () => undefined) as any;
    const w = mount(LifeAreasSettings, { props: { active: true } });
    await flushPromises();
    return w;
  };
  const button = (w: Awaited<ReturnType<typeof open>>, text: string) =>
    w.findAll('button').find((b) => b.text() === text)!;

  it('mostra o que cada área junta e renomeia', async () => {
    const w = await open();
    expect(w.findAll('summary').map((s) => s.text())).toEqual(['Saúde 1 projeto', 'Casa vazia']);
    await button(w, 'Renomear').trigger('click');
    await w.get('[data-rename]').setValue(' Corpo ');
    request.mockResolvedValueOnce([{ id: 'a1', name: 'Corpo' }, AREAS[1]]);
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(request).toHaveBeenLastCalledWith('/life-areas/a1', {
      method: 'PUT',
      body: { name: 'Corpo' },
    });
    expect(w.find('summary').text()).toContain('Corpo');
  });

  it('o erro do servidor aparece e o nome digitado fica', async () => {
    const w = await open();
    await w.get('input').setValue('Casa');
    request.mockRejectedValueOnce(new Error('x'));
    await w.findAll('form').at(-1)!.trigger('submit');
    await flushPromises();
    expect(w.get('[role="alert"]').text()).not.toBe('');
    expect((w.get('input').element as HTMLInputElement).value).toBe('Casa');
  });

  it('apagar some na hora e só vai ao servidor depois do prazo do Desfazer', async () => {
    const w = await open();
    await button(w, 'Apagar').trigger('click');
    expect(w.findAll('summary')).toHaveLength(1);
    expect(request).toHaveBeenCalledTimes(1);
    request.mockResolvedValueOnce([AREAS[1]]);
    await commitAll();
    expect(request).toHaveBeenCalledWith('/life-areas/a1', { method: 'DELETE', body: undefined });
    expect(w.findAll('summary')).toHaveLength(1);
  });
});
