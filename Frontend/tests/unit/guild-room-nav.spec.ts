import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { reactive } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore } from '~/stores/player';
import { closeSearch, useSearchPalette } from '~/composables/ui/useSearchPalette';
import { useBrainDump } from '~/composables/useBrainDump';
import GuildRoomNav from '~/components/layout/GuildRoomNav.vue';
import { GUILD_ROOMS, roomOf, roomOfShortcut } from '~/composables/ui/useRoomNav';

const route = reactive({ path: '/calendar' });
const push = vi.hoisted(() => vi.fn());
const sound = vi.hoisted(() => vi.fn());

vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ push }) }));
vi.mock('~/composables/audio/useGuildAudio', () => ({
  useGuildAudio: () => ({ playFootstepsStoneSound: sound }),
}));

const key = (k: string, extra: Partial<KeyboardEventInit> = {}) =>
  new KeyboardEvent('keydown', { key: k, altKey: true, cancelable: true, ...extra });

describe('salas da guilda', () => {
  it('reconhece a sala de cada endereço, inclusive a rota antiga e a barra no fim', () => {
    expect(roomOf('/')!.id).toBe('hall');
    expect(roomOf('/tasks')!.id).toBe('tasks');
    expect(roomOf('/Task')!.id).toBe('tasks');
    expect(roomOf('/projects/')!.id).toBe('projects');
    expect(roomOf('/calendar')!.id).toBe('calendar');
    expect(roomOf('/shop')!.id).toBe('shop');
    expect(roomOf('/day')!.id).toBe('day');
    expect(roomOf('/chronicles')!.id).toBe('chronicles');
    expect(roomOf('/outra-coisa')).toBeNull();
  });

  it('Alt+1..7 escolhem a sala pela ordem; outras combinações não', () => {
    expect(roomOfShortcut(key('1'))!.id).toBe('hall');
    expect(roomOfShortcut(key('4'))!.id).toBe('calendar');
    expect(roomOfShortcut(key('5'))!.id).toBe('shop');
    expect(roomOfShortcut(key('6'))!.id).toBe('day');
    expect(roomOfShortcut(key('7'))!.id).toBe('chronicles');
    expect(roomOfShortcut(key('8'))).toBeNull();
    expect(roomOfShortcut(key('a'))).toBeNull();
    expect(roomOfShortcut(key('2', { altKey: false }))).toBeNull();
    expect(roomOfShortcut(key('2', { ctrlKey: true }))).toBeNull();
    expect(roomOfShortcut(key('2', { shiftKey: true }))).toBeNull();
  });
});

