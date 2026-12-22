import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isTired, npcLines, woundOf } from '~/composables/utils/character';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { useSettings } from '~/composables/useSettings';
import type { Puppet } from '~/features/hall/composables/puppet';
import HeroPortraitMedallion from '~/features/hero/components/HeroPortraitMedallion.vue';
import { woundedParams } from '~/features/hero/composables/heroActor';
import { prepareHeroPuppet } from '~/features/hero/composables/heroPuppet';
import { woundLayers } from '~/features/hero/composables/useHeroAvatar';

vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }) }));
enableAutoUnmount(afterEach);

const PUBLIC = resolve(__dirname, '../../public');
const hp = (value: number, status = 'active') => ({ status, hp: value, maxHp: 100 }) as any;

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  useSettings().settings.value = null;
});

describe('ferimento do herói pela Vida', () => {
  it('segue os cortes da barra: abaixo de 50% machucado, abaixo de 25% ferido', () => {
    expect([100, 50, 49, 25, 24, 0].map((v) => woundOf(hp(v)))).toEqual([
      'none',
      'none',
      'bruised',
      'bruised',
      'wounded',
      'wounded',
    ]);
  });

  it('o Modo Gentil para no machucado; pausado, desligado ou sem leitura fica normal', () => {
    expect(woundOf(hp(5), true)).toBe('bruised');
    expect(woundOf(hp(5, 'paused'))).toBe('none');
    expect(woundOf(hp(5, 'disabled'))).toBe('none');
    expect(woundOf(null)).toBe('none');
  });

  it('toda arte existe', () => {
    for (const l of [...woundLayers('bruised', true, 99), ...woundLayers('wounded')]) {
      expect(existsSync(resolve(PUBLIC, `.${l.src}`)), l.src).toBe(true);
    }
  });

  it('no boneco os curativos vão presos à cabeça, por cima do rosto, sem o rosto da pintura', () => {
    const puppet: Puppet = JSON.parse(
      readFileSync(resolve(PUBLIC, 'imagens/hero/puppet/aprendiz/puppet.json'), 'utf-8'),
    );
    const { draw, images } = prepareHeroPuppet(puppet, { wound: 'wounded' });
    expect(draw.at(-1)!.id).toBe('ferimento-ferido');
    expect(draw.at(-1)!.mesh!.bones).toEqual(['cabeca']);
    expect(images['ferimento-ferido']![0]).toBe('../../wounds/ferido.webp');
    expect(images['ferimento-abatido']).toBeUndefined();
  });

  it('só o ferido muda a postura', () => {
    const params = { massa: 0, cansaco: 0.1, animo: 1, foco: 0 };
    expect(woundedParams(params, 'bruised')).toEqual(params);
    expect(woundedParams(params, 'wounded')).toMatchObject({ cansaco: 0.85, animo: 0 });
  });

  it('o medalhão mostra e anuncia o ferimento, e volta ao normal quando a Vida sobe', async () => {
    const { snapshot } = useCharacter();
    snapshot.value = hp(20);
    const w = mount(HeroPortraitMedallion);
    expect(w.html()).toContain('/wounds/ferido.webp');
    expect(w.attributes('aria-label')).toContain('ferido');
    snapshot.value = hp(90);
    await w.vm.$nextTick();
    expect(w.attributes('aria-label')).not.toContain('ferido');
  });

  it('Energia baixa cansa em qualquer visual, mesmo sem ferimento, e só com o jogo ativo', async () => {
    const energy = (value: number, extra = {}) => ({ ...hp(100), energy: value, ...extra });
    expect([40, 39, 0].map((v) => isTired(energy(v)))).toEqual([false, true, true]);
    expect(isTired(energy(10, { status: 'paused' }))).toBe(false);
    expect(isTired(null)).toBe(false);

    const files = (wound: 'none' | 'bruised' | 'wounded', level = 1) =>
      woundLayers(wound, true, level).map((l) => l.src.split('/').at(-1));
    expect(files('none')).toEqual(['abatido.webp']);
    expect(files('bruised')).toEqual(['abatido.webp', 'machucado.webp']);
    expect(files('wounded')).toEqual(['abatido.webp', 'ferido.webp']);
    // o rosto abatido cobre a testa: a coroa do lendário volta por cima dele
    expect(files('none', 99)).toEqual(['abatido.webp', 'coroa.webp']);
    const params = { massa: 0, cansaco: 0.1, animo: 1, foco: 0 };
    expect(woundedParams(params, 'none', true)).toMatchObject({ cansaco: 0.6, animo: 0 });

    const { snapshot } = useCharacter();
    snapshot.value = energy(20) as any;
    const w = mount(HeroPortraitMedallion);
    expect(w.html()).toContain('/wounds/abatido.webp');
    expect(w.attributes('aria-label')).toContain('cansado');
  });

  it('o NPC fala em machucado, não em cansado', () => {
    const lines = npcLines({ ...hp(30), level: 1, xpToNext: 10 }).join(' ');
    expect(lines).toContain('Você está machucado');
  });
});
