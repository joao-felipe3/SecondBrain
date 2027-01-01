import { existsSync, readFileSync } from 'node:fs';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import ActionSpritePlayer from '~/features/hero/components/ActionSpritePlayer.vue';
import CombatStageLab from '~/features/hero/components/CombatStageLab.vue';
import aprendiz from '~/public/sprites/hero/aprendiz-px/manifest.json';
import { useCombatStore } from '~/stores/combat';
import escudeiro from '~/public/sprites/hero/escudeiro-pl/manifest.json';
import heroi from '~/public/sprites/hero/aprendiz-pl/manifest.json';
import goblin from '~/public/sprites/monsters/goblin-pl/manifest.json';
import golem from '~/public/sprites/monsters/golem-pl/manifest.json';
import grolm from '~/public/sprites/monsters/grolm-px/manifest.json';
import armadura from '~/public/sprites/monsters/armadura-pl/manifest.json';
import escriba from '~/public/sprites/monsters/escriba-pl/manifest.json';
import dorn from '~/public/sprites/monsters/dorn-pl/manifest.json';
import fogo from '~/public/sprites/monsters/fogo-pl/manifest.json';
import livro from '~/public/sprites/monsters/livro-pl/manifest.json';
import morga from '~/public/sprites/monsters/morga-pl/manifest.json';
import sapo from '~/public/sprites/monsters/sapo-pl/manifest.json';
import kobold from '~/public/sprites/monsters/kobold-pl/manifest.json';
import knight from '~/public/sprites/monsters/knight-pl/manifest.json';
import slime from '~/public/sprites/monsters/slime-pl/manifest.json';

beforeEach(() => {
  setActivePinia(createPinia());
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, json: async () => ({}) })),
  );
});

afterEach(() => vi.useRealTimers());

