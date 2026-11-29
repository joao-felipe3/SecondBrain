import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  currentWaveText,
  forecastSentence,
  slackText,
  statusMeta,
  type PaceForecast,
} from '~/composables/features/usePace';

const api = { get: vi.fn() };
vi.mock('~/composables/api', () => ({ useApi: (url: string) => ({ get: () => api.get(url) }) }));

import CriticalPathPage from '~/components/features/projects/pages/CriticalPathPage.vue';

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
