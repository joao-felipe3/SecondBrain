// O que uma missão mostra em uma linha no celular e as contas do Saguão.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PhoneHall from '~/features/hall/components/PhoneHall.vue';
import PhoneTaskRow from '~/features/tasks/components/phone/PhoneTaskRow.vue';
import { boardCounts } from '~/features/tasks/composables/kanbanRules';
import { dueText, minutesText, projectName } from '~/features/tasks/composables/taskRow';
import { useFocusMode } from '~/composables/ui/useFocusMode';
import { resetPomodoroState } from '~/composables/usePomodoro';
import { usePlayerStore } from '~/stores/player';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const NOW = new Date(2026, 11, 23, 12);
const due = (day: string) => ({ deadline: `${day}T12:00:00.000Z` });
let wrapper: VueWrapper | null = null;

beforeEach(() => {
  setActivePinia(createPinia());
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  Object.values(http).forEach((fn) => fn.mockReset().mockResolvedValue({}));
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  resetPomodoroState();
  useFocusMode().exit();
  vi.useRealTimers();
});

describe('uma missão em uma linha', () => {
  it.each([
    ['2026-12-23', 'Hoje'],
    ['2026-12-24', 'Amanhã'],
    ['2026-12-27', 'Domingo'],
    ['2027-01-14', '14/01'],
    ['2026-12-22', 'Venceu ontem'],
    ['2026-12-10', 'Venceu em 10/12'],
  ])('prazo %s aparece como "%s"', (day, text) => {
    expect(dueText(due(day), NOW)).toBe(text);
  });

  it('sem prazo diz isso; cumprida mostra só a data', () => {
    expect(dueText({}, NOW)).toBe('Sem prazo');
    expect(dueText({ ...due('2026-12-10'), isConcluded: true }, NOW)).toBe('10/12');
  });

  it('escreve os minutos e o projeto', () => {
    expect([52, 60, 95, 0, undefined].map(minutesText)).toEqual(['52 min', '1h', '1h35', '', '']);
    const projects = [{ _id: 'p1', name: 'TCC' }];
    expect(projectName({ project: 'p1' }, projects)).toBe('TCC');
    expect(projectName({ project: { name: 'Casa' } }, projects)).toBe('Casa');
    expect(projectName({ project: 'sumiu' }, projects)).toBe('');
  });

  it('a linha traz selo, prazo, minutos, passos e projeto, e avisa a atrasada', async () => {
    wrapper = mount(PhoneTaskRow, {
      props: {
        task: {
          _id: 'a',
          name: 'Medir a parede',
          priority: 3,
          pertExpectedMinutes: 52,
          checklist: [{ item: 'x', completed: true }, { item: 'y' }],
          project: 'p1',
          ...due('2026-12-22'),
        },
        projects: [{ _id: 'p1', name: 'Cozinha' }],
      },
    });
    expect(wrapper.find('.ph-seal').text()).toBe('P3');
    expect(wrapper.find('.ph-seal').classes()).toContain('is-red');
    expect(wrapper.find('.ph-card-meta').text()).toBe('Venceu ontem · 52 min · 1/2 passos · Cozinha');
    expect(wrapper.find('.is-late').exists()).toBe(true);
    expect(wrapper.find('.row-actions').exists()).toBe(false);
    await wrapper.find('.row-open').trigger('click');
    expect(wrapper.emitted('open')).toHaveLength(1);
  });

  it('só o hábito aberto mantém os botões Feito e Pular', () => {
    wrapper = mount(PhoneTaskRow, {
      props: { task: { _id: 'h', name: 'Água', microTaskType: 'habit' }, projects: [] },
    });
    expect(wrapper.findAll('.row-btn').map((b) => b.text())).toEqual(['✓ Feito', 'Pular']);
  });

  it('o botão rápido de foco inicia o foco na missão aberta sem disparar open e some em missão concluída', async () => {
    wrapper = mount(PhoneTaskRow, {
      props: { task: { _id: 't1', name: 'Revisar notas', status: 'doing' }, projects: [] },
    });
    const play = wrapper.find('.row-play');
    expect(play.exists()).toBe(true);
    await play.trigger('click');
    expect(useFocusMode().isFocusMode.value).toBe(true);
    expect(wrapper.emitted('open')).toBeUndefined();

    await wrapper.setProps({
      task: { _id: 't1', name: 'Revisar notas', status: 'done', isConcluded: true },
    });
    expect(wrapper.find('.row-play').exists()).toBe(false);
  });
});

