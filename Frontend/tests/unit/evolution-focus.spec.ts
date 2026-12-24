// Aba Foco da tela Evolução (Fase 17, item 3): as frases, o que falta para cada gráfico e a leitura por aba.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';

const get = vi.hoisted(() => vi.fn());
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({ get: () => get(path) }),
}));

import EvolutionRoom from '~/features/evolution/components/EvolutionRoom.vue';
import {
  energyReading,
  hoursReading,
  hoursRows,
  lengthMarks,
  lengthReading,
  screenReading,
  screenRows,
  troubleReading,
  type EvolutionFocusView,
} from '~/features/evolution/utils/focus';

const heat = (cells: Record<number, number>) =>
  Array.from({ length: 7 }, (_, slot) => [cells[slot] ?? 0, 0, 0, 0, 0, 0, 0]);

const focus = (extra: Partial<EvolutionFocusView> = {}): EvolutionFocusView => ({
  period: 12,
  until: '2026-12-20',
  needs: {
    minInterruptions: 8,
    minSessionsPerLength: 8,
    minWeeksForHours: 4,
    minEnergyDays: 15,
    minDaysPerLevel: 3,
  },
  troubles: [
    { reason: 'notification', count: 6 },
    { reason: 'screen', count: 4 },
  ],
  screens: { weeks: 4, categories: [{ id: 'short-video', minutes: 240 }] },
  hours: {
    focus: { weeks: 12, slots: heat({ 2: 60, 4: 40 }) },
    screens: { weeks: 2, slots: heat({ 6: 30 }) },
  },
  lengths: [
    { upTo: 20, sessions: 3, finished: 3 },
    { upTo: 35, sessions: 20, finished: 16 },
    { upTo: 60, sessions: 10, finished: 5 },
    { upTo: null, sessions: 0, finished: 0 },
  ],
  energy: {
    days: 20,
    levels: [
      { level: 'high', days: 8, minutes: 94 },
      { level: 'medium', days: 10, minutes: 72 },
      { level: 'low', days: 2, minutes: 10 },
    ],
  },
  ...extra,
});

describe('frases da aba Foco', () => {
  it('interrupções: diz a mais comum, ou quantas faltam', () => {
    expect(troubleReading(focus()).finding).toBe(
      'O que mais aparece é “Avisos e notificações”: 60% das vezes.',
    );
    const few = troubleReading(focus({ troubles: [{ reason: 'person', count: 1 }] }));
    expect(few).toEqual({
      finding: '',
      unknown: 'Há 1 interrupção anotada neste período. Com 8, o gráfico aparece.',
    });
    expect(troubleReading(focus({ troubles: [] })).unknown).toContain('Nenhuma interrupção anotada');
  });

  it('telas: média por semana; sem distração não é o mesmo que não saber', () => {
    expect(screenReading(focus()).finding).toBe('Vídeo curto: 1h por semana, em média.');
    expect(screenRows(focus())[0]).toMatchObject({ text: '4h', detail: '1h por semana, em média' });
    const clean = focus({ screens: { weeks: 4, categories: [] } });
    expect(screenReading(clean).finding).toBe('O Guardião não viu nenhuma distração neste período.');
    expect(screenReading(focus({ screens: { weeks: 0, categories: [] } })).unknown).not.toBe('');
  });

  it('horários: a faixa com mais tempo, só com 4 semanas, e a madrugada só para quem a usa', () => {
    expect(hoursReading(focus(), 'focus').finding).toBe('Das 9h às 12h acontece 60% do seu foco.');
    expect(hoursReading(focus(), 'screens').unknown).toContain('Até agora: 2 semanas inteiras.');
    expect(hoursRows(focus().hours.focus).map((row) => row.label)[0]).toBe('6–9h');
    expect(hoursRows({ weeks: 4, slots: heat({ 0: 5 }) })[0]!.label).toBe('0–6h');
  });

  it('durações: compara só as que têm sessões bastantes', () => {
    expect(lengthMarks(focus()).map(({ label, share }) => [label, share])).toEqual([
      ['21–35', 80],
      ['36–60', 50],
    ]);
    expect(lengthReading(focus()).finding).toBe(
      'Suas sessões de 21 a 35 min chegam ao fim 80% das vezes; as de 36 a 60 min, 50%.',
    );
    const one = focus({ lengths: [{ upTo: 35, sessions: 30, finished: 20 }] });
    expect(lengthReading(one).unknown).toContain('duas durações diferentes');
  });

  it('energia: compara níveis com 3 dias ou mais', () => {
    expect(energyReading(focus()).finding).toBe(
      'Foco por dia: com energia alta, 1h34; com energia média, 1h12.',
    );
    const few = focus({ energy: { days: 5, levels: [] } });
    expect(energyReading(few).unknown).toBe(
      'Você respondeu a energia em 5 dias. Com 15 dias respondidos, o gráfico aparece.',
    );
    const same = focus({ energy: { days: 20, levels: [{ level: 'high', days: 20, minutes: 60 }] } });
    expect(energyReading(same).unknown).toContain('dois níveis');
  });
});

