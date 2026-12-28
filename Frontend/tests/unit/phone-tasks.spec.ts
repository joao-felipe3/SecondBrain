// O que uma missão mostra em uma linha no celular e as contas do Saguão.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PhoneHall from '~/features/hall/components/PhoneHall.vue';
import PhoneHallStage from '~/features/hall/components/PhoneHallStage.vue';
import PhoneTaskRow from '~/features/tasks/components/phone/PhoneTaskRow.vue';
import { boardCounts } from '~/features/tasks/composables/kanbanRules';
import {
  dueText,
  estimateTaskReward,
  minutesText,
  projectName,
} from '~/features/tasks/composables/taskRow';
import { useFocusMode } from '~/composables/ui/useFocusMode';
import { resetPomodoroState } from '~/composables/usePomodoro';
import { usePlayerStore } from '~/stores/player';
import { useTaskStore } from '~/stores/task';
import { useUiGuildStore } from '~/stores/uiGuild';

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

  it('a linha traz selo, prazo, minutos e passos, avisa a atrasada e deixa o projeto para a folha', async () => {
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
    expect(wrapper.find('.ph-card-meta').text()).toBe('Venceu ontem · 52 min · 1/2 passos');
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

  it('estima XP e moedas pela regra do jogo e ignora manutenção (upkeep)', () => {
    expect(estimateTaskReward({ priority: 3, difficulty: 3 } as never)).toEqual({ xp: 43, coins: 9 });
    expect(estimateTaskReward({ priority: 2, taskKind: 'upkeep' } as never)).toBeNull();
  });

  it('o botão rápido de foco inicia o foco na missão aberta sem disparar open e some em missão concluída', async () => {
    wrapper = mount(PhoneTaskRow, {
      props: {
        task: { _id: 't1', name: 'Revisar notas', status: 'doing' },
        projects: [],
        featured: true,
      },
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

  it('permite concluir ou mover o contrato de coluna pelos botões rápidos e menu sem abrir a folha', async () => {
    wrapper = mount(PhoneTaskRow, {
      props: {
        task: { _id: 't2', name: 'Revisar resumo', status: 'todo' },
        projects: [],
        featured: true,
      },
    });
    await wrapper.find('.row-more-btn').trigger('click');
    await wrapper.find('[data-move-to="done"]').trigger('click');
    expect(wrapper.emitted('move')?.[0]).toEqual(['done']);
    expect(wrapper.emitted('open')).toBeUndefined();

    await wrapper.find('.row-more-btn').trigger('click');
    await wrapper.find('[data-move-to="doing"]').trigger('click');
    expect(wrapper.emitted('move')?.[1]).toEqual(['doing']);
    expect(wrapper.find('.row-move-tray').exists()).toBe(false);

    await wrapper.setProps({ task: { _id: 't2', name: 'Revisar resumo', status: 'doing' } });
    await wrapper.find('.row-more-btn').trigger('click');
    await wrapper.find('[data-move-to="todo"]').trigger('click');
    expect(wrapper.emitted('move')?.[2]).toEqual(['todo']);
    expect(wrapper.emitted('open')).toBeUndefined();
  });

  it('a linha enxuta também move de coluna pelos três pontos, sem deslizar nem abrir', async () => {
    wrapper = mount(PhoneTaskRow, {
      props: { task: { _id: 't4', name: 'Ler o capítulo', status: 'todo' }, projects: [] },
    });
    await wrapper.find('.row-more-btn').trigger('click');
    await wrapper.find('[data-move-to="doing"]').trigger('click');
    expect(wrapper.emitted('move')?.[0]).toEqual(['doing']);
    expect(wrapper.emitted('open')).toBeUndefined();
  });

  it('move o contrato de coluna no deslize horizontal e ignora deslize vertical', async () => {
    wrapper = mount(PhoneTaskRow, {
      props: { task: { _id: 't3', name: 'Organizar notas', status: 'todo' }, projects: [] },
    });
    const shell = wrapper.find('.task-swipe-shell').element;
    const firePointer = async (type: string, clientX: number, clientY: number) => {
      const event = new MouseEvent(type, {
        clientX,
        clientY,
        button: 0,
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      shell.dispatchEvent(event);
      await flushPromises();
    };
    const swipe = async (dx: number, dy = 4) => {
      await firePointer('pointerdown', 160, 100);
      await firePointer('pointermove', 160 + dx, 100 + dy);
      await firePointer('pointerup', 160 + dx, 100 + dy);
    };

    // Vertical scroll: não move
    await swipe(12, -100);
    expect(wrapper.emitted('move')).toBeUndefined();

    // Em Contratos: esquerda -> Em combate; direita -> Cumprida
    await swipe(-120);
    expect(wrapper.emitted('move')?.[0]).toEqual(['doing']);
    await swipe(120);
    expect(wrapper.emitted('move')?.[1]).toEqual(['done']);

    // Em combate: direita -> Contratos; esquerda -> Cumprida
    await wrapper.setProps({ task: { _id: 't3', name: 'Organizar notas', status: 'doing' } });
    await swipe(120);
    expect(wrapper.emitted('move')?.[2]).toEqual(['todo']);
    await swipe(-120);
    expect(wrapper.emitted('move')?.[3]).toEqual(['done']);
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
          PhoneHallStage: true,
        },
      },
    });
    await flushPromises();
    return wrapper;
  };

  it('mostra a data, a missão em destaque enxuta, a fila por urgência e o balão da Agda sob toque', async () => {
    const hall = await mountHall([
      {
        _id: 'a',
        name: 'Escrever o capítulo',
        status: 'doing',
        priority: 3,
        difficulty: 3,
        pertExpectedMinutes: 52,
      },
      { _id: 'b', name: 'Outra', status: 'todo', priority: 3, ...due('2026-12-22') },
      { _id: 'c', name: 'Terceira', status: 'todo', priority: 2, ...due('2026-12-24') },
      { _id: 'd', name: 'Quarta', status: 'todo', priority: 1, pertExpectedMinutes: 30 },
      { _id: 'e', name: 'Quinta', status: 'todo', priority: 1 },
    ]);
    expect(hall.find('h1').text()).toBe('Quarta, 23 de dezembro');
    expect(hall.find('.hall-greeting').text()).toBe('Boa tarde, Aventureiro');
    const card = hall.find('.ph-card');
    expect(card.attributes('href')).toBe('/tasks?taskId=a');
    expect(card.find('.hall-pill.is-priority').text()).toBe('P3');
    expect(card.text()).toContain('Escrever o capítulo');
    expect(card.text()).toContain('52 min');
    expect(card.find('.hall-reward-text').text()).toContain('+43 XP');
    const seeAll = hall.find('.hall-see-all');
    expect(seeAll.attributes('href')).toBe('/tasks');
    expect(seeAll.text()).toContain('Ver tudo (5)');
    expect(hall.find('.hall-tiles').exists()).toBe(false);
    expect(hall.find('.hall-capture-strip').text()).toContain('Anotação rápida');

    // balão da Mestra Agda só aparece ao tocar nela e leva ao Registro
    expect(hall.find('.hall-agda-bubble').exists()).toBe(false);
    await hall.find('.hall-desk-hit').trigger('click');
    expect(hall.find('.hall-agda-bubble').exists()).toBe(true);
    const uiGuild = useUiGuildStore();
    uiGuild.closeReceptionModal();
    await hall.find('.hall-agda-bubble').trigger('click');
    expect(uiGuild.isReceptionOpen).toBe(true);
    expect(hall.find('.hall-agda-bubble').exists()).toBe(false);
    uiGuild.closeReceptionModal();

    expect(hall.find('.phone-room').classes()).toContain('is-afternoon');
    const queue = hall.findAll('.hall-queue-strip');
    expect(queue).toHaveLength(3);
    expect(queue[0]!.attributes('href')).toBe('/tasks?taskId=b');
    expect(queue[0]!.find('.queue-bar').classes()).toContain('is-late');
    expect(queue[0]!.find('.queue-meta').text()).toBe('Venceu ontem');
    expect(queue[0]!.find('.queue-meta').classes()).toContain('is-late');
    expect(queue[1]!.find('.queue-bar').classes()).toContain('is-soon');
    expect(queue[1]!.find('.queue-meta').text()).toBe('Amanhã');
    expect(queue[2]!.find('.queue-bar').classes()).toContain('is-future');
    expect(queue[2]!.find('.queue-meta').text()).toBe('30 min');
  });

  it('um toque começa o foco no próximo passo', async () => {
    const hall = await mountHall([{ _id: 'a', name: 'Escrever', status: 'doing' }]);
    expect(hall.find('.hall-focus').text()).toBe('Iniciar Foco · 25 min');
    await hall.find('.hall-focus').trigger('click');
    expect(useFocusMode().isFocusMode.value).toBe(true);
    await flushPromises();
    expect(hall.find('.hall-focus').text()).toContain('Voltar ao foco');
  });

  it('o fecho do grimório alterna o modo contemplação mantendo o botão de foco acessível', async () => {
    const hall = await mountHall([{ _id: 'a', name: 'Escrever', status: 'doing' }]);
    const toggle = hall.find('.grimoire-toggle');
    expect(toggle.exists()).toBe(true);
    expect(toggle.attributes('aria-expanded')).toBe('true');
    expect(hall.find('.phone-room').classes()).not.toContain('is-scene-expanded');

    await toggle.trigger('click');
    expect(hall.find('.phone-room').classes()).toContain('is-scene-expanded');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(hall.find('.hall-focus').exists()).toBe(true);

    await toggle.trigger('click');
    expect(hall.find('.phone-room').classes()).not.toContain('is-scene-expanded');
    expect(toggle.attributes('aria-expanded')).toBe('true');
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

  it('monta o palco animado do Saguão com tochas, partículas e NPCs sem áudio', () => {
    wrapper = mount(PhoneHallStage, {
      global: {
        stubs: {
          GuildParticlesCanvas: true,
          GuildVfxLayer: {
            props: ['part'],
            template: '<div class="stub-vfx" :data-part="part || \'effects\'" />',
          },
          GuildNpcLayer: {
            props: ['layer', 'armAudio'],
            template:
              '<div class="stub-npc" :data-layer="layer || \'base\'" :data-audio="String(armAudio)" />',
          },
        },
      },
    });
    expect(wrapper.find('img.master-bg').attributes('src')).toBe('/imagens/Entrada-expandida.webp');
    expect(wrapper.findAll('.stub-vfx').map((n) => n.attributes('data-part'))).toEqual([
      'effects',
      'hearth-glow',
    ]);
    expect(
      wrapper.findAll('.stub-npc').map((n) => [n.attributes('data-layer'), n.attributes('data-audio')]),
    ).toEqual([
      ['foreground', 'false'],
      ['base', 'false'],
    ]);
    expect(wrapper.attributes('aria-hidden')).toBe('true');
  });
});
