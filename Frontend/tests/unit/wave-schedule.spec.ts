import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import {
  markerLanes,
  nearWaves,
  pct,
  scheduleSentence,
  waveBar,
  yearTicks,
  type ScheduleWave,
  type WaveSchedule,
} from '~/features/projects/composables/useWaveSchedule';

const api = { get: vi.fn() };
vi.mock('~/composables/api', () => ({ useApi: (url: string) => ({ get: () => api.get(url) }) }));

import WaveSchedulePage from '~/features/projects/components/pages/WaveSchedulePage.vue';

const iso = (d: string) => `${d}T12:00:00.000Z`;
const wave = (
  n: number,
  start: string,
  end: string,
  over: Partial<ScheduleWave> = {},
): ScheduleWave => ({
  waveNumber: n,
  startDate: iso(start),
  endDate: iso(end),
  state: 'future',
  hours: 20,
  doneHours: 0,
  taskCount: 0,
  doneCount: 0,
  detailed: false,
  packages: ['Domínio do Pinyin'],
  ...over,
});

const schedule: WaveSchedule = {
  range: { start: iso('2026-10-01'), end: iso('2030-06-30') },
  waves: [
    wave(1, '2026-10-01', '2026-10-28', {
      state: 'completed',
      detailed: true,
      doneHours: 10,
      hours: 10,
    }),
    wave(2, '2026-10-28', '2026-12-10', {
      state: 'current',
      detailed: true,
      hours: 26,
      doneHours: 2,
      taskCount: 15,
      doneCount: 4,
    }),
    wave(3, '2026-12-10', '2027-01-20'),
    wave(4, '2027-01-20', '2027-03-01'),
    wave(5, '2027-03-01', '2027-04-10'),
  ],
  markers: [
    { kind: 'today', date: iso('2026-11-28'), label: 'Hoje' },
    { kind: 'deadline', date: iso('2030-06-30'), label: 'Prazo' },
    { kind: 'finish_actual', date: iso('2030-06-01'), label: 'Término no ritmo real' },
  ],
  current: {
    ...wave(2, '2026-10-28', '2026-12-10', { state: 'current', hours: 26, doneHours: 2 }),
    slices: [
      {
        packageName: 'Domínio do Pinyin',
        goal: 'Tons e iniciais',
        hours: 13.5,
        part: '2/3',
        detailed: true,
        taskCount: 15,
        doneCount: 4,
      },
      {
        packageName: 'Proficiência Básica',
        goal: 'Apresentação',
        hours: 12.5,
        part: '',
        detailed: false,
        taskCount: 0,
        doneCount: 0,
      },
    ],
  },
};

describe('useWaveSchedule', () => {
  it('posições no eixo e viradas de ano', () => {
    expect(pct(iso('2026-01-01'), iso('2026-01-01'), iso('2027-01-01'))).toBe(0);
    expect(Math.round(pct(iso('2026-07-02'), iso('2026-01-01'), iso('2027-01-01')))).toBe(50);
    expect(
      waveBar(wave(1, '2026-01-01', '2026-01-02'), iso('2026-01-01'), iso('2030-01-01')).width,
    ).toBe(0.4);
    expect(yearTicks(iso('2026-10-01'), iso('2028-03-01')).map((t) => t.year)).toEqual([2027, 2028]);
  });

  it('perto de agora: a atual e as seguintes', () => {
    expect(nearWaves(schedule.waves).map((w) => w.waveNumber)).toEqual([2, 3, 4, 5]);
    expect(
      nearWaves(
        schedule.waves.map((w) => ({ ...w, state: 'completed' as const })),
        2,
      ),
    ).toHaveLength(2);
  });

  it('marcos próximos vão para faixas diferentes', () => {
    const laned = markerLanes(schedule.markers, schedule.range!.start, schedule.range!.end);
    const prazo = laned.find((m) => m.kind === 'deadline')!;
    const termino = laned.find((m) => m.kind === 'finish_actual')!;
    expect(prazo.lane).not.toBe(termino.lane);
  });

  it('frase do topo', () => {
    expect(scheduleSentence(schedule)).toBe(
      'Onda 2 de 5 · termina em 10/12/26 · término no ritmo real: 01/06/30.',
    );
    expect(scheduleSentence({ ...schedule, waves: [], current: null })).toContain('Planeje as ondas');
  });
});

describe('Cronograma de Ondas (página)', () => {
  beforeEach(() => api.get.mockReset());

  it('busca pelo id recebido por props (o Gantt antigo procurava na rota e ficava vazio)', async () => {
    api.get.mockResolvedValue({ data: schedule, error: null });
    mount(WaveSchedulePage, { props: { project: { _id: 'p1' } } });
    await flushPromises();
    expect(api.get).toHaveBeenCalledWith('/projects/p1/schedule');
  });

  it('no celular, a frase do topo vira uma placa e cada onda ganha o número', async () => {
    resetPhoneLayout();
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    api.get.mockResolvedValue({ data: schedule, error: null });
    const w = mount(WaveSchedulePage, { props: { project: { _id: 'p1' } } });
    await flushPromises();

    expect(w.find('.schedule-lead').exists()).toBe(false);
    expect(w.findAll('.book-plate dd').map((d) => d.text())).toEqual([
      '2 de 5',
      '10/12',
      '2 de 26h',
      '01/06/30',
    ]);
    expect(w.findAll('.near-medal').map((m) => m.text())).toEqual(['2', '3', '4', '5']);
    vi.unstubAllGlobals();
    resetPhoneLayout();
  });

  it('desenha as ondas, os marcadores e as fatias da onda atual', async () => {
    api.get.mockResolvedValue({ data: schedule, error: null });
    const w = mount(WaveSchedulePage, { props: { project: { id: 'p2' } } });
    await flushPromises();

    expect(w.findAll('.axis-track .wave-bar')).toHaveLength(5);
    expect(w.find('.wave-bar.state-current').exists()).toBe(true);
    const labels = w.findAll('.marker-label').map((m) => m.text());
    expect(labels.some((t) => t.startsWith('Hoje'))).toBe(true);
    expect(labels.some((t) => t.startsWith('Prazo'))).toBe(true);
    expect(labels.some((t) => t.startsWith('Término no ritmo real'))).toBe(true);

    expect(w.findAll('.near-row')).toHaveLength(4);
    const slices = w.findAll('.slice-row').map((s) => s.text());
    expect(slices[0]).toContain('Domínio do Pinyin');
    expect(slices[0]).toContain('4/15 tarefas');
    expect(slices[1]).toContain('Ainda não detalhada');
    // nada do Gantt de equipe
    expect(w.text()).not.toMatch(/crític|Somente criticas|Nivel WBS/i);
  });
});
