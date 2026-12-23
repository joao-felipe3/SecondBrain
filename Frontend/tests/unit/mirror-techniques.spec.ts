// Técnicas pessoais e retrato (Fase 15B, Fatia 5).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
    patch: (body: unknown) => http.patch(path, body),
    remove: () => http.remove(path),
  }),
}));

import PortraitSection from '~/features/mirror/components/PortraitSection.vue';
import { saidText } from '~/features/mirror/utils/selfProfile';
import TaskTechniques from '~/features/mirror/components/TaskTechniques.vue';
import TechniquesSection from '~/features/mirror/components/TechniquesSection.vue';
import {
  portraitText,
  techniqueText,
  type PortraitView,
  type TechniqueView,
} from '~/features/mirror/utils/techniques';

const ok = (data: unknown) => Promise.resolve({ data, error: null });
const technique = (extra: Partial<TechniqueView> = {}): TechniqueView => ({
  id: 'a',
  when: 'eu travar',
  action: 'faço um rascunho feio',
  context: null,
  fromPattern: null,
  ...extra,
});
const open = async (items: TechniqueView[]) => {
  http.get.mockImplementation(() => ok(items));
  const wrapper = mount(TechniquesSection);
  await flushPromises();
  return wrapper;
};
const press = async (wrapper: VueWrapper<any>, text: string) => {
  await wrapper
    .findAll('button')
    .find((b) => b.text() === text)!
    .trigger('click');
  await flushPromises();
};

beforeEach(() => {
  for (const mock of Object.values(http)) {
    mock.mockReset();
    mock.mockImplementation(() => ok({}));
  }
});

describe('textos', () => {
  it('a técnica se lê como uma frase', () => {
    expect(techniqueText(technique())).toBe('Quando eu travar, eu faço um rascunho feio');
    expect(techniqueText(technique({ action: 'me levanto' }))).toBe('Quando eu travar, me levanto');
  });

  it('o retrato separa o que sabe do que falta', () => {
    const empty: PortraitView = {
      windowDays: 60,
      bestPeriod: null,
      quality: null,
      freeMinutesPerDay: null,
      morningEnergy: null,
      focusMinutesPerWeek: null,
      concluded: 0,
      postponed: 0,
      said: null,
    };
    expect(portraitText(empty).known).toEqual([]);
    expect(portraitText(empty).missing).toHaveLength(5);
    const full = portraitText({
      ...empty,
      bestPeriod: { period: 1, share: 0.75 },
      quality: { average: 4.2, count: 5 },
      freeMinutesPerDay: 200,
      morningEnergy: 62,
      focusMinutesPerWeek: 300,
      concluded: 9,
      postponed: 2,
    });
    expect(full.missing).toEqual([]);
    expect(full.known).toContain('Você foca mais de manhã: 75% do tempo de foco.');
    expect(full.known).toContain('Você dá nota 4,2 de 5 às suas sessões.');
  });
});

