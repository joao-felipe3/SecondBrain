// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import ArcaneConstellation from '~/features/projects/components/ArcaneConstellation.vue';
import {
  buildClusters,
  scatter,
  skyMood,
  SKY_RUNES,
} from '~/features/projects/utils/constellationScene';

const steps = (...status: string[]) => status.map((s, i) => ({ id: `s${i}`, status: s }));

describe('cena da constelação arcana', () => {
  it('é sempre a mesma para a mesma semente', () => {
    expect(scatter(20, 5, [1, 2], [-1, 1])).toEqual(scatter(20, 5, [1, 2], [-1, 1]));
    expect(buildClusters()).toEqual(buildClusters());
  });

  it('monta uma constelação por etapa possível (oito) com arestas e glifos válidos', () => {
    const clusters = buildClusters();
    expect(clusters).toHaveLength(8);
    for (const cluster of clusters) {
      const nodes = cluster.nodes.length / 3;
      expect(cluster.edges.every(([a, b]) => a < nodes && b < nodes)).toBe(true);
      expect(cluster.glyph).toBeLessThan(Array.from(SKY_RUNES).length);
    }
  });

  it('acende cada constelação conforme a etapa', () => {
    const mood = skyMood({
      status: 'running',
      steps: steps('done', 'running', 'pending', 'skipped'),
    });
    const [done, running, pending, skipped, absent] = mood.clusters;
    expect(done!.alpha).toBeGreaterThan(pending!.alpha);
    expect(running!.active).toBe(true);
    expect(skipped!.visible).toBe(false);
    expect(absent!.visible).toBe(false);
    expect(mood.linked).toBe(false);
  });

  it('desacelera quando para e liga as constelações quando fica pronto', () => {
    const running = skyMood({ status: 'running', steps: steps('running') });
    const stopped = skyMood({ status: 'needs_attention', steps: steps('needs_attention') });
    const ready = skyMood({ status: 'ready', steps: steps('done') });
    expect(stopped.speed).toBeLessThan(running.speed);
    expect(ready.linked).toBe(true);
  });

  it('antes de começar mostra todas apagadas', () => {
    const mood = skyMood({ status: 'idle', steps: [] });
    expect(mood.clusters.every((c) => c.visible && !c.active && c.alpha < 0.5)).toBe(true);
  });
});

describe('ArcaneConstellation sem WebGL', () => {
  it('esconde o canvas e não quebra', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const wrapper = mount(ArcaneConstellation, { props: { state: { status: 'idle', steps: [] } } });
    await wrapper.setProps({ state: { status: 'running', steps: steps('running') } });
    expect(wrapper.find('canvas').attributes('style')).toContain('display: none');
    wrapper.unmount();
    vi.restoreAllMocks();
  });
});
