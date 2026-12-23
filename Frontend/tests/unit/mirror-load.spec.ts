// Painel de carga (Fase 15B, Fatia 4).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body: unknown) => http.post(path, body),
  }),
}));

import LoadPanel from '~/features/mirror/components/LoadPanel.vue';
import { currentLightWeek } from '~/composables/useLightWeek';
import { missingText, weekLabel } from '~/features/mirror/utils/load';

const open = async (data: unknown, error: unknown = null) => {
  http.get.mockImplementation(() => Promise.resolve({ data, error }));
  const wrapper = mount(LoadPanel);
  await flushPromises();
  return wrapper;
};
const learning = {
  status: 'learning' as const,
  days: 27,
  worked: 3,
  needDays: 28,
  needWorked: 10,
  byType: [],
  lightWeek: { active: null, offer: null },
};
const ready = {
  status: 'ready' as const,
  chronic: 30,
  acute: 50,
  balance: -20,
  zone: 'excess',
  weeks: [{ from: '2026-03-24', to: '2026-03-30', load: 350, minutes: 430 }],
  rated: 0.42,
  byType: [],
  lightWeek: { active: null, offer: null },
};

beforeEach(() => http.get.mockReset());

describe('carga', () => {
  it('diz só o que falta', () => {
    expect(missingText(learning)).toBe('1 dia de histórico e 7 dias com trabalho registrado');
    expect(missingText({ ...learning, days: 40 })).toBe('7 dias com trabalho registrado');
    expect(weekLabel({ from: '2026-03-24', to: '2026-03-30' })).toBe('24/03 a 30/03');
  });

  it('sem histórico, admite que não sabe e não mostra número', async () => {
    const wrapper = await open(learning);
    expect(wrapper.text()).toContain('Ainda não sei');
    expect(wrapper.find('.numbers').exists()).toBe(false);
  });

  it('com histórico, mostra os três números, as semanas e que não é avaliação de saúde', async () => {
    const wrapper = await open(ready);
    expect(wrapper.findAll('dd').map((dd) => dd.text())).toEqual(['50', '30', '-20']);
    expect(wrapper.text()).toContain('Considere uns dias mais leves');
    expect(wrapper.text()).toContain('7 h 10 min · 350 pontos');
    expect(wrapper.text()).toContain('42%');
    expect(wrapper.text()).toContain('Não é uma avaliação de saúde');
  });

  it('mostra o tempo por tipo mesmo sem histórico, e só fala do "sem tipo" quando há', async () => {
    const typed = [{ type: 'study', minutes: 95 }];
    const wrapper = await open({ ...learning, byType: typed });
    expect(wrapper.findAll('.types li').map((li) => li.text())).toEqual(['Estudo1 h 35 min']);
    expect(wrapper.text()).not.toContain('Sem tipo');
    const mixed = await open({ ...learning, byType: [...typed, { type: null, minutes: 30 }] });
    expect(mixed.text()).toContain('Para diminuir o “Sem tipo”');
    expect((await open(learning)).find('.types').exists()).toBe(false);
  });

  it('sem sugestão nem semana leve, o cartão não existe', async () => {
    expect((await open(ready)).find('.light-week').exists()).toBe(false);
  });

  it('sugere a semana leve, e aceitar avisa o Plano do dia; encerrar desfaz', async () => {
    const active = { from: '2026-03-31', to: '2026-04-06', factor: 0.7 };
    const offer = { reason: 'streak', days: 7, factor: 0.7 };
    const wrapper = await open({ ...ready, lightWeek: { active: null, offer } });
    const card = () => wrapper.find('.light-week');
    expect(card().text()).toContain('três semanas ficaram acima do costume');
    expect(card().text()).toContain('30% menos trabalho');

    http.post.mockResolvedValue({ data: null, error: { status: 500 } });
    await card().find('.btn').trigger('click');
    await flushPromises();
    expect(card().text()).toContain('Não foi possível guardar');
    expect(currentLightWeek.value).toBeNull();

    http.post.mockResolvedValue({ data: { active, offer: null }, error: null });
    await card().find('.btn').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenLastCalledWith('/mirror/light-week', { choice: 'accept' });
    expect(card().text()).toContain('Semana leve até 06/04');
    expect(currentLightWeek.value).toEqual(active);

    http.post.mockResolvedValue({ data: { active: null, offer: null }, error: null });
    await card().find('button').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenLastCalledWith('/mirror/light-week', { choice: 'end' });
    expect(card().exists()).toBe(false);
    expect(currentLightWeek.value).toBeNull();
  });

  it('no erro, oferece tentar de novo', async () => {
    expect((await open(null, { status: 500 })).text()).toContain('Tentar de novo');
  });
});