describe('Prova do PixelLab no /hero-lab', () => {
  it('o botão troca a masmorra pela floresta, com o herói contra o Grolm', async () => {
    const lab = mount(CombatStageLab);
    await flushPromises();
    expect(lab.html()).not.toContain('trilha-px.webp');

    for (const name of ['PixelLab (prova)', 'Grolm, o chefe goblin']) {
      await lab
        .findAll('button')
        .find((b) => b.text() === name)!
        .trigger('click');
      await flushPromises();
    }

    expect(lab.find('.pixel-arena').attributes('style')).toContain('trilha-px.webp');
    const sheets = lab.findAllComponents(ActionSpritePlayer).map((p) => p.props('manifestUrl'));
    expect(sheets).toEqual([
      '/sprites/hero/aprendiz-pl/manifest.json',
      '/sprites/monsters/grolm-px/manifest.json',
    ]);

    const squire = lab.findAll('button').find((b) => b.text() === 'Escudeiro');
    await squire!.trigger('click');
    expect(lab.findComponent(ActionSpritePlayer).props('manifestUrl')).toBe(
      '/sprites/hero/escudeiro-pl/manifest.json',
    );

    const before = lab.findAll('button').find((b) => b.text() === 'Herói atual');
    await before!.trigger('click');
    expect(lab.findComponent(ActionSpritePlayer).props('manifestUrl')).toBe(
      '/sprites/hero/aprendiz-px/manifest.json',
    );

    for (const [name, file] of [
      ['Acampamento goblin', 'acampamento-px.webp'],
      ['Minas', 'minas-px.webp'],
      ['Forja do Dorn', 'forja-px.webp'],
      ['Pântano', 'pantano-px.webp'],
      ['Casa da Morga', 'bruxa-px.webp'],
      ['Ruínas', 'patio-px.webp'],
      ['Biblioteca', 'biblioteca-px.webp'],
      ['Estrada na névoa', 'estrada-px.webp'],
      ['Salão Vazio', 'salao-px.webp'],
      ['Árvore dos Nomes', 'arvore-px.webp'],
      ['Vila de Orvalho', 'orvalho-px.webp'],
      ['Orvalho sem badalo', 'orvalho-mudo-px.webp'],
      ['Ponte', 'ponte-px.webp'],
      ['Ponte caída', 'ponte-caida-px.webp'],
    ]) {
      const scene = lab.findAll('button').find((b) => b.text() === name);
      await scene!.trigger('click');
      expect(lab.find('.pixel-arena').attributes('style')).toContain(file);
    }
    lab.unmount();
  });

  it('o herói novo tem as mesmas ações do atual, em todas as roupas', () => {
    for (const outfit of [heroi, escudeiro]) {
      expect(Object.keys(outfit.actions)).toEqual(Object.keys(aprendiz.actions));
      // trocar de roupa não pode mudar o tamanho nem o chão do herói
      expect(Math.abs(outfit.anchor.height - heroi.anchor.height)).toBeLessThanOrEqual(2);
      expect(outfit.anchor.y).toBe(heroi.anchor.y);
    }
  });

  it.each([
    ['Grolm, o chefe goblin', 'grolm-px'],
    ['Goblin da Distração', 'goblin-pl'],
    ['Slime da Procrastinação', 'slime-pl'],
    ['Golem de Prazo', 'golem-pl'],
    ['Chefe da Onda', 'knight-pl'],
    ['Kobold do Retoque', 'kobold-pl'],
    ['Dorn, o Capataz de Ferro', 'dorn-pl'],
    ['Sapo Lanceiro', 'sapo-pl'],
    ['Fogo-fátuo', 'fogo-pl'],
    ['Morga, a Bruxa do Lodo', 'morga-pl'],
    ['Armadura Oca', 'armadura-pl'],
    ['Livro Faminto', 'livro-pl'],
    ['O Escriba Sem Rosto', 'escriba-pl'],
  ])('%s vai andando até o herói, ataca e volta de costas', async (name, sheet) => {
    vi.useFakeTimers();
    const lab = mount(CombatStageLab);
    await vi.advanceTimersByTimeAsync(700);
    const press = (name: string) =>
      lab
        .findAll('button')
        .find((b) => b.text() === name)!
        .trigger('click');
    await press('PixelLab (prova)');
    await press(name);
    await press('INTERRUPTED');
    const seen: string[] = [];
    for (let ms = 0; ms < 7000; ms += 100) {
      await vi.advanceTimersByTimeAsync(100);
      const action = lab.findAllComponents(ActionSpritePlayer)[1]!.props('action')!;
      if (seen.at(-1) !== action) seen.push(action);
    }
    expect(lab.findAllComponents(ActionSpritePlayer)[1]!.props('manifestUrl')).toContain(sheet);
    // só a primeira rodada: o goblin é mais rápido e já começa a seguinte
    expect(seen.slice(0, 5)).toEqual(['idle', 'run', 'attack', 'flee', 'idle']);
    lab.unmount();
  });

  it('o Eco da Névoa troca a folha de todos os monstros, menos a do Cavaleiro', async () => {
    const lab = mount(CombatStageLab);
    await flushPromises();
    const press = async (name: string) => {
      await lab
        .findAll('button')
        .find((b) => b.text() === name)!
        .trigger('click');
      await flushPromises();
      return lab.findAllComponents(ActionSpritePlayer)[1]?.props('manifestUrl') as string;
    };
    await press('PixelLab (prova)');
    await press('Eco da Névoa');
    for (const [name, sheet] of [
      ['Grolm, o chefe goblin', 'grolm'],
      ['Goblin da Distração', 'goblin'],
      ['Slime da Procrastinação', 'slime'],
      ['Golem de Prazo', 'golem'],
      ['Kobold do Retoque', 'kobold'],
      ['Dorn, o Capataz de Ferro', 'dorn'],
      ['Sapo Lanceiro', 'sapo'],
      ['Fogo-fátuo', 'fogo'],
      ['Morga, a Bruxa do Lodo', 'morga'],
      ['Armadura Oca', 'armadura'],
      ['Livro Faminto', 'livro'],
      ['O Escriba Sem Rosto', 'escriba'],
    ] as const) {
      const url = await press(name);
      expect(url).toBe(`/sprites/monsters/${sheet}-eco/manifest.json`);
      const { actions } = JSON.parse(readFileSync(`public${url}`, 'utf8')) as typeof goblin;
      for (const action of Object.values(actions))
        expect(existsSync(`public${action.sheet}`)).toBe(true);
    }
    expect(await press('Chefe da Onda')).toBe('/sprites/monsters/knight-pl/manifest.json');
    lab.unmount();
  });

  it('no acampamento da pausa só há o herói, parado, mesmo com a luta correndo', async () => {
    const lab = mount(CombatStageLab);
    await flushPromises();
    for (const name of [
      'PixelLab (prova)',
      'Acampamento da pausa',
      'CHARGING',
      'Golpe',
      'INTERRUPTED',
    ]) {
      await lab
        .findAll('button')
        .find((b) => b.text() === name)!
        .trigger('click');
      await flushPromises();
    }
    expect(lab.find('.pixel-arena').attributes('style')).toContain('pausa-px.webp');
    const players = lab.findAllComponents(ActionSpritePlayer);
    expect(players).toHaveLength(1);
    expect(players[0]!.props('action')).toBe('idle');
    expect(lab.find('.pixel-fx').exists()).toBe(false);
    lab.unmount();
  });

  it('derrotado, o monstro cai e fica no chão', async () => {
    const lab = mount(CombatStageLab);
    await flushPromises();
    for (const name of ['PixelLab (prova)', 'Derrota']) {
      await lab
        .findAll('button')
        .find((b) => b.text() === name)!
        .trigger('click');
      await flushPromises();
    }
    expect(lab.findAllComponents(ActionSpritePlayer)[1]!.props('action')).toBe('defeat');
    for (const monster of [
      grolm,
      goblin,
      slime,
      golem,
      knight,
      kobold,
      dorn,
      sapo,
      fogo,
      morga,
      armadura,
      livro,
      escriba,
    ])
      expect(monster.actions.defeat.loop).toBe(false);
    lab.unmount();
  });

  it('sair da bancada antes da hora não deixa o combate de mentira no app', async () => {
    vi.useFakeTimers();
    const lab = mount(CombatStageLab);
    lab.unmount();
    await vi.advanceTimersByTimeAsync(1000);
    expect(useCombatStore().entity).toBeNull();
  });
});
