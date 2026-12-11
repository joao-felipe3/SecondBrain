import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import GuildBackDoorPortal from '~/features/hall/components/GuildBackDoorPortal.vue';
import GuildMobileJournal from '~/features/hall/components/GuildMobileJournal.vue';
import ShopRoom from '~/features/shop/components/ShopRoom.vue';
import { SHOP_RECTS, isCompactShop } from '~/features/shop/composables/useShopScene';
import { useUiGuildStore } from '~/stores/uiGuild';
import { resetRewardsState } from '~/composables/useRewards';
import { resetCharacterState } from '~/composables/useCharacter';
import { HALL_IMAGE } from '~/composables/scene/useSceneSpace';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const sound = vi.hoisted(() => ({ open: vi.fn(), close: vi.fn() }));
vi.mock('~/composables/audio/useGuildAudio', async (orig) => {
  const real = await orig<typeof import('~/composables/audio/useGuildAudio')>();
  return {
    ...real,
    useGuildAudio: () => ({
      ...real.useGuildAudio(),
      playDoorOpenSound: sound.open,
      playDoorCloseSound: sound.close,
    }),
  };
});
const push = vi.hoisted(() => vi.fn());
vi.mock('vue-router', async (orig) => ({
  ...(await orig<typeof import('vue-router')>()),
  useRouter: () => ({ push }),
}));

const setWindow = (w: number, h: number) => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: h });
};

beforeEach(() => {
  setActivePinia(createPinia());
  resetRewardsState();
  resetCharacterState();
  http.get.mockReset().mockResolvedValue([]);
  push.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  setWindow(1024, 768);
});

