import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import HeroVitalsHud from '~/features/hero/components/HeroVitalsHud.vue';
import HeroVitalsPanel from '~/features/hero/components/HeroVitalsPanel.vue';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { trendSummary, type VitalView } from '~/composables/utils/vitals';
import { usePlayerStore } from '~/stores/player';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const vital = (over: Partial<VitalView>): VitalView => ({
  vital: 'hp',
  enabled: true,
  value: 80,
  max: 100,
  level: 'ok',
  estimated: false,
  effect: null,
  trend: [],
  reasons: [],
  ...over,
});
const answer = (vitals: VitalView[], status = 'active') => ({ status, today: '2026-12-21', vitals });

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  http.get.mockReset();
});

const snapshot = (over: Record<string, unknown> = {}) => {
  useCharacter().snapshot.value = {
    status: 'active',
    hp: 30,
    maxHp: 60,
    energy: 70,
    sanity: 90,
    durability: { enabled: false, value: 70 },
    ...over,
  } as any;
};

describe('Barras dos vitais no cabeçalho', () => {
  it('mostra só o que tem leitura e abre a ficha na aba Vitais', async () => {
    snapshot();
    const w = mount(HeroVitalsHud);
    expect(w.findAll('.hud-track')).toHaveLength(3);
    expect(w.attributes('aria-label')).toContain('Vida 50%, Energia 70%, Sanidade 90%');
    await w.trigger('click');
    expect(usePlayerStore()).toMatchObject({ isSheetOpen: true, sheetTab: 'vitais' });
  });

  it('inclui a Durabilidade ligada e some com o jogo desligado', async () => {
    snapshot({ durability: { enabled: true, value: 40 } });
    const w = mount(HeroVitalsHud);
    expect(w.findAll('.hud-track')).toHaveLength(4);
    snapshot({ status: 'disabled' });
    await w.vm.$nextTick();
    expect(w.find('.vitals-hud').exists()).toBe(false);
  });
});

describe('Painel dos vitais', () => {
  it('mostra valor, faixa, efeito e por que mudou', async () => {
    http.get.mockResolvedValue(
      answer([
        vital({
          vital: 'energy',
          value: 20,
          level: 'critical',
          effect: { kind: 'debuff', name: 'Névoa Mental', description: '−20% de dano no foco.' },
          trend: [
            { day: '2026-12-20', value: 60 },
            { day: '2026-12-21', value: 20 },
          ],
          reasons: [
            { at: '2026-12-21T12:00:00Z', delta: -40, label: 'Check-in de energia', source: 'manual' },
          ],
        }),
        vital({ vital: 'durability', enabled: false }),
      ]),
    );
    const w = mount(HeroVitalsPanel);
    await flushPromises();
    const energy = w.find('[data-vital="energy"]');
    expect(energy.text()).toContain('crítica');
    expect(energy.text()).toContain('▼ 40 desde 20/12');
    expect(energy.text()).toContain('Névoa Mental');
    expect(energy.find('.why').text()).toContain('−40');
    expect(energy.find('[role="progressbar"]').attributes('aria-valuenow')).toBe('20');
    expect(w.find('[data-vital="durability"]').text()).toContain('Desligada');
  });

  it('avisa a falha e deixa tentar de novo', async () => {
    http.get.mockRejectedValueOnce(new Error('fora do ar'));
    const w = mount(HeroVitalsPanel);
    await flushPromises();
    http.get.mockResolvedValue(answer([vital({})]));
    await w.find('.retry').trigger('click');
    await flushPromises();
    expect(w.find('[data-vital="hp"]').text()).toContain('80/100');
  });

  it('busca de novo quando o personagem muda, e a resposta atrasada não vence a nova', async () => {
    let late: (v: unknown) => void = () => {};
    http.get.mockReturnValueOnce(new Promise((r) => (late = r)));
    const w = mount(HeroVitalsPanel);
    http.get.mockResolvedValue(answer([vital({ value: 55 })]));
    snapshot();
    await flushPromises();
    late(answer([vital({ value: 10 })]));
    await flushPromises();
    expect(w.find('.value').text()).toBe('55/100');
  });

  it('resume a tendência só com os dias conhecidos', () => {
    const t = (values: (number | null)[]) =>
      values.map((value, i) => ({ day: `2026-12-1${i + 5}`, value }));
    expect(trendSummary(t([null, 40, 52]))).toBe('▲ 12 desde 16/12');
    expect(trendSummary(t([null, 40, 40]))).toBe('estável desde 16/12');
    expect(trendSummary(t([null, null, 40]))).toBe('sem histórico ainda');
  });
});
