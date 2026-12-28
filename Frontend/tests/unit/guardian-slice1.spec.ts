import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '~/composables/api/http';
import {
  resetMonitoringState,
  useMonitoring,
  type GuardianConfigView,
} from '~/composables/useMonitoring';
import DopamineSourcesTab from '~/features/monitoring/components/DopamineSourcesTab.vue';
import IfThenRulesTab from '~/features/monitoring/components/IfThenRulesTab.vue';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const config = (): GuardianConfigView => ({
  softBlock: { focus: true, breaks: true },
  schedule: { mode: 'routine', daysOfWeek: [1, 2, 3, 4, 5], startMinute: 540, endMinute: 1080 },
  studyChannels: [],
  shareDetails: false,
  categories: [
    {
      id: 'social',
      enabled: true,
      sources: [{ matchType: 'domain', pattern: 'instagram.com' }],
      dailyQuotaMinutes: null,
    },
  ],
});

beforeEach(() => {
  setActivePinia(createPinia());
  resetMonitoringState();
  for (const mock of Object.values(http)) mock.mockReset();
});

describe('Guardião: fontes e cotas (Fase 13, Fatia 1)', () => {
  const mountTab = async () => {
    http.get.mockImplementation(async (url: string) => (url.endsWith('/guardian') ? config() : []));
    http.patch.mockImplementation(async (_url: string, patch: { studyChannels?: string[] }) => ({
      ...config(),
      studyChannels: patch.studyChannels ?? [],
    }));
    await useMonitoring().loadGuardian();
    const wrapper = mount(DopamineSourcesTab);
    await wrapper.find('.row-toggle').trigger('click');
    return wrapper;
  };
  const sent = () => http.patch.mock.calls.at(-1)?.[1];

  it('acrescenta e remove fontes mandando só a categoria mexida', async () => {
    const w = await mountTab();
    await w.find('.add-pattern input').setValue('youtube.com');
    await w.find('.add-pattern').trigger('submit');
    await flushPromises();
    expect(sent()).toEqual({
      categories: [
        {
          id: 'social',
          sources: [
            { matchType: 'domain', pattern: 'instagram.com' },
            { matchType: 'domain', pattern: 'youtube.com' },
          ],
        },
      ],
    });

    await w.find('[aria-label="Remover instagram.com"]').trigger('click');
    expect(sent()).toEqual({ categories: [{ id: 'social', sources: [] }] });
  });

  it('cadastra somente os handles de estudo do YouTube', async () => {
    const w = await mountTab();
    await w.find('.dopamine-study-add input').setValue('youtube.com/@Study.Canal');
    await w.find('.dopamine-study-add').trigger('submit');
    await flushPromises();
    expect(sent()).toEqual({ studyChannels: ['@study.canal'] });
    expect(w.text()).toContain('@study.canal');
  });

  it('cota em branco tira a cota, e fora da faixa não é enviada', async () => {
    const w = await mountTab();
    const quota = () => w.find('.quota input');
    await quota().setValue('3');
    expect(http.patch).not.toHaveBeenCalled();
    expect(w.find('[role="alert"]').text()).toContain('5 a 720');
    await quota().setValue('30');
    await flushPromises();
    expect(sent()).toEqual({ categories: [{ id: 'social', dailyQuotaMinutes: 30 }] });
    await quota().setValue('');
    expect(sent()).toEqual({ categories: [{ id: 'social', dailyQuotaMinutes: null }] });
  });

  it('mostra a recusa do servidor e mantém o que foi digitado', async () => {
    const w = await mountTab();
    http.patch.mockRejectedValueOnce(
      new ApiError('400', 400, null, false, '"abc" não é um domínio válido.'),
    );
    await w.find('.add-pattern input').setValue('abc');
    await w.find('.add-pattern').trigger('submit');
    await flushPromises();
    expect(w.find('[role="alert"]').text()).toContain('abc');
    expect((w.find('.add-pattern input').element as HTMLInputElement).value).toBe('abc');
  });
});

describe('Guardião: regra escrita com as próprias palavras', () => {
  it('preenche o formulário e só salva quando a pessoa confirma', async () => {
    http.get.mockResolvedValue([]);
    http.post.mockResolvedValueOnce({
      name: 'Se eu abrir o Instagram',
      trigger: { type: 'dopamine-source', category: 'social' },
      action: { type: 'show-intention', message: 'Ler 1 página' },
      warnings: ['Vale para toda a categoria Redes sociais.'],
      source: 'local',
    });
    const w = mount(IfThenRulesTab);
    await flushPromises();
    await w.find('#ifthen-text').setValue('Se eu abrir o Instagram, então ler 1 página');
    await w.find('.ifthen-draft').trigger('submit');
    await flushPromises();
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(http.post.mock.calls[0]![0]).toContain('/if-then-rules/draft');
    expect(w.find('[role="status"]').text()).toContain('Redes sociais');

    http.post.mockResolvedValueOnce({ _id: 'r1', enabled: true, action: {}, trigger: {} });
    await w.findAll('form')[1]!.trigger('submit');
    await flushPromises();
    expect(http.post.mock.calls[1]![0]).toMatch(/\/if-then-rules$/);
    expect(http.post.mock.calls[1]![1]).toMatchObject({
      name: 'Se eu abrir o Instagram',
      trigger: { type: 'dopamine-source', category: 'social' },
      action: { type: 'show-intention', message: 'Ler 1 página' },
    });
  });

  it('trocar para um gatilho comum tira a ação que só vale para dopamina', async () => {
    http.get.mockResolvedValue([]);
    const w = mount(IfThenRulesTab);
    await w
      .findAll('button')
      .find((b) => b.text() === 'Preencher à mão')!
      .trigger('click');
    await w.find('[aria-label="Gatilho Se"]').setValue('dopamine-source');
    await w.find('[aria-label="Ação Então"]').setValue('soft-block');
    await w.find('[aria-label="Gatilho Se"]').setValue('low-checkin');
    expect((w.find('[aria-label="Ação Então"]').element as HTMLSelectElement).value).toBe(
      'gentle-nudge',
    );
  });
});