describe('porta do fundo do saguão (Taverna)', () => {
  it('fica na porta pintada, abaixo da ponta da flâmula do mezanino e acima das mesas', () => {
    const w = mount(GuildBackDoorPortal);
    const { DOOR, HIT } = w.vm as unknown as {
      DOOR: { x: number; y: number; w: number; h: number };
      HIT: { x: number; y: number; w: number; h: number };
    };
    // a área de clique começa abaixo do topo do arco (onde a flâmula do Calendário termina)...
    expect(HIT.y).toBeGreaterThan(DOOR.y + 40);
    // ...e para antes do tampo das mesas da frente (vinheta planners-table começa em y 1925)
    expect(HIT.y + HIT.h).toBeLessThanOrEqual(1925);
    // e cobre a largura da porta
    expect(HIT.x).toBeLessThanOrEqual(DOOR.x);
    expect(HIT.x + HIT.w).toBeGreaterThanOrEqual(DOOR.x + DOOR.w);
    const hit = w.find('.door-hit').element as HTMLElement;
    expect(hit.style.left).toBe(`${+((HIT.x / HALL_IMAGE.width) * 100).toFixed(4)}%`);
  });

  it('acende ao passar o mouse, mostra o destino e avisa o clique', async () => {
    const w = mount(GuildBackDoorPortal);
    expect(w.find('.back-door').classes()).not.toContain('is-lit');
    await w.find('.door-hit').trigger('mouseenter');
    expect(w.find('.back-door').classes()).toContain('is-lit');
    expect(w.emitted('hover')).toHaveLength(1);
    expect(w.emitted('updateTooltip')![0]).toEqual([
      '🍺 Taverna da Guilda: trocar moedas por recompensas',
    ]);
    await w.find('.door-hit').trigger('mouseleave');
    expect(w.find('.back-door').classes()).not.toContain('is-lit');
    expect(w.emitted('updateTooltip')!.at(-1)).toEqual([null]);
    await w.find('.door-hit').trigger('click');
    expect(w.emitted('click')).toHaveLength(1);
  });

  it('as duas folhas recortam a pintura e abrem com som de porta', async () => {
    sound.open.mockClear();
    sound.close.mockClear();
    const w = mount(GuildBackDoorPortal);
    const leaves = w.findAll('.leaf');
    expect(leaves).toHaveLength(2);
    const [left, right] = leaves.map((l) => l.element as HTMLElement) as [HTMLElement, HTMLElement];
    expect(parseFloat(left.style.width) + parseFloat(right.style.width)).toBeCloseTo(100, 2);
    expect(parseFloat(right.style.left)).toBeCloseTo(parseFloat(left.style.width), 2);

    await w.find('.door-hit').trigger('mouseenter');
    expect(sound.open).toHaveBeenCalledTimes(1);
    await w.find('.door-hit').trigger('mouseleave');
    expect(sound.close).toHaveBeenCalledTimes(1);
  });

  it('as folhas giram para dentro por requestAnimationFrame (abre mesmo sem as animações do Windows)', async () => {
    let now = 0;
    const queue: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const runFrames = async (ms: number) => {
      for (let t = 0; t <= ms; t += 16) {
        now += 16;
        queue.splice(0).forEach((cb) => cb(now));
      }
      await flushPromises();
    };
    try {
      const w = mount(GuildBackDoorPortal);
      const openingShown = () => (w.find('.opening').element as HTMLElement).style.display !== 'none';
      const leftAngle = () => (w.find('.leaf-left').element as HTMLElement).style.transform;
      expect(openingShown()).toBe(false);

      await w.find('.door-hit').trigger('mouseenter');
      await runFrames(200);
      const mid = parseFloat(leftAngle().replace('rotateY(', ''));
      expect(mid).toBeGreaterThan(0);
      expect(mid).toBeLessThan(80);
      await runFrames(800);
      expect(leftAngle()).toBe('rotateY(80deg)');
      expect((w.find('.leaf-right').element as HTMLElement).style.transform).toBe('rotateY(-80deg)');
      expect(openingShown()).toBe(true);

      await w.find('.door-hit').trigger('mouseleave');
      await runFrames(600);
      expect(leftAngle()).toBe('rotateY(0deg)');
      expect(openingShown()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('fica acesa durante a transição e não aceita outro clique', async () => {
    const w = mount(GuildBackDoorPortal, { props: { forceOpen: true, isTransitioning: true } });
    expect(w.find('.back-door').classes()).toContain('is-lit');
    expect(w.find('.door-hit').attributes('disabled')).toBeDefined();
  });

  it('no celular, o diário tem a Taverna', async () => {
    const w = mount(GuildMobileJournal, { props: { isMobile: true } });
    const buttons = w.findAll('.journal-btn');
    expect(buttons.map((b) => b.find('.journal-label').text())).toContain('Taverna');
    await buttons.find((b) => b.find('.journal-label').text() === 'Taverna')!.trigger('click');
    expect(w.emitted('navigateShop')).toHaveLength(1);
  });
});

describe('sala da Taverna (/shop)', () => {
  const stubs = {
    'v-dialog': { template: '<div><slot /></div>', props: ['modelValue'] },
    ScrollPanel: { template: '<section><slot /></section>', props: ['title', 'subtitle'] },
  };

  it('o quadro de preços fica dentro do pergaminho pintado', () => {
    expect(SHOP_RECTS.list.x).toBeGreaterThan(SHOP_RECTS.board.x);
    expect(SHOP_RECTS.list.x + SHOP_RECTS.list.w).toBeLessThan(SHOP_RECTS.board.x + SHOP_RECTS.board.w);
    expect(SHOP_RECTS.list.y + SHOP_RECTS.list.h).toBeLessThan(SHOP_RECTS.board.y + SHOP_RECTS.board.h);
    expect(isCompactShop(1920, 1080)).toBe(false);
    expect(isCompactShop(800, 1200)).toBe(true);
  });

  it('na tela larga, mostra a cena com a loja no quadro e marca a sala', async () => {
    setWindow(1920, 1080);
    const w = mount(ShopRoom, { global: { stubs } });
    await flushPromises();
    expect(useUiGuildStore().activeRoom).toBe('shop');
    expect(w.find('img.bg').attributes('src')).toBe('/imagens/Shop-expandido.webp');
    expect(w.find('.board .shop').exists()).toBe(true);
    await w.find('.board-manage').trigger('click');
    expect((w.vm as unknown as { manageOpen: boolean }).manageOpen).toBe(true);
  });

  it('no celular, vira um cartão com volta ao saguão', async () => {
    setWindow(390, 844);
    const w = mount(ShopRoom, { global: { stubs } });
    await flushPromises();
    expect(w.find('.mobile-card .shop').exists()).toBe(true);
    await w.find('.mobile-back').trigger('click');
    expect(push).toHaveBeenCalledWith('/');
  });
});
