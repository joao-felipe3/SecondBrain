import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { DEFAULT_SETTINGS, resetSettingsState, useSettings } from '~/composables/useSettings';
import { openWhy, useSuggestions } from '~/composables/useSuggestions';
import { useMonitoring } from '~/composables/useMonitoring';
import {
  SUGGESTIONS,
  SUGGESTION_GROUPS,
  interventionSuggestion,
  isSuggestionOn,
  suggestionBlocked,
  suggestionPatch,
  type SuggestionId,
} from '~/composables/utils/suggestions';
import { MUTABLE_SUGGESTIONS } from '../../../Backend/src/settings/muted-suggestions';
import KanbanCardAccents from '~/features/tasks/components/kanban/KanbanCardAccents.vue';
import WhySuggestedDialog from '~/features/settings/components/WhySuggestedDialog.vue';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), post: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const ids = Object.keys(SUGGESTIONS) as SuggestionId[];

beforeEach(async () => {
  resetSettingsState();
  useSuggestions().asked.value = null;
  for (const mock of Object.values(http)) mock.mockReset().mockResolvedValue({});
  // o servidor devolve o documento inteiro, com o que mudou
  let saved = { ...DEFAULT_SETTINGS };
  http.get.mockResolvedValue(saved);
  http.patch.mockImplementation(async (_url: string, patch: object) => (saved = { ...saved, ...patch }));
  await useSettings().fetchSettings();
});

describe('catálogo das sugestões', () => {
  it('cada uma aparece num grupo só, explica o motivo e desliga e liga sozinha', () => {
    expect(SUGGESTION_GROUPS.flatMap((g) => g.ids).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      expect(SUGGESTIONS[id].why(DEFAULT_SETTINGS)).toMatch(/\.$/);
      const off = { ...DEFAULT_SETTINGS, ...suggestionPatch(DEFAULT_SETTINGS, id, false) };
      expect(isSuggestionOn(off, id)).toBe(false);
      const on = { ...off, ...suggestionPatch(off, id, true) };
      expect(isSuggestionOn(on, id)).toBe(true);
      for (const other of ids.filter((x) => x !== id)) {
        expect(isSuggestionOn(off, other)).toBe(isSuggestionOn(DEFAULT_SETTINGS, other));
      }
    }
  });

  it('as sem chave própria são as mesmas que o servidor aceita', () => {
    const muted = ids.filter((id) => !SUGGESTIONS[id].key);
    expect(muted.sort()).toEqual([...MUTABLE_SUGGESTIONS].sort());
  });

  it('usa os números da pessoa e diz o que impede a sugestão', () => {
    const s = { ...DEFAULT_SETTINGS, idleMinutes: 45, silenceNotifications: true };
    expect(SUGGESTIONS.idle.why(s)).toContain('45 minutos');
    expect(suggestionBlocked(s, 'idle')).toContain('silenciadas');
    expect(suggestionBlocked(s, 'distraction-streak')).toContain('Vigília');
    expect(suggestionBlocked(s, 'next-step')).toBe('');
  });

  it('a regra que a pessoa escreveu não é uma sugestão do app', () => {
    const log = { triggerType: 'distraction-streak' };
    expect(interventionSuggestion(log)).toBe('distraction-streak');
    expect(interventionSuggestion({ ...log, ruleId: 'r1' })).toBeNull();
    expect(interventionSuggestion({ triggerType: 'time-of-day' })).toBeNull();
  });
});

describe('ligar e desligar', () => {
  it('dois toques seguidos não perdem o primeiro', async () => {
    const { setOn, isOn } = useSuggestions();
    await Promise.all([setOn('next-step', false), setOn('light-week', false)]);
    expect(http.patch.mock.lastCall?.[1]).toEqual({ mutedSuggestions: ['next-step', 'light-week'] });
    expect(isOn('next-step')).toBe(false);
  });

  it('o cartão automático sai da tela; o da regra da pessoa fica', async () => {
    const { interventions } = useMonitoring();
    const log = { triggerType: 'distraction-streak' };
    interventions.value = [
      { ...log, _id: 'auto', ruleId: null },
      { ...log, _id: 'minha', ruleId: 'r1' },
    ] as never;
    await useSuggestions().setOn('distraction-streak', false);
    expect(interventions.value.map((i) => i._id)).toEqual(['minha']);
    interventions.value = [];
  });

  it('a etiqueta do cartão some quando desligada', async () => {
    const task = { name: 'Difícil', difficult: 5, status: 'todo' };
    const wrapper = mount(KanbanCardAccents, { props: { task, column: 'todo' } });
    expect(wrapper.text()).toContain('Decompor');
    await useSuggestions().setOn('task-flow', false);
    await flushPromises();
    expect(wrapper.text()).not.toContain('Decompor');
  });
});

describe('WhySuggestedDialog', () => {
  const open = async (id: SuggestionId | null, detail = '') => {
    const stubs = { 'v-dialog': { template: '<div><slot /></div>' } };
    const wrapper = mount(WhySuggestedDialog, { global: { stubs } });
    openWhy(id, detail);
    await flushPromises();
    return wrapper;
  };

  it('destaca a sugestão pedida, com os fatos desta vez', async () => {
    const wrapper = await open('next-step', 'Relatório: Adiada 2x.');
    expect(wrapper.findAll('.is-asked')).toHaveLength(1);
    expect(wrapper.get('.is-asked').text()).toContain('Desta vez: Relatório: Adiada 2x.');
    expect(wrapper.findAll('input')).toHaveLength(ids.length);
  });

  it('se não der para guardar, avisa e a caixa volta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const wrapper = await open(null);
    http.patch.mockRejectedValue(new Error('sem servidor'));
    const box = wrapper.get<HTMLInputElement>('[data-suggestion="light-week"] input');
    await box.setValue(false);
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('Não foi possível guardar');
    expect(box.element.checked).toBe(true);
  });
});