describe('o que a pessoa conta de si', () => {
  const said = {
    goal: 'Terminar o TCC',
    limits: ['interruptions' as const],
    bestTime: 'morning' as const,
  };
  const portrait = (extra: object = {}) => ({ windowDays: 60, bestPeriod: null, said: null, ...extra });
  const openPortrait = async (view: object) => {
    http.get.mockImplementation(() => ok(view));
    const wrapper = mount(PortraitSection);
    await flushPromises();
    return wrapper;
  };

  it('põe a hora contada ao lado da observada só quando elas diferem', () => {
    expect(saidText(null, 3)).toEqual([]);
    expect(saidText(said, 1)).toEqual([
      'Objetivo: Terminar o TCC',
      'Atrapalha a rotina: interrupções.',
      'Você acha que rende mais de manhã.',
    ]);
    expect(saidText(said, 3).at(-1)).toBe('Você acha que rende mais de manhã, mas foca mais à noite.');
  });

  it('não abre as perguntas sozinho; guarda só o que foi respondido', async () => {
    const wrapper = await openPortrait(portrait());
    expect(wrapper.find('form').exists()).toBe(false);
    await press(wrapper, 'Completar');
    await press(wrapper, 'Sono irregular');
    await press(wrapper, 'À noite');
    await press(wrapper, 'À noite');
    http.post.mockImplementation(() =>
      ok({ said: { goal: null, limits: ['irregular-sleep'], bestTime: null } }),
    );
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/mirror/portrait', {
      goal: '',
      limits: ['irregular-sleep'],
      bestTime: null,
    });
    expect(wrapper.text()).toContain('Atrapalha a rotina: sono irregular.');
    expect(wrapper.text()).toContain('Completar');
  });

  it('respondidas as três, só oferece mudar; no erro, o que foi digitado fica', async () => {
    const wrapper = await openPortrait(portrait({ said }));
    expect(wrapper.text()).not.toContain('Completar');
    await press(wrapper, 'Mudar');
    expect(wrapper.findAll('[aria-pressed="true"]').map((b) => b.text())).toEqual([
      'Interrupções',
      'De manhã',
    ]);
    await wrapper.find('input').setValue('Passar no concurso');
    http.post.mockImplementation(() => Promise.resolve({ data: null, error: { status: 500 } }));
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('input').element.value).toBe('Passar no concurso');
    expect(wrapper.text()).toContain('Não foi possível guardar');
    await press(wrapper, 'Cancelar');
    expect(wrapper.text()).toContain('Objetivo: Terminar o TCC');
  });
});

describe('TechniquesSection', () => {
  it('escreve uma nova, com a etiqueta opcional', async () => {
    const wrapper = await open([]);
    await press(wrapper, 'Escrever uma');
    const [when, action, tag] = wrapper.findAll('input');
    await when!.setValue('eu travar');
    await action!.setValue('respiro');
    await tag!.setValue('escrita');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/mirror/techniques', {
      when: 'eu travar',
      action: 'respiro',
      tag: 'escrita',
    });
    expect(wrapper.find('form').exists()).toBe(false);
  });

  it('a pronta só entra com um toque, e some da lista de prontas depois', async () => {
    const wrapper = await open([]);
    expect(http.post).not.toHaveBeenCalled();
    http.get.mockImplementation(() => ok([technique({ when: 'eu estiver evitando começar' })]));
    await press(wrapper, '+ Só 5 minutos');
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).not.toContain('+ Só 5 minutos');
  });

  it('muda sem mexer na situação, e no erro o texto digitado fica', async () => {
    const wrapper = await open([technique()]);
    await press(wrapper, 'Mudar');
    await wrapper.findAll('input')[1]!.setValue('respiro');
    http.patch.mockImplementation(() => Promise.resolve({ data: null, error: { status: 500 } }));
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(http.patch).toHaveBeenCalledWith('/mirror/techniques/a', {
      when: 'eu travar',
      action: 'respiro',
    });
    expect((wrapper.findAll('input')[1]!.element as HTMLInputElement).value).toBe('respiro');
    expect(wrapper.text()).toContain('Não foi possível');
  });

  it('apaga', async () => {
    const wrapper = await open([technique()]);
    http.get.mockImplementation(() => ok([]));
    await press(wrapper, 'Apagar');
    expect(http.remove).toHaveBeenCalledWith('/mirror/techniques/a');
    expect(wrapper.findAll('.card')).toHaveLength(0);
  });
});

describe('TaskTechniques', () => {
  it('só ocupa lugar quando alguma técnica combina', async () => {
    http.get.mockImplementation(() => ok([]));
    const wrapper = mount(TaskTechniques, { props: { taskId: 't1' } });
    await flushPromises();
    expect(wrapper.find('aside').exists()).toBe(false);
    http.get.mockImplementation(() => ok([technique()]));
    await wrapper.setProps({ taskId: 't2' });
    await flushPromises();
    expect(http.get).toHaveBeenLastCalledWith('/mirror/techniques/for-task/t2');
    expect(wrapper.text()).toContain('Quando eu travar');
  });
});
