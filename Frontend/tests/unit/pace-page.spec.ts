import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  curvePaths,
  curveSentence,
  currentWaveText,
  forecastSentence,
  slackText,
  statusMeta,
  type PaceForecast,
} from '~/features/projects/composables/usePace';

const api = { get: vi.fn() };
vi.mock('~/composables/api', () => ({ useApi: (url: string) => ({ get: () => api.get(url) }) }));

import CriticalPathPage from '~/features/projects/components/pages/CriticalPathPage.vue';

const forecast = (over: Partial<PaceForecast> = {}): PaceForecast => ({
  totalHours: 400,
  doneHours: 100,
  remainingHours: 300,
  weeklyPlanned: 7,
  weeklyActual: 5,
  deadline: '2027-12-31T12:00:00.000Z',
  finishAtPlannedPace: '2027-09-15T12:00:00.000Z',
  finishAtActualPace: '2028-03-20T12:00:00.000Z',
  slackWeeksPlanned: 15,
  slackWeeksActual: -11.5,
  requiredWeekly: 5.5,
  status: 'late',
  currentWave: { waveNumber: 3, endDate: '2026-11-20T12:00:00.000Z', delayDays: 8 },
  ...over,
});

describe('usePace', () => {
  it('folga e atraso em semanas', () => {
    expect(slackText(2)).toBe('2 semanas de folga');
    expect(slackText(-3.5)).toBe('3,5 semanas de atraso');
    expect(slackText(1)).toBe('1 semana de folga');
    expect(slackText(0.2)).toBe('no limite do prazo');
    expect(slackText(null)).toBe('sem prazo definido');
  });

  it('a frase usa o ritmo real quando existe, senão o planejado', () => {
    expect(forecastSentence(forecast())).toBe(
      'No seu ritmo real (5h/semana) você termina em 20/03/2028: 11,5 semanas de atraso.',
    );
    expect(forecastSentence(forecast({ weeklyActual: null, finishAtActualPace: null }))).toContain(
      'No ritmo planejado (7h/semana)',
    );
    expect(forecastSentence(forecast({ status: 'no_plan', totalHours: 0 }))).toContain('Gere a WBS');
  });

  it('atraso da onda atual e status', () => {
    expect(currentWaveText(forecast())).toContain('Onda 3 deveria ter terminado há 8 dias');
    expect(statusMeta('tight').label).toBe('Apertado');
  });
});

describe('Ritmo & Prazo (página)', () => {
  beforeEach(() => api.get.mockReset());

  it('mostra próximos passos liberados × bloqueados e o veredito de prazo', async () => {
    api.get.mockResolvedValue({
      data: {
        forecast: forecast(),
        nextSteps: {
          ready: [{ id: 't1', name: 'Ditado de tons', hours: 1, waveNumber: 2, blockedBy: [] }],
          blocked: [
            {
              id: 't2',
              name: 'Revisar erros',
              hours: 0.5,
              blockedBy: [{ id: 't1', name: 'Ditado de tons' }],
            },
          ],
          cycleEdges: 0,
        },
        curve: {
          points: [
            { week: '2026-10-31T12:00:00.000Z', planned: 7, actual: 4 },
            { week: '2026-11-07T12:00:00.000Z', planned: 14, actual: 9 },
            { week: '2026-11-14T12:00:00.000Z', planned: 21, actual: 12 },
          ],
          adherence: 0.57,
          recentRatio: 0.79,
        },
      },
      error: null,
    });

    const w = mount(CriticalPathPage, { props: { project: { _id: 'p1' } } });
    await flushPromises();

    expect(api.get).toHaveBeenCalledWith('/projects/p1/pace');
    const text = w.text();
    expect(text).toContain('Próximos passos');
    expect(text).toContain('Ditado de tons');
    expect(text).toContain('espera: Ditado de tons');
    expect(text).toContain('Atrasado');
    expect(text).toContain('100h de 400h');
    expect(text).toContain('5,5h/semana');
    // Curva S (antes no painel EVM da página de riscos)
    expect(text).toContain('Curva S');
    expect(text).toContain('Nas últimas 4 semanas você fez 79% do ritmo planejado');
    expect(w.findAll('.curve-chart path')).toHaveLength(2);
    // nada dos controles técnicos antigos
    expect(text).not.toMatch(/leaf|Recalcular CPM|Limpar Ciclos/i);
  });

  it('sem tarefas no horizonte orienta a detalhar a próxima onda', async () => {
    api.get.mockResolvedValue({
      data: {
        forecast: forecast({ status: 'on_track' }),
        nextSteps: { ready: [], blocked: [], cycleEdges: 0 },
      },
      error: null,
    });
    const w = mount(CriticalPathPage, { props: { project: { id: 'p2' } } });
    await flushPromises();
    expect(api.get).toHaveBeenCalledWith('/projects/p2/pace');
    expect(w.text()).toContain('Detalhe a próxima onda');
  });
});

describe('Curva S (usePace)', () => {
  it('frase com o ritmo recente e o acumulado', () => {
    expect(curveSentence(null)).toContain('Registre horas');
    expect(
      curveSentence({
        points: [{ week: 'x', planned: 20, actual: 6 }],
        adherence: 0.3,
        recentRatio: null,
      }),
    ).toBe('Desde o início: 6h feitas de 20h planejadas.');
  });

  it('linhas do gráfico: o maior valor encosta no topo', () => {
    const { planned, actual, max } = curvePaths(
      [
        { week: 'a', planned: 0, actual: 0 },
        { week: 'b', planned: 10, actual: 5 },
      ],
      100,
      50,
    );
    expect(max).toBe(10);
    expect(planned).toBe('M 0.0 50.0 L 100.0 0.0');
    expect(actual).toBe('M 0.0 50.0 L 100.0 25.0');
  });
});
