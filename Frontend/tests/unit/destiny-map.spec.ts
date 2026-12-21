import { REGION_DESTINY } from '~/features/hero/composables/regionDestiny';
import { existsSync, readFileSync } from 'node:fs';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import CombatStageLab from '~/features/hero/components/CombatStageLab.vue';
import DestinyMap from '~/features/hero/components/DestinyMap.vue';
import {
  FOREST_DESTINY,
  SAMPLE_RUNS,
  SEAL_ORDER,
  type DestinyRun,
} from '~/features/hero/composables/destinyMap';

const show = (run: DestinyRun) => mount(DestinyMap, { props: { run } });

beforeEach(() => {
  vi.useFakeTimers();
  setActivePinia(createPinia());
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, json: async () => ({}) })),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Mapa de Destinos', () => {
  it('acende o caminho tomado e mostra os outros em silhueta, com a pista do roteiro', () => {
    const map = show(SAMPLE_RUNS['Orvalho acorda']!);
    expect(map.find('h3').text()).toBe('Uma cadeira vazia');
    expect(map.findAll('.is-taken').map((p) => p.text())).toEqual([
      'Você guardou as ervas para a luz',
      'Você soltou o goblin',
      'Você poupou Bram',
      'Você foi direto ao sino',
      'Grolm foi entregue à vila',
    ]);
    const others = map.findAll('.destiny-path:not(.is-taken)').map((p) => p.text());
    expect(others).toContain('Um caminho com duas cadeiras acesas.');
    expect(others).toContain('Algo que só a luz encontrava, perto da ponte.');
    expect(others).not.toContain('Você encontrou Nara');
    // sem pista no roteiro, o leitor de tela ainda sabe que existe um caminho ali
    expect(others).toContain('Caminho não tomado');
  });

  it('com Nara, o final tem duas cadeiras e o laço dela aparece', () => {
    const map = show(SAMPLE_RUNS['Duas cadeiras']!);
    expect(map.find('h3').text()).toBe('Duas cadeiras');
    expect(map.findAll('.destiny-bond').map((b) => b.text())).toEqual([
      'Laço com Bram: Inseparável',
      'Laço com Nara: Próximo',
    ]);
  });

  it('quem pulou vê o que Brasa e Bram decidiram, sem pista do que já aconteceu', () => {
    const map = show(SAMPLE_RUNS['Só pulou']!);
    expect(map.findAll('.destiny-note').map((n) => n.text())).toEqual([
      'Brasa seguiu em frente',
      'Brasa roeu a corda',
      'Bram entendeu sozinho e soltou a ponte',
      'A voz se perdeu no escuro',
    ]);
    expect(map.text()).not.toContain('Um caminho em que Bram soltava a ponte.');
  });

  it('cada marca tem um selo, na mesma ordem do script que monta a folha', () => {
    const inMap = FOREST_DESTINY.flatMap((step) => step.paths.map((path) => path.mark));
    expect([...inMap].sort()).toEqual([...SEAL_ORDER].sort());
    const script = readFileSync('../scripts/action-sprites/destiny_seals.py', 'utf8');
    expect([...script.matchAll(/^ {4}"([a-z-]+)": \((?:FOREST|EXTRA)/gm)].map((m) => m[1])).toEqual([
      ...SEAL_ORDER,
    ]);
    for (const name of ['selos', 'lacos'])
      expect(existsSync(`public/sprites/map/${name}.webp`), name).toBe(true);
  });

  it('no /hero-lab dá para trocar de campanha de mentira', async () => {
    const lab = mount(CombatStageLab);
    const press = (name: string) =>
      lab
        .findAll('button')
        .find((b) => b.text() === name)!
        .trigger('click');
    await press('Mapa de Destinos');
    expect(lab.findAll('button').some((b) => b.text() === 'Golpe')).toBe(false);
    await press('O sino mudo');
    expect(lab.findComponent(DestinyMap).text()).toContain('Grolm fugiu com o badalo');
    lab.unmount();
  });
});

describe('Mapa de Destinos das outras regiões', () => {
  it.each(Object.entries(REGION_DESTINY).filter(([region]) => region !== 'salao'))(
    '%s: cada marca tem o seu selo no disco',
    (_, steps) => {
      for (const { paths } of steps)
        for (const { mark } of paths)
          expect(existsSync(`public/sprites/regions/selos/${mark}.webp`), mark).toBe(true);
    },
  );
});
