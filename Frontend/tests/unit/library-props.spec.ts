import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  LIBRARY_GLOSS,
  LIBRARY_PROPS,
  LIBRARY_SPARKS,
  LIBRARY_SPRITES,
  artSlice,
  boxStyle,
  dotsAlong,
  shapeBox,
  shapeClip,
  spriteUrl,
} from '~/composables/scene/useLibraryProps';
import { LIBRARY_IMAGE } from '~/composables/scene/useLibraryScene';
import LibraryProps from '~/features/projects/components/LibraryProps.vue';

// Baias da estante (x 19,5% a 80,8%, y 22,5% a 54,3% da arte): ali ficam os tomos clicáveis
const BAYS = { left: 0.195, right: 0.808, top: 0.225, bottom: 0.543 };

describe('geometria dos objetos da sala', () => {
  it('mantém todo objeto dentro da arte e longe dos tomos', () => {
    for (const prop of LIBRARY_PROPS) {
      const box = shapeBox(prop.shape);
      expect(box.x, prop.id).toBeGreaterThanOrEqual(0);
      expect(box.y, prop.id).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w, prop.id).toBeLessThanOrEqual(LIBRARY_IMAGE.w);
      expect(box.y + box.h, prop.id).toBeLessThanOrEqual(LIBRARY_IMAGE.h);
      const overBays =
        box.x + box.w > BAYS.left * LIBRARY_IMAGE.w &&
        box.x < BAYS.right * LIBRARY_IMAGE.w &&
        box.y + box.h > BAYS.top * LIBRARY_IMAGE.h &&
        box.y < BAYS.bottom * LIBRARY_IMAGE.h;
      expect(overBays, prop.id).toBe(false);
    }
  });

  it('não repete objetos e só destaca os que existem', () => {
    const ids = LIBRARY_PROPS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [...Object.keys(LIBRARY_SPARKS), ...Object.keys(LIBRARY_GLOSS)]) {
      expect(ids).toContain(id);
    }
  });

  it('converte caixas e contornos em porcentagens', () => {
    expect(boxStyle({ x: 640, y: 360, w: 1280, h: 144 })).toEqual({
      left: '25%',
      top: '25%',
      width: '50%',
      height: '10%',
    });
    const box = shapeBox([
      [10, 20],
      [30, 60],
    ]);
    expect(box).toEqual({ x: 10, y: 20, w: 20, h: 40 });
    expect(
      shapeClip(
        [
          [10, 20],
          [30, 60],
          [20, 40],
        ],
        box,
      ),
    ).toBe('polygon(0% 0%, 100% 100%, 50% 50%)');
  });

  it('copia o trecho certo da arte', () => {
    // caixa encostada no canto de baixo à direita: o recorte fica a 100% / 100%
    const style = artSlice({ x: 1920, y: 1080, w: 640, h: 360 });
    expect(style.backgroundSize).toBe('400% 400%');
    expect(style.backgroundPosition).toBe('100% 100%');
  });

  it('espalha os pingos da rota com o mesmo intervalo, mesmo nas curvas', () => {
    const dots = dotsAlong(
      [
        [0, 0],
        [10, 0],
        [10, 10],
      ],
      4,
    );
    expect(dots).toEqual([
      [0, 0],
      [4, 0],
      [8, 0],
      [10, 2],
      [10, 6],
      [10, 10],
    ]);
  });

  it('tem no disco todos os recortes que o componente usa', () => {
    const { wheel, page, globe, chest, ...herbs } = LIBRARY_SPRITES;
    expect(globe.frames).toBe(96);
    expect(chest.w).toBeGreaterThan(150);
    const names = [
      'globe-spin',
      'chest-open',
      ...Object.values(herbs).flatMap((g) => [g.plate.name, ...g.bundles.map((b) => b.name)]),
      'wheel-plate',
      'wheel-spokes',
      'wheel-top',
      'page-turn',
    ];
    expect(wheel.opening.length).toBeGreaterThan(8);
    expect(page.frames).toBe(16);
    for (const name of names) {
      expect(existsSync(resolve(__dirname, `../../public${spriteUrl(name)}`)), name).toBe(true);
    }
  });
});

describe('LibraryProps', () => {
  it('põe uma área de mouse no formato de cada objeto', () => {
    const wrapper = mount(LibraryProps);
    const props = wrapper.findAll('.prop');
    expect(props.map((p) => p.attributes('data-prop'))).toEqual(LIBRARY_PROPS.map((p) => p.id));
    for (const prop of props) {
      expect(prop.find('.hit').attributes('style')).toContain('clip-path: polygon(');
    }
  });

  it('é só decoração: escondido do leitor de tela e sem nada que receba foco', () => {
    const wrapper = mount(LibraryProps);
    expect(wrapper.attributes('aria-hidden')).toBe('true');
    expect(wrapper.findAll('button, a, input, [tabindex], [role]')).toHaveLength(0);
  });

  it('gira o globo com um clique e para quando a animação acaba', async () => {
    const wrapper = mount(LibraryProps);
    const globe = wrapper.find('[data-prop="globe"]');
    expect(globe.classes()).not.toContain('is-spinning');
    await globe.find('.hit').trigger('click');
    expect(globe.classes()).toContain('is-spinning');
    await globe.find('.globe-spin').trigger('animationend');
    expect(globe.classes()).not.toContain('is-spinning');
  });

  it('abre o baú com um clique, deixa clicar na tampa e fecha com outro', async () => {
    const wrapper = mount(LibraryProps);
    const chest = wrapper.find('[data-prop="chest"]');
    expect(chest.findAll('.hit')).toHaveLength(1);
    await chest.find('.hit').trigger('click');
    expect(chest.classes()).toContain('is-open');
    const hits = chest.findAll('.hit');
    expect(hits).toHaveLength(2);
    await hits.find((h) => h.attributes('style')!.includes('top: -'))!.trigger('click');
    expect(chest.classes()).not.toContain('is-open');
  });

  it('não faz nada ao clicar nos outros objetos', async () => {
    const wrapper = mount(LibraryProps);
    await wrapper.find('[data-prop="map"] .hit').trigger('click');
    expect(wrapper.findAll('.is-open, .is-spinning')).toHaveLength(0);
  });

  it('monta as peças dos movimentos: ervas, roda e página', () => {
    const wrapper = mount(LibraryProps);
    expect(wrapper.findAll('[data-prop="herbs-left"] .bundle')).toHaveLength(2);
    expect(wrapper.findAll('[data-prop="herbs-right"] .bundle')).toHaveLength(3);
    expect(wrapper.find('[data-prop="wheel"] .wheel-spokes').exists()).toBe(true);
    expect(wrapper.find('[data-prop="open-book"] .page-turn').exists()).toBe(true);
  });
});
