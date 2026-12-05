import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import GuildReceptionDesk from '~/features/hall/components/GuildReceptionDesk.vue';
import { useUiGuildStore } from '~/stores/uiGuild';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { resetCharacterState } from '~/composables/useCharacter';
import { resetPlayerModuleState } from '~/stores/player';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

// a folha vai para o <body> (Teleport): os testes leem de lá
const sheet = () => document.body.querySelector('.sheet');
let wrapper: VueWrapper | null = null;

/** O herói (`/player`) e o snapshot do jogo (`/character`), cada um com a sua resposta. */
function serve(player: Record<string, unknown> | Error, character: Record<string, unknown> | Error) {
  http.get.mockReset().mockImplementation(async (url: string) => {
    const body = url.startsWith('/player/') ? player : character;
    if (body instanceof Error) throw body;
    return body;
  });
}

const HERO = {
  level: 3,
  xp: 45,
  xpForNext: 441,
  totalXp: 400,
  mood: 'neutro',
  moodAt: null,
  equipped: {},
  recent: [],
};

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
  resetPlayerModuleState();
  serve(HERO, { status: 'active', level: 3, xp: 400 });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = '';
});

describe('GuildReceptionDesk (o Registro do balcão)', () => {
  it('fica escondida até o balcão abrir', () => {
    mountDesk();
    expect(sheet()).toBeNull();
  });

  it('abre como uma folha só com os números das tarefas e o XP do herói', async () => {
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
    await flushPromises();

    expect(sheet()).not.toBeNull();
    expect(sheet()!.getAttribute('role')).toBe('dialog');
    const values = [...document.body.querySelectorAll('.ledger-value')].map((n) => n.textContent);
    // cumpridos, em andamento, na espera, projetos
    expect(values).toEqual(['2', '1', '3', '1']);
    // o XP é o do herói (fonte única no servidor), não uma conta das tarefas da tela
    expect(document.body.querySelector('.xp-value')!.textContent).toContain('400');
    expect(document.body.querySelector('.xp-label')!.textContent).toContain('Nível 3');
    // a ficha completa (vida, moedas, missões) é a do herói, não está mais no balcão
    expect(document.body.querySelector('.ficha')).toBeNull();
  });

  it('mostra quando o jogo está pausado, e um traço sem o herói', async () => {
    serve(HERO, { status: 'paused', level: 3, xp: 400 });
    mountDesk();
    useUiGuildStore().openReceptionModal();
    await flushPromises();
    expect(document.body.querySelector('.xp-label')!.textContent).toContain('Jogo pausado');

    wrapper?.unmount();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    resetCharacterState();
    serve(new Error('offline'), new Error('offline'));
    mountDesk();
    useUiGuildStore().openReceptionModal();
    await flushPromises();
    expect(document.body.querySelector('.xp-value')!.textContent).toContain('—');
  });

  it('mostra o streak real com os congelamentos, e nunca um número inventado', async () => {
    serve(HERO, {
      status: 'active',
      streak: { current: 6, best: 9, today: false, freezesPerMonth: 2, freezesLeft: 1 },
    });
    mountDesk();
    useUiGuildStore().openReceptionModal();
    await flushPromises();
    expect(document.body.querySelector('.streak-value')!.textContent).toBe('6');
    expect(document.body.querySelector('.streak-caption')!.textContent).toContain(
      '1 congelamento no mês',
    );

    wrapper?.unmount();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    resetCharacterState();
    serve(new Error('offline'), new Error('offline'));
    mountDesk();
    useUiGuildStore().openReceptionModal();
    await flushPromises();
    expect(document.body.querySelector('.streak-value')!.textContent).toBe('0');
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
