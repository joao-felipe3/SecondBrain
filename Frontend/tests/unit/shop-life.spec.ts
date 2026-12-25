import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h, nextTick, onMounted, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { identity } from '~/composables/scene/meshMath';
import {
  CHEST_CLOSE,
  CHEST_HOVER,
  CHEST_OPEN,
  CHEST_PARTS,
  CHEST_REST,
  MAT,
  blendPose,
  buildChest,
  chestCanvasBox,
  chestClosePose,
  chestGeometry,
  chestHoverPose,
  chestOpenPose,
  partMatrices,
  projectChest,
  type ChestSpec,
} from '~/features/shop/composables/useChest';
import {
  GRAVITY,
  LOOT_BURST,
  makeLootBurst,
  particleAt,
  seeded,
} from '~/features/shop/composables/useLootBurst';
import { SCALE_TIP, dampedSwing, scalePose } from '~/features/shop/composables/useShopMotion';
import {
  BOOK,
  COIN,
  archAt,
  COIN_TOSS,
  LEAF_STRIPS,
  coinAt,
  coinLandTimes,
  coinLook,
  coinTossSeconds,
  glintAt,
  leafAlpha,
  leafAngle,
  leafHoverAngle,
  leafReveal,
  leafShape,
  makeCoinToss,
} from '~/features/shop/composables/useCounterFx';
import {
  DUST_ZONES,
  dustAt,
  emberAt,
  makeAmbientParticles,
} from '~/features/shop/composables/useShopParticles';
import { SHOP_EMBERS, SHOP_HEARTH } from '~/features/shop/composables/useShopScene';
import sprites from '~/features/shop/data/shop-sprites.json';
import ShopChests from '~/features/shop/components/ShopChests.vue';
import ShopProps from '~/features/shop/components/ShopProps.vue';
import ShopAmbient from '~/features/shop/components/ShopAmbient.vue';
import ShopRoom from '~/features/shop/components/ShopRoom.vue';
import LootLibrary from '~/features/loot/components/LootLibrary.vue';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { resetRewardsState } from '~/composables/useRewards';
import { resetCharacterState } from '~/composables/useCharacter';

