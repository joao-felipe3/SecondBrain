import { existsSync, readFileSync } from 'node:fs';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import CombatStageLab from '~/features/hero/components/CombatStageLab.vue';
import SceneFamiliar from '~/features/hero/components/SceneFamiliar.vue';
import { FAMILIARS, HATS, STORY_PEOPLE } from '~/features/hero/composables/storyPeople';

interface Manifest {
  gear?: Record<string, string>;
  anchor: { x: number; y: number };
  actions: Record<string, { sheet: string; frames: number; loop: boolean }>;
}
const read = (url: string) => JSON.parse(readFileSync(`public${url}`, 'utf8')) as Manifest;

beforeEach(() => {
  setActivePinia(createPinia());
  vi.useFakeTimers();
  // só os manifestos existem; o combate do servidor, não
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const ok = url.startsWith('/sprites/') && existsSync(`public${url}`);
      return { ok, json: async () => (ok ? read(url) : {}) };
    }),
  );
});
afterEach(() => vi.useRealTimers());

async function openLab() {
  const lab = mount(CombatStageLab);
  await vi.advanceTimersByTimeAsync(700);
  await press(lab, 'PixelLab (prova)');
  return lab;
}
async function press(lab: VueWrapper, name: string) {
  await lab
    .findAll('button')
    .find((b) => b.text() === name)!
    .trigger('click');
  await flushPromises();
}
const urls = (lab: VueWrapper) =>
  lab.findAllComponents(ActionSpritePlayer).map((p) => p.props('manifestUrl'));
const pet = (lab: VueWrapper) =>
  lab.findComponent(SceneFamiliar).findComponent(ActionSpritePlayer).props('action');

describe('Personagens, familiares e chapéus no /hero-lab', () => {
  it('todas as folhas existem, com as mesmas ações em cada conjunto', () => {
    for (const id of Object.keys(STORY_PEOPLE)) {
      const { actions } = read(`/sprites/people/${id}/manifest.json`);
      expect(Object.keys(actions)).toEqual(['idle', 'gesture']);
      for (const { sheet } of Object.values(actions)) expect(existsSync(`public${sheet}`)).toBe(true);
      expect(existsSync(`public/sprites/people/${id}/portrait.webp`)).toBe(true);
    }
    for (const id of Object.keys(FAMILIARS)) {
      const { actions } = read(`/sprites/familiars/${id}/manifest.json`);
      expect(Object.keys(actions)).toEqual(['idle', 'run', 'victory']);
      for (const { sheet } of Object.values(actions)) expect(existsSync(`public${sheet}`)).toBe(true);
    }
  });

  it.each(['aprendiz-pl', 'escudeiro-pl'])('o chapéu acompanha o %s quadro a quadro', (hero) => {
    const body = read(`/sprites/hero/pecas/cabelo-baixo/${hero}/manifest.json`);
    const dressed = read(`/sprites/hero/${hero}/manifest.json`);
    expect(body.anchor).toEqual(dressed.anchor);
    for (const hat of Object.keys(HATS)) {
      const layer = read(body.gear![`cabeca-${hat}`]!);
      for (const [action, spec] of Object.entries(dressed.actions)) {
        expect(body.actions[action]!.frames).toBe(spec.frames);
        expect(layer.actions[action]!.frames).toBe(spec.frames);
        expect(existsSync(`public${layer.actions[action]!.sheet}`)).toBe(true);
      }
    }
  });

  it('o chapéu entra por cima do herói e sai sem deixar rastro', async () => {
    const lab = await openLab();
    await press(lab, 'Chapéu com pena');
    expect(urls(lab)[0]).toBe('/sprites/hero/pecas/cabelo-baixo/aprendiz-pl/manifest.json');
    expect(lab.find('.gear-layer').attributes('data-layer')).toBe('cabeca-chapeu-pena');

    await press(lab, 'Escudeiro');
    expect(urls(lab)[0]).toBe('/sprites/hero/pecas/cabelo-baixo/escudeiro-pl/manifest.json');

    // o herói atual não tem chapéu desenhado
    await press(lab, 'Herói atual');
    expect(urls(lab)[0]).toBe('/sprites/hero/aprendiz-px/manifest.json');
    await press(lab, 'Chapéu de explorador');
    expect(urls(lab)[0]).toBe('/sprites/hero/pecas/cabelo-baixo/aprendiz-pl/manifest.json');
    await press(lab, 'Sem chapéu');
    expect(urls(lab)[0]).toBe('/sprites/hero/aprendiz-pl/manifest.json');
    expect(lab.find('.gear-layer').exists()).toBe(false);
    lab.unmount();
  });

  it('o familiar chega andando, espera e comemora a vitória uma vez', async () => {
    const lab = await openLab();
    expect(lab.findComponent(SceneFamiliar).exists()).toBe(false);
    await press(lab, 'Sapinho');
    expect(urls(lab).at(-1)).toBe('/sprites/familiars/sapinho/manifest.json');
    expect(pet(lab)).toBe('run');
    await vi.advanceTimersByTimeAsync(1700);
    expect(pet(lab)).toBe('idle');

    await press(lab, 'Derrota');
    expect(pet(lab)).toBe('victory');
    await vi.advanceTimersByTimeAsync(1400);
    expect(pet(lab)).toBe('idle');

    await press(lab, 'Sem familiar');
    expect(lab.findComponent(SceneFamiliar).exists()).toBe(false);
    lab.unmount();
  });

  it('na pausa o familiar fica junto do fogo, com o herói', async () => {
    const lab = await openLab();
    await press(lab, 'Gato');
    await press(lab, 'Acampamento da pausa');
    await vi.advanceTimersByTimeAsync(1700);
    expect(urls(lab)).toEqual([
      '/sprites/hero/aprendiz-pl/manifest.json',
      '/sprites/familiars/gato/manifest.json',
    ]);
    expect(lab.findAllComponents(ActionSpritePlayer)[1]!.props('flip')).toBe(true);
    lab.unmount();
  });

  it.each(Object.entries(STORY_PEOPLE))(
    '%s aparece na sua cena, sem monstro, com fala e gesto',
    async (id, person) => {
      const lab = await openLab();
      await press(lab, person.name);
      expect(lab.find('.pixel-arena').attributes('style')).toContain(`${person.scene}.webp`);
      expect(urls(lab)).toEqual([
        '/sprites/hero/aprendiz-pl/manifest.json',
        `/sprites/people/${id}/manifest.json`,
      ]);
      expect(lab.find('.story-talk').text()).toContain(person.line);
      expect(lab.find('.story-talk img').attributes('src')).toBe(`/sprites/people/${id}/portrait.webp`);

      const visitor = lab.findAllComponents(ActionSpritePlayer)[1]!;
      expect(visitor.props('action')).toBe('idle');
      await vi.advanceTimersByTimeAsync(1000);
      expect(visitor.props('action')).toBe('gesture');
      expect(visitor.props('flip')).toBe('turns' in person);
      await vi.advanceTimersByTimeAsync(1700);
      expect(visitor.props('action')).toBe('idle');
      expect(visitor.props('flip')).toBe(false);

      await press(lab, 'Goblin da Distração');
      expect(lab.find('.story-talk').exists()).toBe(false);
      expect(urls(lab)[1]).toBe('/sprites/monsters/goblin-pl/manifest.json');
      lab.unmount();
    },
  );
});
