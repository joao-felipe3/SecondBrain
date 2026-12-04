import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import GuildReceptionDesk from '~/features/hall/components/GuildReceptionDesk.vue';
import { useUiGuildStore } from '~/stores/uiGuild';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { resetCharacterState } from '~/composables/useCharacter';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

// a folha vai para o <body> (Teleport): os testes leem de lá
const sheet = () => document.body.querySelector('.sheet');
let wrapper: VueWrapper | null = null;

function mountDesk() {
  wrapper = mount(GuildReceptionDesk, {
    attachTo: document.body,
    global: {
      stubs: { NuxtLink: { template: '<a :href="to" @click.prevent><slot /></a>', props: ['to'] } },
    },
  });
  return wrapper;
}

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  http.get.mockReset().mockResolvedValue({ status: 'active', level: 3, xp: 345 });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = '';
});

describe('GuildReceptionDesk (a folha de registro do balcão)', () => {
  it('fica escondida até o balcão abrir', () => {
    mountDesk();
    expect(sheet()).toBeNull();
  });

  it('abre como uma folha só (não um livro) com os números do aventureiro', async () => {
    useTaskStore().tasks = [
      { _id: 'a', status: 'done' },
      { _id: 'b', status: 'completed' },
      { _id: 'c', status: 'doing' },
      { _id: 'd', status: 'todo' },
      { _id: 'e', status: 'pending' },
      { _id: 'f', status: 'todo' },
    ] as any;
    useProjectStore().projects = [{ _id: 'p1' }] as any;
    mountDesk();
    useUiGuildStore().openReceptionModal();
    await nextTick();

    expect(sheet()).not.toBeNull();
    expect(document.body.querySelector('.grimoire-book, .page-left, .page-right')).toBeNull();
    expect(sheet()!.getAttribute('role')).toBe('dialog');
    const values = [...document.body.querySelectorAll('.ledger-value')].map((n) => n.textContent);
    // cumpridos, em andamento, na espera, projetos
    expect(values).toEqual(['2', '1', '3', '1']);
    // o XP vem do snapshot do personagem, não de "concluídas × 100"
    await flushPromises();
    expect(http.get.mock.calls[0]![0]).toMatch(/^\/character\//);
    expect(document.body.querySelector('.xp-value')!.textContent).toContain('345');
    expect(document.body.querySelector('.xp-label')!.textContent).toContain('Nível 3');
  });

  it('mostra quando o jogo está pausado e um traço se o personagem não carregar', async () => {
    http.get.mockResolvedValueOnce({ status: 'paused', level: 1, xp: 0 });
    mountDesk();
    useUiGuildStore().openReceptionModal();
    await flushPromises();
    expect(document.body.querySelector('.xp-label')!.textContent).toContain('Jogo pausado');

    resetCharacterState();
    http.get.mockRejectedValueOnce(new Error('offline'));
    useUiGuildStore().closeReceptionModal();
    await nextTick();
    useUiGuildStore().openReceptionModal();
    await flushPromises();
    expect(document.body.querySelector('.xp-value')!.textContent).toContain('—');
  });

  it('a ficha mostra nível, barras de XP e vida, moedas e o estado do dia', async () => {
    http.get.mockReset().mockImplementation(async (url: string) =>
      url.includes('/ledger')
        ? [
            {
              kind: 'task-completed',
              deltas: { xp: 12, coins: 2, hp: 3 },
              explanation: ['Tarefa concluída'],
            },
          ]
        : {
            status: 'active',
            level: 4,
            xp: 640,
            xpIntoLevel: 40,
            xpForNextLevel: 400,
            xpToNext: 360,
            coins: 37,
            hp: 30,
            maxHp: 100,
            mood: null,
            modifiers: ['gentle'],
          },
    );
    mountDesk();
    useUiGuildStore().openReceptionModal();
    await flushPromises();

    const ficha = document.body.querySelector('.ficha')!;
    expect(ficha.querySelector('.ficha-coins')!.textContent).toContain('37');
    expect(ficha.textContent).toContain('40/400 XP no nível');
    expect(ficha.textContent).toContain('Vida 30/100');
    expect(ficha.textContent).toContain('modo Gentil');
    expect(ficha.querySelector('.ficha-state-label')!.textContent).toBe('Cansado');
    const xpFill = ficha.querySelector<HTMLElement>('.ficha-bar.is-xp span')!;
    expect(xpFill.style.width).toBe('10%');
    expect(ficha.querySelectorAll('.check-in-option')).toHaveLength(3);

    const details = ficha.querySelector<HTMLDetailsElement>('.ficha-history')!;
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
    await flushPromises();
    expect(details.textContent).toContain('+12 XP · +2 moedas · +3 HP');
    expect(details.textContent).toContain('Tarefa concluída');
  });

  it('mostra a sorte ligada e o aviso de ruído com a missão sugerida', async () => {
    http.get.mockReset().mockResolvedValue({
      status: 'active',
      level: 2,
      xp: 150,
      xpIntoLevel: 50,
      xpForNextLevel: 200,
      xpToNext: 150,
      coins: 10,
      hp: 100,
      maxHp: 100,
      mood: null,
      modifiers: [],
      variableRewards: { tier: 'medium', label: 'média', chance: 0.15, bonus: 0.5 },
      noise: {
        trivialsToday: 6,
        warning: true,
        suggestion: { id: 'deep1', name: 'Escrever o capítulo' },
      },
    });
    useTaskStore().tasks = [{ _id: 'deep1', name: 'Escrever o capítulo', status: 'todo' }] as any;
    mountDesk();
    useUiGuildStore().openReceptionModal();
    await flushPromises();
    expect(document.body.querySelector('.ficha-luck')!.textContent).toContain('faixa média');
    expect(document.body.querySelector('.ficha-luck')!.textContent).toContain('15%');
    const noise = document.body.querySelector('.ficha-noise')!;
    expect(noise.textContent).toContain('6 tarefas triviais hoje');
    expect(noise.textContent).toContain('Escrever o capítulo');
    expect(noise.querySelector('button')).not.toBeNull();
  });

  it('o selo de cera e o Esc fecham a folha', async () => {
    mountDesk();
    const ui = useUiGuildStore();

    ui.openReceptionModal();
    await nextTick();
    (document.body.querySelector('.close-seal-btn') as HTMLButtonElement).click();
    expect(ui.isReceptionOpen).toBe(false);

    ui.openReceptionModal();
    await nextTick();
    await nextTick();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(ui.isReceptionOpen).toBe(false);
  });

  it('os atalhos levam ao mural e aos arquivos e fecham a folha', async () => {
    mountDesk();
    const ui = useUiGuildStore();
    ui.openReceptionModal();
    await nextTick();

    const links = [...document.body.querySelectorAll<HTMLAnchorElement>('.sheet-actions a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/tasks', '/projects']);
    links[0]!.click();
    expect(ui.isReceptionOpen).toBe(false);
  });
});
