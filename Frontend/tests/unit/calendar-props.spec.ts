import { beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { mount } from '@vue/test-utils';
import { defineComponent, h, onMounted } from 'vue';
import { SPIN } from '~/features/calendar/composables/useArmillary';
import CalendarProps from '~/features/calendar/components/CalendarProps.vue';
import sprites from '~/features/calendar/data/calendar-sprites.json';
import {
  CALENDAR_IMAGE,
  CALENDAR_RECTS,
  artBoxStyle,
  artCqw,
  calendarSpriteUrl,
} from '~/features/calendar/composables/useCalendarScene';

const sounds = vi.hoisted(() => ({ playHourglassFlipSound: vi.fn(), playSphereSpinSound: vi.fn() }));
vi.mock('~/composables/audio/useGuildAudio', () => ({ useGuildAudio: () => sounds }));

type Box = { x: number; y: number; w: number; h: number };
const px = (r: Box): Box => ({
  x: r.x * CALENDAR_IMAGE.w,
  y: r.y * CALENDAR_IMAGE.h,
  w: r.w * CALENDAR_IMAGE.w,
  h: r.h * CALENDAR_IMAGE.h,
});
const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const objects: Record<string, Box> = {
  window: sprites.window,
  hourglass: sprites.hourglassPlate,
  sphere: sprites.sphere,
  'banner-left': sprites.banners.left.plate,
  'banner-right': sprites.banners.right.plate,
};

beforeEach(() => {
  vi.clearAllMocks();
  // o jsdom não tem WebGL: o contexto vem nulo, como num navegador sem aceleração
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

describe('geometria dos objetos animados', () => {
  it('cada objeto cabe na arte', () => {
    for (const [name, box] of Object.entries(objects)) {
      expect(box.x, name).toBeGreaterThanOrEqual(0);
      expect(box.y, name).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w, name).toBeLessThanOrEqual(CALENDAR_IMAGE.w);
      expect(box.y + box.h, name).toBeLessThanOrEqual(CALENDAR_IMAGE.h);
    }
  });

  it('nenhum objeto invade o pergaminho do quadro, a agenda, a placa ou a barra', () => {
    for (const [name, box] of Object.entries(objects)) {
      for (const key of ['parchment', 'agenda', 'bar'] as const) {
        expect(overlap(box, px(CALENDAR_RECTS[key])), `${name} x ${key}`).toBe(false);
      }
    }
    // os estandartes ladeiam a placa pendurada, sem encostar nela
    const sign = px(CALENDAR_RECTS.sign);
    expect(overlap(sprites.banners.left.plate, sign)).toBe(false);
    expect(overlap(sprites.banners.right.plate, sign)).toBe(false);
  });

  it('o vidro da ampulheta e o círculo da esfera ficam dentro dos próprios recortes', () => {
    const hg = sprites.hourglass;
    for (const [x, y] of hg.glass) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(hg.w);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(hg.h);
    }
    expect(hg.glassTop).toBeLessThan(hg.neckY);
    expect(hg.neckY).toBeLessThan(hg.glassBottom);
    const [cx, cy, r] = sprites.sphere.circle as [number, number, number];
    expect(cx - r).toBeGreaterThanOrEqual(0);
    expect(cx + r).toBeLessThanOrEqual(sprites.sphere.w);
    expect(cy - r).toBeGreaterThanOrEqual(0);
  });

  it('tem no disco todos os recortes usados', () => {
    const names = [
      'window-sky',
      'hourglass',
      'hourglass-plate',
      'hourglass-empty',
      'sphere-brass',
      'sphere-plate',
      ...['left', 'right'].flatMap((side) => [`banner-${side}`, `banner-${side}-plate`]),
    ];
    for (const name of names) {
      expect(existsSync(resolve(process.cwd(), `public${calendarSpriteUrl(name)}`)), name).toBe(true);
    }
  });

  it('converte caixas da arte em porcentagens do palco e em cqw', () => {
    expect(artBoxStyle({ x: 1920, y: 0, w: 384, h: CALENDAR_IMAGE.h / 2 })).toEqual({
      left: '50%',
      top: '0%',
      width: '10%',
      height: '50%',
    });
    expect(artCqw(384)).toBe('10cqw');
  });
});

describe('CalendarProps', () => {
  const make = () => mount(CalendarProps);

  it('monta a janela viva, os dois estandartes em faixas, a ampulheta e a esfera', () => {
    const wrapper = make();

    expect(wrapper.find('.window').exists()).toBe(true);
    expect(wrapper.findAll('.star')).toHaveLength(16);
    expect(wrapper.find('.bird').exists()).toBe(true);
    expect(wrapper.findAll('.banner')).toHaveLength(2);
    expect(wrapper.findAll('.banner .strip')).toHaveLength(20);
    expect(wrapper.find('.hourglass .hg-sprite.clean').exists()).toBe(true);
    expect(wrapper.find('.sphere .shine').exists()).toBe(true);
  });

  it('é só enfeite: escondido do leitor de tela, sem foco, e só a ampulheta e a esfera recebem o mouse', () => {
    const wrapper = make();

    expect(wrapper.attributes('aria-hidden')).toBe('true');
    expect(wrapper.findAll('button, a, input, [tabindex], [role]')).toHaveLength(0);
    expect(wrapper.findAll('.hit')).toHaveLength(2);
    expect(wrapper.find('[data-prop="hourglass"] .hit').exists()).toBe(true);
    expect(wrapper.find('[data-prop="sphere"] .hit').exists()).toBe(true);
    expect(wrapper.find('.banner .hit').exists()).toBe(false);
  });

  it('o estandarte balança mais embaixo do que em cima', () => {
    const wrapper = make();
    const amps = wrapper
      .findAll('[data-prop="banner-left"] .strip')
      .map((strip) => parseFloat(strip.attributes('style')!.match(/--amp:\s*([\d.]+)cqw/)![1]!));

    expect(amps).toHaveLength(10);
    expect(amps[0]!).toBeLessThan(amps[9]!);
    expect([...amps].sort((a, b) => a - b)).toEqual(amps);
  });

  it('sem WebGL, um clique só faz o brilho correr pelo latão, uma vez por vez', async () => {
    vi.useFakeTimers();
    const wrapper = make();
    const hit = wrapper.find('[data-prop="sphere"] .hit');

    await hit.trigger('click');
    await hit.trigger('click');
    expect(wrapper.find('.sphere').classes()).toContain('is-spinning');
    expect(wrapper.find('.sphere').classes()).not.toContain('is-3d');
    expect(sounds.playSphereSpinSound).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(SPIN.seconds * 1000 + 50);
    expect(wrapper.find('.sphere').classes()).not.toContain('is-spinning');
    vi.useRealTimers();
  });

  it('com o modelo 3D pronto, a parede limpa fica e o clique gira até o fim', async () => {
    const spin = vi.fn(() => true);
    const hover = vi.fn();
    const Fake = defineComponent({
      emits: ['ready', 'end', 'unavailable'],
      setup(_, { expose, emit }) {
        expose({ spin, hover });
        onMounted(() => emit('ready'));
        return () => h('canvas');
      },
    });
    const wrapper = mount(CalendarProps, { global: { stubs: { CalendarSphere: Fake } } });
    const hit = wrapper.find('[data-prop="sphere"] .hit');

    // o mouse em cima faz a esfera girar devagar; ao sair, ela perde velocidade
    await hit.trigger('mouseenter');
    await hit.trigger('mouseleave');
    expect(hover.mock.calls).toEqual([[true], [false]]);

    // o 3D substitui a pintura desde o começo
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.sphere').classes()).toContain('is-3d');
    await hit.trigger('click');
    await hit.trigger('click'); // girando: o segundo clique não faz nada
    expect(spin).toHaveBeenCalledTimes(1);
    expect(sounds.playSphereSpinSound).toHaveBeenCalledTimes(1);
    expect(wrapper.find('.sphere').classes()).toContain('is-spinning');

    wrapper.findComponent(Fake).vm.$emit('end');
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.sphere').classes()).not.toContain('is-spinning');
    expect(wrapper.find('.sphere').classes()).toContain('is-3d');
  });
});
