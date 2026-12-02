import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  alertAction,
  spreadPreviewLines,
  type BalanceAlert,
  type SpreadSummary,
} from '~/features/projects/composables/useJourneyBalance';

const calls: Array<{ url: string; body: any }> = [];
const replies = new Map<string, unknown>();
vi.mock('~/composables/api', () => ({
  useApi: (url: string) => ({
    post: async (body: unknown) => {
      calls.push({ url, body });
      const reply = replies.get(url);
      return {
        data: typeof reply === 'function' ? (reply as (b: unknown) => unknown)(body) : reply,
        error: null,
      };
    },
  }),
}));

import JourneyFixDialog from '~/features/projects/components/dialogs/JourneyFixDialog.vue';
import JourneyBalancePanel from '~/features/projects/components/sections/JourneyBalancePanel.vue';

const summary = (over: Partial<SpreadSummary> = {}): SpreadSummary => ({
  changed: true,
  firstWaveBefore: 30,
  firstWaveAfter: 2,
  longestGapBefore: 20,
  longestGapAfter: 3,
  wavesAffected: 40,
  newPieces: 6,
  maxWaveHoursBefore: 30,
  maxWaveHoursAfter: 33.5,
  ...over,
});

const lateHabit: BalanceAlert = {
  kind: 'late_habit',
  itemId: 'fala',
  packageIds: ['p1'],
  message: '"Conversação" só começa na Onda 30.',
};
const requirements = [
  { id: 'r1', description: 'Escutar podcasts' },
  { id: 'r2', description: 'Conversação' },
];
const orphanPackages = [
  { id: 'p1', name: 'Pinyin', hours: 10 },
  { id: 'p2', name: 'Caligrafia', hours: 8 },
];

const open = (alert: BalanceAlert) =>
  mount(JourneyFixDialog, {
    props: { projectId: 'pj', alert, requirements, orphanPackages },
  });
const button = (w: ReturnType<typeof open>, text: string) =>
  w.findAll('v-btn').find((b) => b.text().includes(text))!;

describe('ações dos alertas', () => {
  it('cada alerta tem um botão próprio', () => {
    expect(alertAction('late_habit')).toBe('Trazer para as próximas ondas');
    expect(alertAction('long_gap')).toBe('Espalhar pelas ondas');
    expect(alertAction('orphan_packages')).toBe('Vincular pacotes');
    expect(alertAction('unscoped')).toBe('Criar pacotes que faltam');
  });

  it('prévia em português, antes → depois', () => {
    const lines = spreadPreviewLines(summary());
    expect(lines[0]).toBe('Passa a começar na Onda 2 (antes: Onda 30).');
    expect(lines[1]).toBe('Maior intervalo sem trabalho: 3 ondas (antes: 20).');
    expect(lines.at(-1)).toContain('de 30h para 33,5h');
    expect(spreadPreviewLines(summary({ changed: false, reason: 'Já está bem.' }))).toEqual([
      'Já está bem.',
    ]);
  });

  it('o painel emite o alerta quando o botão é clicado', async () => {
    const w = mount(JourneyBalancePanel, {
      props: {
        balance: {
          currentWave: 1,
          waveNumbers: [1],
          items: [],
          alerts: [lateHabit],
          orphanPackages: [],
        },
        requirements: [],
      },
    });
    await w.find('.alert-fix').trigger('click');
    expect(w.emitted('fix')?.[0]).toEqual([lateHabit]);
  });
});

describe('JourneyFixDialog', () => {
  beforeEach(() => {
    calls.length = 0;
    replies.clear();
  });

  it('mostra a prévia (sem gravar) e só aplica quando o usuário confirma', async () => {
    replies.set('/projects/pj/waves/spread', summary());
    const w = open(lateHabit);
    await flushPromises();

    expect(calls[0]).toEqual({
      url: '/projects/pj/waves/spread',
      body: { packageIds: ['p1'], apply: false },
    });
    expect(w.text()).toContain('Passa a começar na Onda 2');
    expect(w.emitted('done')).toBeUndefined();

    await button(w, 'Aplicar').trigger('click');
    await flushPromises();
    expect(calls.at(-1)!.body).toEqual({ packageIds: ['p1'], apply: true });
    expect(w.emitted('done')?.[0]).toEqual(['Pronto: 40 ondas reorganizadas.']);
  });

  it('sem o que mover, explica o motivo e não deixa aplicar', async () => {
    replies.set(
      '/projects/pj/waves/spread',
      summary({ changed: false, reason: 'O trabalho deste item já foi detalhado.' }),
    );
    const w = open(lateHabit);
    await flushPromises();
    expect(w.text()).toContain('já foi detalhado');
    expect(button(w, 'Aplicar').attributes('disabled')).toBeDefined();
  });

  it('órfãos: a IA só sugere; nada é salvo até o usuário confirmar', async () => {
    replies.set('/projects/pj/requirements/orphans/suggest', {
      success: true,
      suggestions: [
        { packageId: 'p1', itemId: 'r1' },
        { packageId: 'p2', itemId: null },
      ],
    });
    replies.set('/projects/pj/requirements/orphans/link', { success: true, message: '1 vinculado.' });
    const w = open({
      kind: 'orphan_packages',
      packageIds: ['p1', 'p2'],
      message: '2 pacotes sem vínculo',
    });
    await flushPromises();
    expect(calls).toHaveLength(0);

    await button(w, 'Sugerir com IA').trigger('click');
    await flushPromises();
    expect(calls).toHaveLength(1);
    expect(w.text()).toContain('1 sugestão(ões)');
    expect(w.text()).toContain('Salvar vínculos (1)');

    // o usuário completa à mão o segundo pacote
    await w.findAll('select.orphan-select')[1]!.setValue('r2');
    await button(w, 'Salvar vínculos').trigger('click');
    await flushPromises();
    expect(calls.at(-1)).toEqual({
      url: '/projects/pj/requirements/orphans/link',
      body: {
        links: [
          { packageId: 'p1', itemId: 'r1' },
          { packageId: 'p2', itemId: 'r2' },
        ],
      },
    });
    expect(w.emitted('done')?.[0]).toEqual(['1 vinculado.']);
  });

  it('itens sem pacote: cria pela IA e mostra o erro se falhar', async () => {
    replies.set('/projects/pj/requirements/create-missing-packages', {
      success: false,
      message: 'A IA não propôs pacotes novos.',
    });
    const w = open({ kind: 'unscoped', message: '1 item sem pacote' });
    await button(w, 'Criar pacotes com IA').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('A IA não propôs pacotes novos.');
    expect(w.emitted('done')).toBeUndefined();
  });
});
