// Folha "Missões do Dia" do balcão do saguão (P-04): com o jogo ligado mostra as missões do dia do personagem
// (título curto, progresso e ✓); com o jogo desligado volta às 3 tarefas pendentes.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ref } from 'vue';
import GuildCounterLedger from '~/features/hall/components/GuildCounterLedger.vue';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { missionShortTitle } from '~/composables/utils/character';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const tasks = vi.hoisted(() => ({ toggle: vi.fn() }));
vi.mock('~/features/hall/composables/useDailyMissions', () => ({
  useDailyMissions: () => ({
    missions: ref([{ _id: 't1', name: 'Revisar o capítulo', status: 'todo' }]),
    isDone: () => false,
    missionId: (t: { _id: string }) => t._id,
    missionTitle: (t: { name: string }) => t.name,
    toggleMission: tasks.toggle,
  }),
}));

const mission = (id: string, title: string, current: number, target: number, done = false) => ({
  id,
  title,
  period: 'day',
  current,
  target,
  done,
  xp: 15,
  coins: 4,
});

const loadCharacter = async (snapshot: unknown) => {
  http.get.mockResolvedValue(snapshot);
  await useCharacter().fetchCharacter();
};

const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

beforeAll(() => {
  // a folha só aparece depois de medir o espaço (jsdom mede 0)
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1600 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 1000 });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterAll(() => {
  if (width) Object.defineProperty(HTMLElement.prototype, 'clientWidth', width);
  if (height) Object.defineProperty(HTMLElement.prototype, 'clientHeight', height);
  vi.unstubAllGlobals();
});

beforeEach(() => {
  resetCharacterState();
  http.get.mockReset();
  tasks.toggle.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('GuildCounterLedger: missões do jogo na folha do balcão', () => {
  it('mostra as missões do dia com título curto, progresso e ✓ nas cumpridas', async () => {
    await loadCharacter({
      status: 'active',
      missions: {
        daily: [
          mission('d-tasks-3', 'Concluir 3 tarefas', 1, 3),
          mission('d-focus-2', 'Fazer 2 focos completos', 2, 2, true),
          mission('d-check-in', 'Marcar o check-in do dia', 0, 1),
        ],
        weekly: [mission('w-x', 'Semana', 0, 5)],
      },
    });
    const wrapper = mount(GuildCounterLedger);
    await flushPromises();

    const items = wrapper.findAll('.ledger-item');
    expect(items.map((i) => i.find('.ledger-text').text())).toEqual([
      '3 tarefas',
      '2 focos',
      'Check-in',
    ]);
    expect(items[0]!.find('.ledger-progress').text()).toBe('1/3');
    expect(items[0]!.classes()).not.toContain('is-done');
    expect(items[1]!.classes()).toContain('is-done');
    expect(items[1]!.find('.tick').exists()).toBe(true);
    expect(items[1]!.find('.ledger-progress').exists()).toBe(false); // cumprida, sem número
    expect(items[2]!.find('.ledger-progress').exists()).toBe(false); // alvo 1, o ✓ basta
    // a missão do jogo não se marca na folha: não há botão
    expect(wrapper.findAll('button.ledger-check')).toHaveLength(0);

    await wrapper.find('.ledger-sheet').trigger('click');
    expect(wrapper.emitted('open')).toHaveLength(1);
  });

  it('com o jogo desligado, a folha volta a listar as tarefas pendentes, marcáveis ali', async () => {
    await loadCharacter({ status: 'disabled', missions: null });
    const wrapper = mount(GuildCounterLedger);
    await flushPromises();

    expect(wrapper.find('.ledger-text').text()).toBe('Revisar o capítulo');
    await wrapper.find('button.ledger-check').trigger('click');
    expect(tasks.toggle).toHaveBeenCalledTimes(1);
  });

  it('sem missões no snapshot, diz que não há missão hoje', async () => {
    await loadCharacter({ status: 'active', missions: { daily: [], weekly: [] } });
    const wrapper = mount(GuildCounterLedger);
    await flushPromises();
    expect(wrapper.find('.ledger-empty').text()).toBe('Nenhuma missão hoje.');
  });
});

describe('missionShortTitle', () => {
  it('usa o título curto conhecido e, para missão nova, tira o verbo do começo', () => {
    expect(missionShortTitle({ id: 'd-hard-1', title: 'Concluir 1 tarefa difícil' })).toBe(
      'Tarefa difícil',
    );
    expect(missionShortTitle({ id: 'novo', title: 'Concluir 4 hábitos' })).toBe('4 hábitos');
    expect(missionShortTitle({ id: 'novo', title: 'Marcar o diário, sem falta' })).toBe('Diário');
    expect(missionShortTitle({ id: 'novo', title: 'Ler' })).toBe('Ler');
  });
});