describe('GuildRoomNav', () => {
  let wrapper: VueWrapper | null = null;
  const mountNav = () => {
    wrapper = mount(GuildRoomNav, {
      attachTo: document.body,
      global: {
        stubs: { NuxtLink: { template: '<a :href="to" @click.prevent><slot /></a>', props: ['to'] } },
      },
    });
    return wrapper;
  };

  beforeEach(() => {
    setActivePinia(createPinia());
    route.path = '/calendar';
    push.mockReset();
    sound.mockReset();
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it('o botão do herói mostra quantos alertas não foram lidos, e some com zero', async () => {
    const nav = mountNav();
    expect(nav.find('.hero-alerts').exists()).toBe(false);
    useAlertsStore().alerts = [
      { _id: 'a', type: 'warning', message: 'x', isRead: false },
      { _id: 'b', type: 'warning', message: 'y', isRead: true },
    ];
    await nav.vm.$nextTick();
    expect(nav.find('.hero-alerts').text()).toBe('1');
    expect(nav.find('.hero-link').attributes('aria-label')).toContain('1 alerta não lido');
  });

  describe('em tela estreita', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', () => ({
        matches: true,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }));
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      closeSearch();
      useBrainDump().toggleOpen(false);
    });

    it('o menu traz a busca e a Descarga, que no computador saem pelo teclado, e fecha ao usar', async () => {
      const nav = mountNav();
      await nav.vm.$nextTick();
      await nav.find('.room-toggle').trigger('click');
      expect(nav.findAll('.quick-action').map((b) => b.find('.room-label').text())).toEqual([
        'Buscar',
        'Descarga',
      ]);

      await nav.findAll('.quick-action')[0]!.trigger('click');
      expect(useSearchPalette().isOpen.value).toBe(true);
      expect(nav.find('.room-toggle').attributes('aria-expanded')).toBe('false');

      await nav.findAll('.quick-action')[1]!.trigger('click');
      expect(useBrainDump().isOpen.value).toBe(true);
    });

    it('no saguão mostra só as ações: as salas já estão nos portais', async () => {
      route.path = '/';
      const nav = mountNav();
      await nav.vm.$nextTick();
      expect(nav.find('.room-toggle').attributes('aria-label')).toBe('Ações rápidas');
      expect(nav.findAll('.quick-action')).toHaveLength(2);
      expect(nav.findAll('.room-link')).toHaveLength(0);
      expect(nav.find('.hero-link').exists()).toBe(false);
    });
  });

  it('no computador não mostra as ações do menu, nem a barra no saguão', async () => {
    const nav = mountNav();
    await nav.vm.$nextTick();
    expect(nav.findAll('.quick-action')).toHaveLength(0);
    route.path = '/';
    await nav.vm.$nextTick();
    expect(nav.find('nav').exists()).toBe(false);
  });

  it('em cada sala mostra as sete salas e marca a atual', () => {
    const nav = mountNav();
    const links = nav.findAll('.room-link');

    expect(links).toHaveLength(GUILD_ROOMS.length);
    expect(links.map((l) => l.attributes('href'))).toEqual([
      '/',
      '/tasks',
      '/projects',
      '/calendar',
      '/shop',
      '/day',
      '/chronicles',
    ]);
    expect(links.map((l) => l.classes().includes('is-current'))).toEqual([
      false,
      false,
      false,
      true,
      false,
      false,
      false,
    ]);
    expect(links[4]!.attributes('title')).toBe('Taverna (Alt+5)');
    expect(links[3]!.attributes('aria-current')).toBe('page');
    expect(links[0]!.attributes('aria-current')).toBeUndefined();
    expect(links[1]!.attributes('title')).toBe('Mural de Contratos (Alt+2)');
  });

  it('a tecla H abre o dia, mas não dentro de um campo de texto nem no próprio dia', async () => {
    mountNav();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', cancelable: true }));
    expect(push).toHaveBeenCalledWith('/day');

    push.mockClear();
    route.path = '/'; // o saguão não mostra a barra, mas o atalho vale
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'H', cancelable: true }));
    expect(push).toHaveBeenCalledWith('/day');
    route.path = '/calendar';

    push.mockClear();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }));
    expect(push).not.toHaveBeenCalled();
    input.remove();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', ctrlKey: true }));
    expect(push).not.toHaveBeenCalled();

    route.path = '/day';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }));
    expect(push).not.toHaveBeenCalled();
  });

  it('o botão do herói abre a ficha de qualquer sala e mostra o nível', async () => {
    const nav = mountNav();
    const hero = nav.find('.hero-link');

    expect(hero.exists()).toBe(true);
    expect(hero.text()).toContain('Nv 1');
    expect(hero.attributes('title')).toContain('(C)');
    expect(usePlayerStore().isSheetOpen).toBe(false);
    await hero.trigger('click');
    expect(usePlayerStore().isSheetOpen).toBe(true);
  });

  it('some no saguão (que tem os portais) e em telas fora das salas', async () => {
    route.path = '/';
    const nav = mountNav();
    expect(nav.find('.room-nav').exists()).toBe(false);

    route.path = '/qualquer';
    await nav.vm.$nextTick();
    expect(nav.find('.room-nav').exists()).toBe(false);
  });

  it('clicar numa outra sala toca os passos; clicar na atual não', async () => {
    const nav = mountNav();
    const links = nav.findAll('.room-link');

    await links[3]!.trigger('click');
    expect(sound).not.toHaveBeenCalled();
    await links[1]!.trigger('click');
    expect(sound).toHaveBeenCalledTimes(1);
  });

  it('Alt+número navega para a sala; para a mesma sala não faz nada', () => {
    mountNav();

    const toTasks = key('2');
    document.dispatchEvent(toTasks);
    expect(push).toHaveBeenCalledWith('/tasks');
    expect(toTasks.defaultPrevented).toBe(true);

    push.mockClear();
    document.dispatchEvent(key('4')); // já está na sala de campanhas
    expect(push).not.toHaveBeenCalled();
  });

  it('em tela estreita vira um botão com a sala atual, que abre a lista e fecha ao escolher', async () => {
    const listeners: Array<() => void> = [];
    const mq = {
      matches: true,
      addEventListener: (_: string, fn: () => void) => listeners.push(fn),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('matchMedia', () => mq);
    try {
      const nav = mountNav();
      await nav.vm.$nextTick();

      expect(nav.find('.room-nav').classes()).toContain('is-compact');
      const toggle = nav.find('.room-toggle');
      expect(toggle.text()).toBe('🗺️');
      expect(nav.find('.room-links').isVisible()).toBe(false);

      await toggle.trigger('click');
      expect(toggle.attributes('aria-expanded')).toBe('true');
      expect(nav.find('.room-links').isVisible()).toBe(true);

      await nav.findAll('.room-link')[1]!.trigger('click');
      expect(nav.find('.room-links').isVisible()).toBe(false);
      expect(sound).toHaveBeenCalledTimes(1);

      // a tela volta a ser larga: some o botão e a barra aparece inteira
      mq.matches = false;
      listeners.forEach((fn) => fn());
      await nav.vm.$nextTick();
      expect(nav.find('.room-toggle').exists()).toBe(false);
      expect(nav.find('.room-links').isVisible()).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('para de ouvir o teclado quando sai da tela', () => {
    mountNav();
    wrapper!.unmount();
    wrapper = null;

    document.dispatchEvent(key('2'));
    expect(push).not.toHaveBeenCalled();
  });
});
