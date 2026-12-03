import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import MuralProps from '~/features/tasks/components/page/MuralProps.vue';
import MuralFlames from '~/features/tasks/components/page/MuralFlames.vue';
import {
  MURAL_SPRITES,
  TORCH_SHAPES,
  litTorches,
  muralSpriteUrl,
} from '~/features/tasks/composables/useMuralProps';
import { shapeBox, type LibraryPoint } from '~/composables/scene/useLibraryProps';
import {
  BOARD_COLUMNS,
  BOARD_RECTS,
  SCENE_PAPER_BLEED,
  tasksStageRect,
} from '~/features/tasks/composables/useTasksScene';

const sounds = {
  playSwordDrawSound: vi.fn(),
  playTorchOutSound: vi.fn(),
  playTorchLightSound: vi.fn(),
};
vi.mock('~/composables/audio/useGuildAudio', () => ({ useGuildAudio: () => sounds }));

beforeEach(() => vi.clearAllMocks());

const make = (torches = litTorches(), disabled = false) =>
  mount(MuralProps, { props: { torches, disabled } });

describe('geometria dos objetos do mural', () => {
  const shapes: LibraryPoint[][] = [
    ...Object.values(TORCH_SHAPES),
    ...(MURAL_SPRITES.swords.map((s) => s.outline) as LibraryPoint[][]),
    MURAL_SPRITES.shield.outline as LibraryPoint[],
  ];

  it('nenhuma área de mouse chega aonde as folhas ficam', () => {
    const first = tasksStageRect(BOARD_RECTS[BOARD_COLUMNS[0]!].panel);
    const last = tasksStageRect(BOARD_RECTS[BOARD_COLUMNS[2]!].panel);
    const from = first.x - SCENE_PAPER_BLEED;
    const to = last.x + last.w + SCENE_PAPER_BLEED;
    for (const shape of shapes) {
      const r = tasksStageRect(shapeBox(shape));
      expect(r.x + r.w <= from || r.x >= to).toBe(true);
      // e aparece na tela
      expect(r.x + r.w).toBeGreaterThan(0);
      expect(r.x).toBeLessThan(1);
      expect(r.y).toBeLessThan(1);
    }
  });

  it('não recorta os objetos na borda do palco, que a pintura ultrapassa', () => {
    const [first] = MURAL_SPRITES.swords;
    // a primeira espada começa fora do palco 16:9 (aparece em janelas mais largas que isso)
    expect(tasksStageRect(first!.sword).x).toBeLessThan(0);
    const component = readFileSync(
      resolve(process.cwd(), 'features/tasks/components/page/MuralProps.vue'),
      'utf-8',
    );
    // a regra do contêiner (não a de `.mural-props` combinada com outro seletor)
    const rule = /^\.mural-props \{[^}]*\}/m.exec(component)?.[0];
    expect(rule).toContain('pointer-events: none');
    expect(rule).not.toContain('overflow');
  });

  it('tem no disco todos os recortes usados', () => {
    const names = [
      'shield',
      'shield-plate',
      'shield-shadow',
      'torch-left-out',
      'torch-right-out',
      'torch-back-out',
      ...[1, 2, 3].flatMap((n) => ['', '-plate', '-shadow', '-wall'].map((part) => `sword-${n}${part}`)),
    ];
    for (const name of names) {
      expect(existsSync(resolve(process.cwd(), `public${muralSpriteUrl(name)}`)), name).toBe(true);
    }
    expect(existsSync(resolve(process.cwd(), 'public/vfx/sword-draw.wav'))).toBe(true);
  });
});

describe('MuralProps', () => {
  it('é só enfeite: sem foco; mão apenas nas tochas e espadas', () => {
    const wrapper = make();
    expect(wrapper.attributes('aria-hidden')).toBe('true');
    expect(wrapper.findAll('button, a, input, [tabindex], [role]')).toHaveLength(0);
    expect(wrapper.findAll('.hit')).toHaveLength(7);
    expect(wrapper.findAll('.hit.is-clickable')).toHaveLength(6);
    expect(wrapper.find('[data-prop="shield"] .is-clickable').exists()).toBe(false);
  });

  it('avisa o mouse e o clique na tocha, com o som de apagar ou de acender', async () => {
    const torches = litTorches();
    const wrapper = make(torches);
    const hit = wrapper.find('[data-prop="torch-left"] .hit');
    await hit.trigger('mouseenter');
    await hit.trigger('click');
    expect(wrapper.emitted('torch-hover')![0]).toEqual(['left', true]);
    expect(wrapper.emitted('torch-toggle')![0]).toEqual(['left']);
    expect(sounds.playTorchOutSound).toHaveBeenCalledTimes(1);

    await wrapper.setProps({ torches: { ...torches, left: { out: true, hover: false } } });
    expect(wrapper.find('[data-prop="torch-left"]').classes()).toContain('is-out');
    await hit.trigger('click');
    expect(sounds.playTorchLightSound).toHaveBeenCalledTimes(1);
  });

  it('apaga a tocha pequena do fundo sem mexer nas grandes', async () => {
    const torches = litTorches();
    torches.back.out = true;
    const wrapper = make(torches);
    const back = wrapper.find('[data-prop="torch-back"]');
    expect(back.classes()).toEqual(expect.arrayContaining(['is-out', 'is-small']));
    expect(wrapper.find('[data-prop="torch-right"]').classes()).not.toContain('is-out');
    await back.find('.hit').trigger('click');
    expect(wrapper.emitted('torch-toggle')![0]).toEqual(['back']);
    // desenhada depois da grande, para a parede apagada dela ficar por cima
    const order = wrapper.findAll('.torch').map((t) => t.attributes('data-prop'));
    expect(order).toEqual(['torch-left', 'torch-right', 'torch-back']);

    const flames = mount(MuralFlames, { props: { torches } }).findAll('.flame.is-out');
    expect(flames).toHaveLength(1);
  });

  it('ergue a espada clicada uma vez por vez e a devolve ao fim da animação', async () => {
    const wrapper = make();
    const sword = wrapper.find('[data-prop="sword-2"]');
    await sword.find('.hit').trigger('click');
    await sword.find('.hit').trigger('click');
    expect(sword.classes()).toContain('is-lifted');
    expect(sounds.playSwordDrawSound).toHaveBeenCalledTimes(1);
    // a sombra sobe junto com a lâmina
    expect(sword.find('.shadow-wall .sword-shadow').exists()).toBe(true);
    await sword.find('.sword-blade').trigger('animationend');
    expect(sword.classes()).not.toContain('is-lifted');
  });

  it('desliga as áreas de mouse com uma folha aberta', () => {
    expect(make(litTorches(), true).classes()).toContain('is-disabled');
  });
});

describe('MuralFlames com tochas controladas', () => {
  it('apaga só a tocha clicada e aviva a que está sob o mouse', () => {
    const torches = litTorches();
    torches.left.out = true;
    torches.right.hover = true;
    const flames = mount(MuralFlames, { props: { torches } }).findAll('.flame');
    expect(flames[0]!.classes()).toContain('is-out');
    expect(flames[1]!.classes()).toContain('is-stirred');
    for (const other of flames.slice(2)) {
      expect(other.classes()).not.toContain('is-out');
      expect(other.classes()).not.toContain('is-stirred');
    }
  });
});
