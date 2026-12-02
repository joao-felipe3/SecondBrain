import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import {
  hoursProgress,
  stripCells,
  waveSpan,
  type JourneyBalance,
} from '~/features/projects/composables/useJourneyBalance';
import JourneyBalancePanel from '~/features/projects/components/sections/JourneyBalancePanel.vue';
import RTMPage from '~/features/projects/components/pages/RTMPage.vue';

const balance: JourneyBalance = {
  currentWave: 2,
  waveNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  items: [
    {
      id: 'vocab',
      timeline: [
        { waveNumber: 1, hours: 10 },
        { waveNumber: 2, hours: 10 },
        { waveNumber: 9, hours: 5 },
      ],
      firstWave: 1,
      lastWave: 9,
      plannedHours: 40,
      doneHours: 8,
      gaps: [{ from: 3, to: 8 }],
    },
    {
      id: 'fala',
      timeline: [{ waveNumber: 8, hours: 15 }],
      firstWave: 8,
      lastWave: 8,
      plannedHours: 30,
      doneHours: 0,
      gaps: [],
    },
  ],
  alerts: [
    {
      kind: 'late_habit',
      itemId: 'fala',
      waveNumber: 8,
      message:
        '"Conversação" só começa na Onda 8 (a atual é a 2). Hábitos devem estar presentes desde já.',
    },
    {
      kind: 'orphan_packages',
      packageIds: ['x'],
      message: '1 pacote da WBS não serve a nenhum item da jornada: X.',
    },
  ],
  orphanPackages: [{ id: 'x', name: 'X', hours: 10 }],
};

const requirements = [
  { id: 'vocab', description: 'Vocabulário e gramática', kind: 'stage', hierarchyLevel: 3 },
  { id: 'fala', description: 'Conversação', kind: 'habit', hierarchyLevel: 2 },
];

describe('useJourneyBalance', () => {
  it('uma célula por onda, com nível, buraco e onda atual', () => {
    const cells = stripCells(balance.items[0]!, balance);
    expect(cells).toHaveLength(10);
    expect(cells[0]).toMatchObject({ waveNumber: 1, level: 3, inGap: false });
    expect(cells[1]).toMatchObject({ isCurrent: true });
    expect(cells[4]).toMatchObject({ level: 0, inGap: true });
    expect(cells[8]).toMatchObject({ level: 2 });
  });

  it('textos de horas e de ondas', () => {
    expect(hoursProgress({ doneHours: 8, plannedHours: 40 })).toBe('8 de 40h');
    expect(waveSpan({ firstWave: 1, lastWave: 9 })).toBe('Ondas 1–9');
    expect(waveSpan({ firstWave: 8, lastWave: 8 })).toBe('Onda 8');
    expect(waveSpan({ firstWave: null, lastWave: null })).toBe('sem onda');
  });
});

describe('JourneyBalancePanel', () => {
  it('mostra os alertas e uma faixa por item, destacando o item alertado', () => {
    const w = mount(JourneyBalancePanel, { props: { balance, requirements } });
    const alerts = w.findAll('.alert').map((a) => a.text());
    expect(alerts[0]).toContain('só começa na Onda 8');
    expect(alerts[1]).toContain('não serve a nenhum item');

    const rows = w.findAll('.strip-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.findAll('.cell')).toHaveLength(10);
    expect(rows[0]!.text()).toContain('8 de 40h');
    expect(rows[1]!.classes()).toContain('is-flagged');
    expect(rows[0]!.findAll('.cell.gap').length).toBeGreaterThan(0);
  });

  it('sem alertas, diz que a jornada está equilibrada', () => {
    const w = mount(JourneyBalancePanel, {
      props: { balance: { ...balance, alerts: [] }, requirements },
    });
    expect(w.text()).toContain('A jornada está equilibrada');
  });
});

describe('RTMPage com o equilíbrio', () => {
  it('o painel aparece com a resposta da matriz e a tabela fica recolhida', async () => {
    const RTMMatrix = {
      props: ['projectId'],
      emits: ['loaded'],
      mounted(this: any) {
        this.$emit('loaded', { requirements, balance });
      },
      template: '<div class="rtm-stub" />',
    };
    const w = mount(RTMPage, {
      props: { project: { _id: 'p1' } as any, editing: false },
      global: { stubs: { RTMMatrix } },
    });
    await w.vm.$nextTick();

    expect(w.text()).toContain('Equilíbrio da Jornada');
    expect(w.find('.balance').exists()).toBe(true);
    expect(w.find('details.edit-links').attributes('open')).toBeUndefined();
  });

  it('sem jornada, a tabela (com o botão de gerar) fica aberta', async () => {
    const RTMMatrix = {
      props: ['projectId'],
      emits: ['loaded'],
      mounted(this: any) {
        this.$emit('loaded', { requirements: [], balance: null });
      },
      template: '<div class="rtm-stub" />',
    };
    const w = mount(RTMPage, {
      props: { project: { _id: 'p1' } as any, editing: false },
      global: { stubs: { RTMMatrix } },
    });
    await w.vm.$nextTick();
    expect(w.find('.balance').exists()).toBe(false);
    expect(w.find('details.edit-links').attributes('open')).toBeDefined();
  });
});