const sounds = vi.hoisted(() => new Map<string, ReturnType<typeof vi.fn>>());
vi.mock('~/composables/audio/useGuildAudio', () => ({
  // qualquer som pedido vira um espião (os componentes só desestruturam o que usam)
  useGuildAudio: () =>
    new Proxy(
      {},
      {
        get: (_, key: string) => {
          if (!sounds.has(key)) sounds.set(key, vi.fn());
          return sounds.get(key);
        },
      },
    ),
}));
const sound = (name: string) => {
  if (!sounds.has(name)) sounds.set(name, vi.fn());
  return sounds.get(name)!;
};

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('vue-router', async (orig) => ({
  ...(await orig<typeof import('vue-router')>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const CHESTS = (sprites as unknown as { chests: Record<string, ChestSpec> }).chests;
const finite = (n: number) => Number.isFinite(n);

beforeEach(() => {
  setActivePinia(createPinia());
  resetRewardsState();
  resetCharacterState();
  http.get.mockReset().mockResolvedValue([]);
  sounds.forEach((fn) => fn.mockReset());
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // o jsdom não tem canvas: os componentes seguem o caminho sem desenho (como num navegador sem WebGL)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('baú 3D: geometria', () => {
  it.each(Object.keys(CHESTS))('o modelo do baú %s cai em cima da pintura', (name) => {
    const spec = CHESTS[name]!;
    const g = chestGeometry(spec);
    // o canto de baixo à esquerda da frente do modelo é o mesmo ponto da pintura
    const corner = projectChest(g, identity(), [-g.width / 2, 0, g.depth / 2]);
    expect(corner.x).toBeCloseTo(spec.front[0]!, 3);
    expect(corner.y).toBeCloseTo(spec.front[1]!, 3);
    // a frente projetada tem a largura pintada, e o lado à vista fica do lado certo
    const right = projectChest(g, identity(), [g.width / 2, 0, g.depth / 2]);
    expect(right.x - corner.x).toBeCloseTo(spec.frontW, 1);
    const back = projectChest(g, identity(), [g.width / 2, 0, -g.depth / 2]);
    expect(Math.sign(back.x - right.x)).toBe(Math.sign(spec.side));
    expect(back.x - right.x).toBeCloseTo(spec.side, 1);
    // perspectiva cavaleira, como a pintura: a borda de baixo da frente é horizontal e o fundo sobe `rise`
    expect(right.y).toBeCloseTo(corner.y, 3);
    expect(right.y - back.y).toBeCloseTo(spec.rise ?? 0, 3);
    // a junta da tampa fica a `bodyH` acima do pé
    const seam = projectChest(g, identity(), [-g.width / 2, g.bodyH, g.depth / 2]);
    expect(corner.y - seam.y).toBeCloseTo(spec.bodyH, 3);
  });

  it('o espelho da fechadura é o U grande da pintura: no meio da frente, cobrindo a junta', () => {
    const g = chestGeometry(CHESTS.iron!);
    const latch = buildChest(g).find((p) => p.role === 'latch')!.mesh.positions;
    const xs = latch.filter((_, i) => i % 3 === 0);
    const ys = latch.filter((_, i) => i % 3 === 1);
    const zs = latch.filter((_, i) => i % 3 === 2);
    const half = (g.width * CHEST_PARTS.hasp.w) / 2;
    expect(Math.min(...xs)).toBeCloseTo(-half, 3);
    expect(Math.max(...xs)).toBeCloseTo(half, 3);
    expect(Math.max(...ys)).toBeGreaterThan(g.bodyH);
    expect(Math.min(...ys)).toBeLessThan(g.bodyH * 0.7);
    // na frente do corpo (por cima da cinta)
    expect(Math.min(...zs)).toBeGreaterThan(g.depth / 2);
  });

  it('o canvas cabe a tampa aberta: sobra espaço em cima e dos lados', () => {
    const spec = CHESTS.iron!;
    const box = chestCanvasBox(spec);
    expect(box.x).toBeLessThan(spec.x);
    expect(box.x + box.w).toBeGreaterThan(spec.x + spec.w);
    expect(box.y).toBeLessThan(spec.y - spec.h);
  });

  it('a malha tem as quatro partes, com atributos do mesmo tamanho e normais unitárias', () => {
    const parts = buildChest(chestGeometry(CHESTS.gold!));
    expect(parts.map((p) => p.role).sort()).toEqual(['body', 'latch', 'lid', 'loot']);
    for (const { mesh } of parts) {
      const n = mesh.positions.length / 3;
      expect(n).toBeGreaterThan(0);
      expect(n % 3).toBe(0); // triângulos
      expect(mesh.normals.length).toBe(n * 3);
      expect(mesh.mats.length).toBe(n);
      expect(mesh.grains.length).toBe(n);
      expect(mesh.surfs.length).toBe(n * 4);
      expect([...mesh.positions].every(finite)).toBe(true);
      for (let i = 0; i < n; i += 1) {
        const len = Math.hypot(mesh.normals[i * 3]!, mesh.normals[i * 3 + 1]!, mesh.normals[i * 3 + 2]!);
        expect(len).toBeCloseTo(1, 3);
      }
    }
    // o tesouro é ouro e joias; o corpo tem madeira, ferro e o forro de dentro
    const loot = new Set(parts.find((p) => p.role === 'loot')!.mesh.mats);
    expect([...loot].sort()).toEqual([MAT.gold, MAT.gem]);
    const body = new Set(parts.find((p) => p.role === 'body')!.mesh.mats);
    expect(body.has(MAT.wood) && body.has(MAT.iron) && body.has(MAT.inside)).toBe(true);
  });
});

describe('baú 3D: linha do tempo', () => {
  const samples = (until: number, step = 0.01) =>
    Array.from({ length: Math.round(until / step) + 1 }, (_, i) => i * step);

  it('abre na ordem: tremor, fechadura, tampa, luz', () => {
    expect(chestOpenPose(0)).toEqual({ lid: 0, tilt: 0, shiftX: 0, hop: 0, latch: 0, glow: 0 });
    // tremendo: o corpo inclina, a tampa só dá pulinhos, ainda trancada e sem luz
    const shaking = samples(CHEST_OPEN.shake - 0.02).map(chestOpenPose);
    expect(Math.max(...shaking.map((p) => Math.abs(p.tilt)))).toBeGreaterThan(1);
    expect(Math.max(...shaking.map((p) => p.lid))).toBeLessThan(8);
    expect(Math.max(...shaking.map((p) => p.latch))).toBe(0);
    // a fechadura cede antes da tampa subir
    expect(chestOpenPose(CHEST_OPEN.latch + 0.1).latch).toBe(1);
    expect(CHEST_OPEN.latch + 0.1).toBeLessThan(CHEST_OPEN.lidFrom + 0.05);
    expect(chestOpenPose(CHEST_OPEN.lidFrom).lid).toBe(0);
    expect(chestOpenPose(CHEST_OPEN.latch + 0.1).hop).toBeGreaterThan(0);
    // a tampa passa um pouco do limite (bate na dobradiça) e assenta aberta
    const lid = samples(CHEST_OPEN.lidTo + 0.3).map((t) => chestOpenPose(t).lid);
    expect(Math.max(...lid)).toBeGreaterThan(CHEST_OPEN.angle);
    expect(chestOpenPose(CHEST_OPEN.lidTo + 0.2).lid).toBeCloseTo(CHEST_OPEN.angle, 5);
    // a luz já subiu quando a biblioteca abre
    expect(chestOpenPose(CHEST_OPEN.libraryAt).glow).toBeGreaterThan(0.7);
    expect(CHEST_OPEN.libraryAt).toBeGreaterThan(CHEST_OPEN.lidTo);
  });

  it('fecha: a tampa cai até 0, a luz apaga, e nada vira NaN', () => {
    const closing = samples(CHEST_CLOSE.seconds + 0.1).map(chestClosePose);
    expect(closing[0]!.lid).toBeCloseTo(CHEST_OPEN.angle, 5);
    const end = chestClosePose(CHEST_CLOSE.seconds);
    expect(end.lid).toBeCloseTo(0, 5);
    expect(end.glow).toBe(0);
    expect(end.latch).toBe(0);
    for (const p of [...closing, ...samples(3).map(chestOpenPose)])
      expect(Object.values(p).every(finite)).toBe(true);
  });

  it('hover: chacoalha, depois a tampa fica entreaberta respirando, com a luz do ouro acesa', () => {
    expect(chestHoverPose(0)).toEqual(CHEST_REST);
    const rattle = samples(CHEST_HOVER.rattle - 0.01).map(chestHoverPose);
    expect(Math.max(...rattle.map((p) => Math.abs(p.tilt)))).toBeGreaterThan(0.5);
    // assentado: entreaberta (nunca fechada, nunca aberta de verdade), sem tremor, trancada
    const settled = samples(6)
      .filter((t) => t > 0.7)
      .map(chestHoverPose);
    for (const p of settled) {
      expect(p.lid).toBeGreaterThan(CHEST_HOVER.peek - CHEST_HOVER.breath - 0.01);
      expect(p.lid).toBeLessThan(CHEST_HOVER.peek + CHEST_HOVER.breath + 0.01);
      expect(p.tilt).toBe(0);
      expect(p.latch).toBe(0);
      expect(p.glow).toBeGreaterThan(0.3);
      expect(p.glow).toBeLessThanOrEqual(CHEST_HOVER.glow);
    }
    expect(new Set(settled.map((p) => p.lid.toFixed(2))).size).toBeGreaterThan(10);
    for (const p of samples(6).map(chestHoverPose)) expect(Object.values(p).every(finite)).toBe(true);
  });

  it('blendPose vai de uma pose a outra', () => {
    const open = chestOpenPose(CHEST_OPEN.lidTo + 0.2);
    expect(blendPose(CHEST_REST, open, 0)).toEqual(CHEST_REST);
    expect(blendPose(CHEST_REST, open, 1)).toEqual(open);
    expect(blendPose(CHEST_REST, open, 0.5).lid).toBeCloseTo(open.lid / 2, 5);
  });

  it('a tampa gira na dobradiça de trás: a dobradiça fica parada, a frente sobe', () => {
    const g = chestGeometry(CHESTS.mantel!);
    const open = partMatrices(g, { lid: 90, tilt: 0, shiftX: 0, hop: 0, latch: 1, glow: 1 });
    const hinge = projectChest(g, open.lid, [0, g.bodyH, -g.depth / 2]);
    const rest = projectChest(g, identity(), [0, g.bodyH, -g.depth / 2]);
    expect(hinge.x).toBeCloseTo(rest.x, 3);
    expect(hinge.y).toBeCloseTo(rest.y, 3);
    const front = projectChest(g, open.lid, [0, g.bodyH, g.depth / 2]);
    expect(front.y).toBeLessThan(rest.y - g.depth * 0.8); // Y da arte cresce para baixo
  });
});

describe('moedas e faíscas do baú', () => {
  it('a semente fixa repete o sorteio', () => {
    const a = seeded(42);
    const b = seeded(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(makeLootBurst(160, 3)).toEqual(makeLootBurst(160, 3));
    expect(makeLootBurst(160, 3)).not.toEqual(makeLootBurst(160, 4));
  });

  it('moedas sobem, caem até o chão e somem; faíscas sobem e apagam', () => {
    const parts = makeLootBurst(160);
    const coins = parts.filter((p) => p.kind === 'coin');
    const sparks = parts.filter((p) => p.kind === 'spark');
    expect(coins).toHaveLength(LOOT_BURST.coins);
    expect(sparks).toHaveLength(LOOT_BURST.sparks);
    const floor = 60;
    for (const c of coins) {
      expect(c.vy).toBeLessThan(0); // para cima
      const top = -(c.vy * c.vy) / (2 * GRAVITY);
      expect(particleAt(c, c.delay - c.vy / GRAVITY, floor).y).toBeCloseTo(top, 3);
      // nunca atravessa o chão
      for (let t = 0; t < LOOT_BURST.seconds; t += 0.02) {
        const s = particleAt(c, t, floor);
        expect(s.y).toBeLessThanOrEqual(floor + 1e-6);
        expect(s.alpha).toBeGreaterThanOrEqual(0);
        expect(s.turn).toBeGreaterThanOrEqual(0);
        expect(s.turn).toBeLessThanOrEqual(1);
      }
      expect(particleAt(c, LOOT_BURST.seconds + c.delay, floor).alpha).toBe(0);
    }
    for (const s of sparks) {
      expect(particleAt(s, s.delay + 0.5, floor).y).toBeLessThan(0);
      expect(particleAt(s, s.delay + 1.5, floor).alive).toBe(false);
    }
  });
});

describe('balança da Taverna', () => {
  it('a oscilação começa parada, vai para o lado e se apaga', () => {
    expect(dampedSwing(0, 7, 1.1, 1.7)).toBe(0);
    expect(dampedSwing(0.2, 7, 1.1, 1.7)).toBeGreaterThan(0);
    const peaks = [0.2, 1.1, 2.0].map((t) => Math.abs(dampedSwing(t, 7, 1.1, 1.7)));
    expect(peaks[1]).toBeLessThan(peaks[0]!);
    expect(peaks[2]).toBeLessThan(peaks[1]!);
  });

  it('os pratos sobem e descem com a ponta do braço e param no fim', () => {
    const p = scalePose(0.2, 140, 145);
    expect(p.beam).toBeGreaterThan(0);
    // braço girando no sentido horário: o prato direito desce, o esquerdo sobe
    expect(p.right).toBeGreaterThan(0);
    expect(p.left).toBeLessThan(0);
    expect(p.right).toBeCloseTo(145 * Math.sin((p.beam * Math.PI) / 180), 6);
    expect(scalePose(SCALE_TIP.seconds, 140, 145)).toEqual({ beam: 0, left: 0, right: 0 });
  });
});

describe('poeira e fagulhas', () => {
  const { dust, embers } = makeAmbientParticles();

  it('a poeira fica dentro dos cones de luz e é discreta', () => {
    for (const p of dust) {
      const zone = DUST_ZONES[p.zone]!;
      for (let t = 0; t < 60; t += 0.7) {
        const s = dustAt(p, t);
        expect(s.y).toBeGreaterThanOrEqual(zone.y);
        expect(s.y).toBeLessThanOrEqual(zone.y + zone.h);
        expect(s.alpha).toBeGreaterThanOrEqual(0);
        expect(s.alpha).toBeLessThanOrEqual(0.5);
      }
    }
  });

  it('as fagulhas nascem na lareira, sobem e apagam', () => {
    for (const p of embers) {
      for (let t = 0; t < 10; t += 0.13) {
        const s = emberAt(p, t, SHOP_HEARTH);
        expect(s.y).toBeLessThanOrEqual(SHOP_HEARTH.base);
        expect(s.x).toBeGreaterThan(SHOP_HEARTH.x - 20);
        expect(s.x).toBeLessThan(SHOP_HEARTH.x + SHOP_HEARTH.w + 20);
        expect(s.alpha).toBeGreaterThanOrEqual(0);
        expect(s.alpha).toBeLessThanOrEqual(1);
      }
    }
  });

  it('nenhuma fagulha é cortada pela borda do canvas da lareira', () => {
    for (const p of makeAmbientParticles().embers) {
      for (let t = 0; t < 10; t += 0.05) {
        const s = emberAt(p, t, SHOP_HEARTH);
        expect(s.x - p.size).toBeGreaterThanOrEqual(SHOP_EMBERS.x);
        expect(s.x + p.size).toBeLessThanOrEqual(SHOP_EMBERS.x + SHOP_EMBERS.w);
        expect(s.y - p.size).toBeGreaterThanOrEqual(SHOP_EMBERS.y);
        expect(s.y + p.size).toBeLessThanOrEqual(SHOP_EMBERS.y + SHOP_EMBERS.h);
      }
    }
  });
});

describe('baús da Taverna (componente)', () => {
  it('sem WebGL, o clique ainda faz o roteiro e abre a biblioteca; fechar a biblioteca fecha o baú', async () => {
    vi.useFakeTimers();
    const w = mount(ShopChests, { props: { libraryOpen: false } });
    const chest = () => w.find('[data-chest=gold]');

    await w.find('[data-chest-hit=gold]').trigger('mouseenter');
    expect(chest().classes()).toContain('is-hover');
    expect(chest().classes()).toContain('is-rattling');
    expect(w.find('[data-chest-seam=gold]').classes()).toContain('is-lit');

    await w.find('[data-chest-hit=gold]').trigger('click');
    expect(sound('playChestRattleSound')).toHaveBeenCalledTimes(1);
    expect(sound('playChestOpenSound')).toHaveBeenCalledTimes(1);
    expect(chest().classes()).toContain('is-open');
    expect(chest().classes()).not.toContain('is-model');
    expect(w.find('[data-chest-seam=gold]').classes()).not.toContain('is-lit');

    // um segundo clique enquanto abre não faz nada
    await w.find('[data-chest-hit=iron]').trigger('click');
    expect(sound('playChestOpenSound')).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(CHEST_OPEN.lidFrom * 1000);
    expect((w.vm as unknown as { lit: boolean }).lit).toBe(true);
    expect(w.emitted('open-library')).toBeUndefined();
    vi.advanceTimersByTime((CHEST_OPEN.libraryAt - CHEST_OPEN.lidFrom) * 1000);
    expect(w.emitted('open-library')).toEqual([['gold']]);

    await w.setProps({ libraryOpen: true });
    await w.setProps({ libraryOpen: false });
    expect(sound('playChestCloseSound')).toHaveBeenCalledTimes(1);
    expect(chest().classes()).not.toContain('is-open');
    expect((w.vm as unknown as { lit: boolean }).lit).toBe(false);
  });

  it('com WebGL, os baús são sempre o 3D: a pintura some, o hover e o clique seguem no modelo', async () => {
    const calls: string[] = [];
    const Model = defineComponent({
      name: 'ShopChest3D',
      props: { name: { type: String, required: true }, spec: { type: Object, required: true } },
      emits: ['ready', 'unavailable', 'slam', 'closed', 'opened'],
      setup(props, { expose, emit }) {
        const visible = ref(true);
        expose({
          hover: (on: boolean) => {
            calls.push(`hover:${props.name}:${on}`);
            return true;
          },
          open: () => {
            calls.push(`open:${props.name}`);
            return true;
          },
          close: () => calls.push(`close:${props.name}`),
          preview: () => undefined,
          visible,
        });
        onMounted(() => emit('ready'));
        return () => h('canvas', { 'data-chest-model': props.name });
      },
    });
    const w = mount(ShopChests, {
      props: { libraryOpen: false },
      global: { stubs: { ShopChest3D: Model } },
    });
    await nextTick();
    // um modelo por baú, desde a entrada: a placa esconde a pintura e o recorte não aparece
    expect(
      w
        .findAll('[data-chest-model]')
        .map((m) => m.attributes('data-chest-model'))
        .sort(),
    ).toEqual(Object.keys(CHESTS).sort());
    for (const name of Object.keys(CHESTS)) {
      const chest = w.find(`[data-chest=${name}]`);
      expect(chest.classes()).toContain('is-model');
      expect(chest.find('.plate').isVisible()).toBe(true);
    }
    const chest = () => w.find('[data-chest=gold]');
    await w.find('[data-chest-hit=gold]').trigger('mouseenter');
    expect(calls).toEqual(['hover:gold:true']);
    expect(chest().classes()).not.toContain('is-rattling');

    await w.find('[data-chest-hit=gold]').trigger('click');
    expect(calls).toContain('open:gold');
    expect(chest().classes()).not.toContain('is-rattling');
    expect((w.vm as unknown as { model3d: boolean }).model3d).toBe(true);

    await w.find('[data-chest-hit=gold]').trigger('mouseleave');
    expect(calls.at(-1)).toBe('hover:gold:false');

    // a biblioteca fecha: o modelo do baú aberto fecha a tampa
    await w.setProps({ libraryOpen: true });
    await w.setProps({ libraryOpen: false });
    expect(calls.at(-1)).toBe('close:gold');
  });

  it('cada baú tem uma área de clique com o nome do loot', () => {
    const w = mount(ShopChests, { props: { libraryOpen: false } });
    const hits = w.findAll('[data-chest-hit]');
    expect(hits.map((h) => h.attributes('data-chest-hit')).sort()).toEqual(Object.keys(CHESTS).sort());
    for (const h of hits) expect(h.attributes('aria-label')).toMatch(/Baú de loot/);
  });
});

describe('objetos do balcão (componente)', () => {
  beforeEach(() => {
    // o relógio falso também move requestAnimationFrame e performance.now (os laços do livro e das moedas)
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'performance',
      ],
    });
  });

  it('cada objeto toca o seu som e começa a se mexer no clique', async () => {
    const w = mount(ShopProps);

    await w.find('[data-prop-hit=scale]').trigger('click');
    expect(sound('playScaleSound')).toHaveBeenCalledTimes(1);
    expect(w.find('[data-prop=scale]').classes()).toContain('is-moving');

    await w.find('[data-prop-hit=lute]').trigger('click');
    expect(sound('playLuteSound')).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(20);
    await nextTick();
    expect(w.find('[data-prop=lute]').classes()).toContain('is-strummed');
    w.unmount();
  });

  it('as moedas saltam com um tinido para cada uma que cai, e param', async () => {
    const w = mount(ShopProps);
    await w.find('[data-prop-hit=coins]').trigger('click');
    expect(w.find('[data-prop=coins]').classes()).toContain('is-jumping');
    const toss = sound('playCoinTossSound');
    expect(toss).toHaveBeenCalledTimes(1);
    const landTimes = toss.mock.calls[0]![0] as number[];
    expect(landTimes).toHaveLength(COIN_TOSS.coins);
    // no ar, outro clique não joga de novo
    await w.find('[data-prop-hit=coins]').trigger('click');
    expect(toss).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(4000);
    await nextTick();
    expect(w.find('[data-prop=coins]').classes()).not.toContain('is-jumping');
    w.unmount();
  });

  it('a página vira uma vez por clique e termina', async () => {
    const w = mount(ShopProps);
    await w.find('[data-prop-hit=book]').trigger('click');
    expect(sound('playPaperFlipSound')).toHaveBeenCalledTimes(1);
    expect(w.find('[data-prop=book]').classes()).toContain('is-turning');
    await w.find('[data-prop-hit=book]').trigger('click');
    expect(sound('playPaperFlipSound')).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime((BOOK.seconds + BOOK.fade) * 1000 + 100);
    await nextTick();
    expect(w.find('[data-prop=book]').classes()).not.toContain('is-turning');
    await w.find('[data-prop-hit=book]').trigger('click');
    expect(sound('playPaperFlipSound')).toHaveBeenCalledTimes(2);
    w.unmount();
  });

  it('com o mouse em cima o objeto reage, sem som', async () => {
    const w = mount(ShopProps);
    await w.find('[data-prop-hit=coins]').trigger('mouseenter');
    expect(w.find('[data-prop=coins]').classes()).toContain('is-hover');
    await w.find('[data-prop-hit=coins]').trigger('mouseleave');
    expect(w.find('[data-prop=coins]').classes()).not.toContain('is-hover');
    expect(sound('playCoinTossSound')).not.toHaveBeenCalled();
    w.unmount();
  });
});

describe('folha do livro', () => {
  const last = LEAF_STRIPS;
  const near = (a: number[], b: readonly number[]) => {
    expect(a[0]).toBeCloseTo(b[0]!, 6);
    expect(a[1]).toBeCloseTo(b[1]!, 6);
  };

  it('começa deitada na página da direita e termina na da esquerda', () => {
    const start = leafShape((u) => leafAngle(0, u));
    near(start.far[last]!, [BOOK.spineFar[0] + BOOK.right.far[0], BOOK.spineFar[1] + BOOK.right.far[1]]);
    near(start.near[last]!, [
      BOOK.spineNear[0] + BOOK.right.near[0],
      BOOK.spineNear[1] + BOOK.right.near[1],
    ]);
    const end = leafShape((u) => leafAngle(1, u));
    near(end.far[last]!, [BOOK.spineFar[0] + BOOK.left.far[0], BOOK.spineFar[1] + BOOK.left.far[1]]);
    near(end.near[last]!, [
      BOOK.spineNear[0] + BOOK.left.near[0],
      BOOK.spineNear[1] + BOOK.left.near[1],
    ]);
    // presa no lombo o tempo todo
    for (const p of [0.2, 0.5, 0.8]) {
      const mid = leafShape((u) => leafAngle(p, u));
      near(mid.far[0]!, BOOK.spineFar);
      near(mid.near[0]!, BOOK.spineNear);
    }
  });

  it('deitada, segue o arco das páginas pintadas; em pé, fica reta', () => {
    const mid = LEAF_STRIPS / 2;
    const flatRight = leafShape(() => 0);
    const straight = BOOK.spineFar[1] + BOOK.right.far[1] * 0.5;
    expect(flatRight.far[mid]![1]).toBeCloseTo(straight + archAt(BOOK.arch.rightFar, 0.5), 6);
    const flatLeft = leafShape(() => Math.PI);
    const straightLeft = BOOK.spineNear[1] + BOOK.left.near[1] * 0.5;
    expect(flatLeft.near[mid]![1]).toBeCloseTo(straightLeft + archAt(BOOK.arch.leftNear, 0.5), 6);
    const standing = leafShape(() => Math.PI / 2);
    // em pé, a borda é uma reta do lombo à ponta
    const top = standing.far[LEAF_STRIPS]!;
    expect(standing.far[mid]![1]).toBeCloseTo((BOOK.spineFar[1] + top[1]) / 2, 6);
  });

  it('enrola: na subida a borda vai na frente, na descida fica para trás', () => {
    expect(leafAngle(0.25, 1)).toBeGreaterThan(leafAngle(0.25, 0.1));
    expect(leafAngle(0.75, 1)).toBeLessThan(leafAngle(0.75, 0.1));
    // em pé no meio do caminho, a ponta sobe bem acima do lombo
    const mid = leafShape((u) => leafAngle(0.5, u));
    expect(mid.far[last]![1]).toBeLessThan(BOOK.spineFar[1] - 150);
    for (let p = 0; p <= 1; p += 0.05)
      for (let u = 0; u <= 1; u += 0.1) {
        const a = leafAngle(p, u);
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThanOrEqual(Math.PI);
      }
  });

  it('no hover a metade de fora levanta (mais na frente); ao fim, a folha some na pintura', () => {
    expect(leafHoverAngle(0.3, 0, 1)).toBe(0);
    expect(leafHoverAngle(0.3, 1, 1)).toBeGreaterThan(0.25);
    expect(leafHoverAngle(0.3, 1, 1)).toBeLessThan(0.4);
    expect(leafHoverAngle(0.3, 1, 0)).toBeLessThan(leafHoverAngle(0.3, 1, 1));
    // a folha desenhada só aparece onde descolou: deitada, some (sem emenda na página pintada)
    expect(leafReveal(0)).toBe(0);
    expect(leafReveal(0.04)).toBe(0);
    expect(leafReveal(0.2)).toBe(1);
    expect(leafReveal(Math.PI)).toBe(1);
    expect(leafAlpha(BOOK.seconds)).toBe(1);
    expect(leafAlpha(BOOK.seconds + BOOK.fade)).toBe(0);
  });
});

describe('moedas jogadas do monte', () => {
  it('voam, caem no lugar certo da mesa, nunca a atravessam e somem', () => {
    const coins = makeCoinToss(3);
    const end = coinTossSeconds(coins);
    coins.forEach((c, i) => {
      const land = coinLandTimes(coins)[i]!;
      const atLand = coinAt(c, land);
      expect(atLand.x).toBeCloseTo(c.to[0], 3);
      expect(atLand.y).toBeCloseTo(c.to[1], 3);
      expect(coinAt(c, (c.delay + land) / 2).y).toBeLessThan(c.from[1]); // sobe antes de cair
      for (let t = 0; t <= end; t += 0.01) {
        const s = coinAt(c, t);
        expect(s.y).toBeLessThanOrEqual(c.to[1] + 1e-6);
        expect([s.x, s.y, s.tilt, s.roll, s.alpha].every(Number.isFinite)).toBe(true);
      }
      // deitada e parada antes de sumir
      const rest = coinAt(c, land + 0.9);
      expect(rest.tilt).toBe(0);
      expect(coinAt(c, end).alpha).toBeCloseTo(0, 9);
    });
  });

  it('deitada, a moeda é achatada como as pintadas; de pé, quase uma linha', () => {
    const flat = coinLook(0);
    expect(flat.squash).toBeGreaterThan(0.35);
    expect(flat.squash).toBeLessThan(0.45);
    expect(flat.heads).toBe(true);
    expect(flat.rim).toBeGreaterThan(0);
    expect(coinLook(Math.PI / 2 - COIN.view).squash).toBeCloseTo(1, 5);
    expect(coinLook(-COIN.view).squash).toBeLessThan(0.1);
    expect(coinLook(Math.PI).heads).toBe(false);
  });

  it('os brilhos do hover acendem e apagam', () => {
    const values = Array.from({ length: 40 }, (_, i) => glintAt(i * 0.05, 0));
    expect(Math.max(...values)).toBeGreaterThan(0.9);
    expect(Math.min(...values)).toBe(0);
  });
});

describe('luz e fogo da Taverna (decorativos)', () => {
  it('não têm área de clique nem reagem ao mouse', async () => {
    const w = mount(ShopAmbient);
    expect(w.findAll('button')).toHaveLength(0);
    const before = w.html();
    await w.trigger('mouseenter');
    await w.trigger('click');
    expect(w.html()).toBe(before);
  });
});

describe('Biblioteca de loot na Taverna', () => {
  const stubs = {
    'v-dialog': { template: '<div><slot /></div>', props: ['modelValue'] },
    ScrollPanel: { template: '<section><slot /></section>', props: ['title', 'subtitle'] },
  };
  const setPhone = (phone: boolean) => {
    resetPhoneLayout();
    vi.stubGlobal('matchMedia', () => ({
      matches: phone,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  };
  afterEach(() => vi.unstubAllGlobals());

  it('na cena, o baú abre a biblioteca', async () => {
    setPhone(false);
    const w = mount(ShopRoom, { global: { stubs } });
    await flushPromises();
    const library = w.findComponent(LootLibrary);
    expect(library.props('modelValue')).toBe(false);
    w.findComponent(ShopChests).vm.$emit('open-library', 'iron');
    await flushPromises();
    expect(library.props('modelValue')).toBe(true);
    w.unmount();
  });

  it('no celular, a tela tem o botão do baú', async () => {
    setPhone(true);
    const w = mount(ShopRoom, { global: { stubs } });
    await flushPromises();
    expect(w.findComponent(ShopChests).exists()).toBe(false);
    await w.findAll('.shop-link')[1]!.trigger('click');
    expect(w.findComponent(LootLibrary).props('modelValue')).toBe(true);
    w.unmount();
  });
});