describe('aba Foco', () => {
  let wrapper: VueWrapper;
  let answer: unknown;
  const none = { minutes: 0, tasks: 0, activeDays: 0 };
  const time = { period: 12, weeks: [], until: '2026-12-20', usual: null, now: none, before: null };
  const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!;
  const paths = () => get.mock.calls.map(([path]) => path);

  beforeEach(async () => {
    answer = { data: focus(), error: null };
    get.mockReset();
    get.mockImplementation((path: string) => {
      if (path.startsWith('/evolution/focus')) return Promise.resolve(answer);
      if (path === '/evolution/projects')
        return Promise.resolve({ data: { projects: [], unmeasured: [] }, error: null });
      return Promise.resolve({ data: { ...time, byProject: [], byType: [] }, error: null });
    });
    wrapper = mount(EvolutionRoom, { attachTo: document.body });
    await flushPromises();
  });
  afterEach(() => wrapper.unmount());
  const openFocus = async () => {
    await button('Foco').trigger('click');
    await flushPromises();
  };

  it('lê o foco só quando a aba abre, e voltar não lê de novo', async () => {
    expect(paths()).toEqual(['/evolution/time?weeks=12', '/evolution/projects']);
    await openFocus();
    await button('Tempo').trigger('click');
    await openFocus();
    expect(paths().slice(2)).toEqual(['/evolution/focus?weeks=12']);
  });

  it('o período vale para as duas abas', async () => {
    await openFocus();
    await button('4 semanas').trigger('click');
    await flushPromises();
    await button('Tempo').trigger('click');
    await flushPromises();
    expect(paths().slice(2)).toEqual([
      '/evolution/focus?weeks=12',
      '/evolution/focus?weeks=4',
      '/evolution/time?weeks=4',
    ]);
  });

  it('mostra os quatro gráficos, e um lado sem dados não esconde o botão do outro', async () => {
    await openFocus();
    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual([
      'O que mais atrapalha meu foco?',
      'Em que horários?',
      'Que duração funciona para mim?',
      'A energia do dia pesa?',
    ]);
    expect(wrapper.findAll('main .flame')).toHaveLength(2);
    expect(wrapper.find('.evo-unknown').exists()).toBe(false);
    await button('Distração').trigger('click');
    expect(wrapper.findAll('.evo-unknown')).toHaveLength(1);
    // o botão "Foco" do gráfico, e não a aba
    await wrapper.find('[aria-label="Mostrar"] button').trigger('click');
    expect(wrapper.find('.evo-unknown').exists()).toBe(false);
    await button('Telas').trigger('click');
    expect(wrapper.text()).toContain('Vídeo curto: 1h por semana');
  });

  it('uma leitura que falha oferece tentar de novo', async () => {
    answer = { data: null, error: new Error('fora do ar') };
    await openFocus();
    expect(wrapper.findAll('.evo-retry')).toHaveLength(4);
    answer = { data: focus(), error: null };
    await button('Tentar de novo').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('main .flame')).toHaveLength(2);
  });
});
