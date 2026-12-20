import { existsSync } from 'node:fs';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import CampaignMap from '~/features/hero/components/CampaignMap.vue';
import CombatStageLab from '~/features/hero/components/CombatStageLab.vue';
import { REGIONS, ROUTE } from '~/features/hero/composables/campaignRoute';

const heroAt = (map: ReturnType<typeof mount>) => {
  const style = (map.find('.campaign-hero').element as HTMLElement).style;
  return [Number(style.getPropertyValue('--x')), Number(style.getPropertyValue('--y'))];
};
const stopOf = (region: number) => REGIONS[region]!.path.at(-1)!;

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

describe('Mapa da campanha', () => {
  it('abre só até a região atual, e o resto fica na névoa', () => {
    const map = mount(CampaignMap, { props: { region: 2 } });
    expect(map.findAll('.campaign-mark').map((m) => m.classes('is-open'))).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(map.findAll('.campaign-fog').map((f) => f.classes('is-clear'))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(heroAt(map)).toEqual(stopOf(2));
    expect(map.find('.campaign-map').attributes('aria-label')).toBe(
      'Mapa da campanha: você está em Pântano. Regiões abertas: Floresta, Minas, Pântano.',
    );
    map.unmount();
  });

  it('o herói anda pela trilha até a região nova, deixando os pontos para trás', async () => {
    const map = mount(CampaignMap, { props: { region: 0 } });
    const before = map.findAll('rect').length;
    await map.setProps({ region: 1 });
    await vi.advanceTimersByTimeAsync(300);
    expect(heroAt(map)).not.toEqual(stopOf(0));
    expect(heroAt(map)).not.toEqual(stopOf(1));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(heroAt(map)).toEqual(stopOf(1));
    expect(map.findAll('rect').length).toBeGreaterThan(before);
    map.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('com movimento reduzido, o herói já aparece na região nova', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true })),
    );
    const map = mount(CampaignMap, { props: { region: 0 } });
    await map.setProps({ region: 4 });
    expect(heroAt(map)).toEqual(stopOf(4));
    map.unmount();
  });

  it('a trilha fica dentro do mapa e não repete pontos na volta', () => {
    expect(ROUTE.stops).toHaveLength(REGIONS.length);
    for (const { x, y } of ROUTE.steps) {
      expect(x > 16 && x < 464 && y > 17 && y < 264).toBe(true);
    }
    ROUTE.dots.forEach((dot, i) => {
      for (const other of ROUTE.dots.slice(i + 1))
        expect(Math.hypot(dot.x - other.x, dot.y - other.y)).toBeGreaterThan(6);
    });
  });

  it('as imagens existem, com uma névoa para cada região depois da primeira', () => {
    const files = ['campanha', 'marcos', 'medalhao-aprendiz-pl', 'medalhao-escudeiro-pl'];
    for (const name of [...files, ...REGIONS.slice(1).map((r) => `nevoa-${r.id}`)])
      expect(existsSync(`public/sprites/map/${name}.webp`), name).toBe(true);
  });

  it('no /hero-lab os botões levam o herói de região em região', async () => {
    const lab = mount(CombatStageLab);
    const press = (name: string) =>
      lab
        .findAll('button')
        .find((b) => b.text() === name)!
        .trigger('click');
    await press('Mapa da campanha');
    expect(lab.findAll('button').some((b) => b.text() === 'Golpe')).toBe(false);
    await press('Ruínas');
    expect(lab.findComponent(CampaignMap).props('region')).toBe(3);
    await press('Escudeiro');
    expect(lab.find('.campaign-hero').attributes('style')).toContain('medalhao-escudeiro-pl.webp');
    lab.unmount();
  });
});