describe('boardCounts', () => {
  it('conta como o mural: sem o modelo do hábito nem as cumpridas há mais de um dia', () => {
    const old = new Date(NOW.getTime() - 30 * 3_600_000).toISOString();
    expect(
      boardCounts([
        { status: 'todo' },
        { status: 'review' },
        { status: 'done' },
        { status: 'done', statusUpdatedAt: old },
        { status: 'todo', recurringRule: {} as never, isRecurringInstance: false },
      ]),
    ).toEqual({ todo: 1, doing: 1, done: 1 });
  });
});

describe('PhoneHall', () => {
  const mountHall = async (tasks: unknown[]) => {
    const store = useTaskStore();
    store.tasks = tasks as any;
    store.loadTasks = vi.fn().mockResolvedValue(undefined) as any;
    wrapper = mount(PhoneHall, {
      global: {
        stubs: {
          NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] },
          GuildReceptionDesk: true,
        },
      },
    });
    await flushPromises();
    return wrapper;
  };

  it('mostra a data, o próximo passo com link para o contrato e as contas do mural', async () => {
    const hall = await mountHall([
      { _id: 'a', name: 'Escrever o capítulo', status: 'doing', priority: 3, pertExpectedMinutes: 52 },
      { _id: 'b', name: 'Outra', status: 'todo', priority: 1, ...due('2026-12-22') },
    ]);
    expect(hall.find('h1').text()).toBe('Quarta, 23 de dezembro');
    expect(hall.find('.phone-eyebrow').text()).toBe('Boa tarde, Aventureiro');
    const card = hall.find('.ph-card');
    expect(card.attributes('href')).toBe('/tasks?taskId=a');
    expect(card.text()).toContain('Escrever o capítulo');
    expect(card.text()).toContain('Próximo passo · 52 min');
    expect(card.find('.hall-card-arrow').exists()).toBe(true);
    const ledger = hall.find('.hall-ledger').text().replace(/\s+/g, ' ');
    expect(ledger).toContain('1');
    expect(ledger).toContain('a cumprir');
    expect(ledger).toContain('1 venc.');
    expect(ledger).toContain('em combate');
    expect(ledger).toContain('vitórias');
    expect(hall.find('a[href="/tasks?new=1"]').exists()).toBe(true);
    expect(hall.find('.phone-room').classes()).toContain('is-afternoon');
    const queue = hall.findAll('.hall-queue-strip');
    expect(queue).toHaveLength(1);
    expect(queue[0]!.attributes('href')).toBe('/tasks?taskId=b');
    expect(queue[0]!.text()).toContain('Outra');
    expect(queue[0]!.text()).toContain('Atrasada');
  });

  it('um toque começa o foco no próximo passo', async () => {
    const hall = await mountHall([{ _id: 'a', name: 'Escrever', status: 'doing' }]);
    expect(hall.find('.hall-focus').text()).toBe('Começar foco de 25 min');
    await hall.find('.hall-focus').trigger('click');
    expect(useFocusMode().isFocusMode.value).toBe(true);
    await flushPromises();
    expect(hall.find('.hall-focus').text()).toContain('Voltar ao foco');
  });

  it('sem missão aberta, diz isso e não oferece um cartão vazio', async () => {
    const hall = await mountHall([]);
    expect(hall.find('.ph-card').exists()).toBe(false);
    expect(hall.text()).toContain('Nenhuma missão aberta');
  });

  it('exibe a faixa do Herói com nível e atalhos e abre a ficha do personagem ao tocar', async () => {
    const player = usePlayerStore();
    player.level = 4;
    player.closeSheet();
    const hall = await mountHall([]);
    const banner = hall.find('.hall-hero');
    expect(banner.exists()).toBe(true);
    expect(banner.text()).toContain('4');
    await banner.find('.hero-strip').trigger('click');
    expect(player.isSheetOpen).toBe(true);
    player.closeSheet();
  });
});
