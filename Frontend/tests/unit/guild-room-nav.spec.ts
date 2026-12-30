import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { reactive } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore } from '~/stores/player';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import GuildRoomNav from '~/components/layout/GuildRoomNav.vue';
import { GUILD_ROOMS, guildPathOf, roomOf, roomOfShortcut, roomsFor } from '~/composables/ui/useRoomNav';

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
    expect(roomOf('/evolution')!.id).toBe('evolution');
    expect(roomOf('/city')!.id).toBe('city');
    expect(roomOf('/city/plaza')!.id).toBe('plaza');
    expect(roomOf('/city/gate')!.id).toBe('gate');
    expect(roomOf('/academy')!.id).toBe('academy');
    expect(roomOf('/home')!.id).toBe('home');
    expect(roomOf('/outra-coisa')).toBeNull();
  });

  it('dá o endereço limpo de uma sala', () => {
    expect(guildPathOf('/Evolution/')).toBe('/evolution');
    expect(guildPathOf('/task')).toBe('/tasks');
    expect(guildPathOf('/outra-coisa')).toBeNull();
  });

  it('mantém Alt+1..9 e acrescenta Alt+0 para a décima sala aberta', () => {
    expect(roomOfShortcut(key('1'))!.id).toBe('hall');
    expect(roomOfShortcut(key('4'))!.id).toBe('calendar');
    expect(roomOfShortcut(key('5'))!.id).toBe('shop');
    expect(roomOfShortcut(key('6'))!.id).toBe('day');
    expect(roomOfShortcut(key('7'))!.id).toBe('chronicles');
    expect(roomOfShortcut(key('8'))!.id).toBe('evolution');
    expect(roomOfShortcut(key('9'))!.id).toBe('city');
    expect(roomOfShortcut(key('0'))!.id).toBe('plaza');
    expect(roomOfShortcut(key('a'))).toBeNull();
    expect(roomOfShortcut(key('2', { altKey: false }))).toBeNull();
    expect(roomOfShortcut(key('2', { ctrlKey: true }))).toBeNull();
    expect(roomOfShortcut(key('2', { shiftKey: true }))).toBeNull();
  });

  it('mantém os oito lugares originais em ordem e não cria atalhos para construções', () => {
    expect(GUILD_ROOMS.slice(0, 8).map(({ id, path }) => [id, path])).toEqual([
      ['hall', '/'],
      ['tasks', '/tasks'],
      ['projects', '/projects'],
      ['calendar', '/calendar'],
      ['shop', '/shop'],
      ['day', '/day'],
      ['chronicles', '/chronicles'],
      ['evolution', '/evolution'],
    ]);
    expect(GUILD_ROOMS.every(({ area, state, scene }) => area && state && scene)).toBe(true);
    expect(GUILD_ROOMS.filter(({ state }) => state === 'construction').every(({ path }) => !path)).toBe(
      true,
    );
    expect(GUILD_ROOMS.find(({ id }) => id === 'gate')).toMatchObject({
      state: 'open',
      path: '/city/gate',
    });
    expect(roomsFor(true).some(({ id }) => id === 'plaza')).toBe(true);
    expect(roomsFor(true).some(({ id }) => id === 'gate')).toBe(true);
    expect(roomsFor(true).filter(({ path }) => path === '/chronicles')).toHaveLength(1);
  });

  it('o modo sem gamificação mantém o mapa e oculta a Taverna', () => {
    expect(roomsFor(false).map(({ id }) => id)).toContain('city');
    expect(roomsFor(false).map(({ id }) => id)).toContain('plaza');
    expect(roomsFor(false).map(({ id }) => id)).not.toContain('shop');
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
    resetPhoneLayout();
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

  it('com o jogo desligado, a Taverna e o nível somem e os números das outras salas não mudam', async () => {
    useSettings().settings.value = { gamificationEnabled: false } as any;
    try {
      const nav = mountNav();
      const hrefs = nav.findAll('.room-link').map((link) => link.attributes('href'));
      expect(hrefs).not.toContain('/shop');
      expect(hrefs).toContain('/chronicles');
      expect(nav.find('.hero-link').text()).toContain('Como estou');
      expect(nav.html()).not.toContain('Nv ');
      expect(nav.find('[href="/day"]').attributes('title')).toContain('Alt+6');
      document.dispatchEvent(key('5'));
      expect(push).not.toHaveBeenCalled();
      document.dispatchEvent(key('6'));
      expect(push).toHaveBeenCalledWith('/day');
    } finally {
      resetSettingsState();
    }
  });

  it('no celular não aparece: quem navega é a barra de baixo', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    try {
      const nav = mountNav();
      await nav.vm.$nextTick();
      expect(nav.find('.room-nav').exists()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('em cada sala mantém as rotas antigas e acrescenta os destinos da cidade', () => {
    const nav = mountNav();
    const links = nav.findAll('.room-link');

    expect(links).toHaveLength(roomsFor(true).length);
    expect(links.map((l) => l.attributes('href'))).toEqual([
      '/',
      '/tasks',
      '/projects',
      '/calendar',
      '/shop',
      '/day',
      '/chronicles',
      '/evolution',
      '/city',
      '/city/plaza',
      '/city/gate',
      '/academy',
      '/home',
    ]);
    expect(links.map((l) => l.classes().includes('is-current'))).toEqual([
      false,
      false,
      false,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(links[4]!.attributes('title')).toBe('Taverna (Alt+5)');
    expect(links[3]!.attributes('aria-current')).toBe('page');
    expect(links[0]!.attributes('aria-current')).toBeUndefined();
    expect(links[1]!.attributes('title')).toBe('Mural de Contratos (Alt+2)');
    expect(links[8]!.attributes('title')).toBe('Athenodora (Alt+9)');
    expect(links[9]!.attributes('title')).toBe('Praça Central (Alt+0)');
    expect(links[10]!.attributes('title')).toBe('Portão');
    expect(links[11]!.attributes('title')).toBe('Academia dos Sábios');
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

    document.dispatchEvent(key('9'));
    expect(push).toHaveBeenCalledWith('/city');

    push.mockClear();
    document.dispatchEvent(key('0'));
    expect(push).toHaveBeenCalledWith('/city/plaza');
  });

  it('para de ouvir o teclado quando sai da tela', () => {
    mountNav();
    wrapper!.unmount();
    wrapper = null;

    document.dispatchEvent(key('2'));
    expect(push).not.toHaveBeenCalled();
  });
});
