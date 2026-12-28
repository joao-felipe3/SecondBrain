import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { buildAttention } from '~/features/projects/composables/useProjectToday';
import { chapterIndex } from '~/features/projects/composables/useGrimoireBook';
import {
  durationError,
  durationText,
  todayInput,
} from '~/features/projects/composables/useStudySession';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import type { PaceForecast } from '~/features/projects/composables/usePace';
import type { RiskBoard } from '~/features/projects/composables/useRisks';
import type { JourneyBalance } from '~/features/projects/composables/useJourneyBalance';

const calls: Array<{ method: string; url: string; body?: any }> = [];
const responses = new Map<string, unknown>();
vi.mock('~/composables/api', () => ({
  useApi: (url: string) => {
    const reply = (method: string) => async (body?: unknown) => {
      calls.push({ method, url, body });
      return { data: responses.get(`${method} ${url}`) ?? {}, error: null };
    };
    return { get: reply('GET'), post: reply('POST'), patch: reply('PATCH'), remove: reply('DELETE') };
  },
}));
vi.mock('~/features/projects/components/dialogs/ProjectPlannerDialog.vue', () => ({
  default: { name: 'PlannerStub', template: '<div />' },
}));

import GeneralInfoPage from '~/features/projects/components/pages/GeneralInfoPage.vue';
import SmartObjectivesPage from '~/features/projects/components/pages/SmartObjectivesPage.vue';
import StudySessionDialog from '~/features/projects/components/dialogs/StudySessionDialog.vue';
import NoticeHost from '~/components/shared/NoticeHost.vue';

const forecast = (over: Partial<PaceForecast> = {}): PaceForecast => ({
  totalHours: 600,
  doneHours: 20,
  remainingHours: 580,
  weeklyPlanned: 7,
  weeklyActual: 3,
  deadline: '2027-12-31T12:00:00.000Z',
  finishAtPlannedPace: '2027-09-15T12:00:00.000Z',
  finishAtActualPace: '2030-03-20T12:00:00.000Z',
  slackWeeksPlanned: 15,
  slackWeeksActual: -100,
  requiredWeekly: 10,
  status: 'late',
  currentWave: { waveNumber: 2, endDate: '2026-12-20T12:00:00.000Z', delayDays: 0 },
  ...over,
});

const board = {
  packages: [],
  weeklyHours: 7,
  items: [
    {
      bucket: 'triggered',
      reading: { state: 'triggered', detail: '3 de 7 h.' },
      risk: { _id: 'r1', description: 'Poucas horas' },
    },
    { bucket: 'decide', reading: null, risk: { _id: 'r2', description: 'Esquecer' } },
  ],
} as unknown as RiskBoard;

const balance = {
  alerts: [{ kind: 'late_habit', message: '"Conversação" só começa na Onda 30.' }],
} as unknown as JourneyBalance;

const steps = {
  ready: [{ id: 't1', name: 'Ditado de tons', hours: 1, blockedBy: [] }],
  blocked: [],
  cycleEdges: 0,
};

beforeEach(() => {
  calls.length = 0;
  responses.clear();
  clearNotices();
});

describe('buildAttention', () => {
  it('ordena por urgência e leva cada item à página que resolve', () => {
    const items = buildAttention({
      hasSmart: true,
      forecast: forecast(),
      nextSteps: steps,
      board,
      balance,
    });
    expect(items.map((i) => [i.id, i.chapter])).toEqual([
      ['late', 'caminho-critico'],
      ['risk-r1', 'riscos'],
      ['journey-0', 'rtm'],
      ['risk-decide', 'riscos'],
    ]);
    expect(items[1]!.text).toBe('Poucas horas (3 de 7 h.)');
    expect(items.every((i) => chapterIndex(i.chapter) >= 0)).toBe(true);
  });

  it('o que falta para começar vem primeiro; onda sem tarefas e atraso aparecem', () => {
    const start = buildAttention({
      hasSmart: false,
      forecast: forecast({ totalHours: 0, status: 'no_plan', currentWave: null }),
      nextSteps: null,
      board: null,
      balance: null,
    });
    expect(start.map((i) => i.id)).toEqual(['smart', 'wbs']);

    const stuck = buildAttention({
      hasSmart: true,
      forecast: forecast({
        status: 'on_track',
        currentWave: { waveNumber: 2, endDate: '2026-11-01', delayDays: 9 },
      }),
      nextSteps: { ready: [], blocked: [], cycleEdges: 0 },
      board: null,
      balance: null,
    });
    expect(stuck.map((i) => i.id)).toEqual(['detail', 'delay']);
  });
});

describe('Capa do livro (como estou hoje)', () => {
  const project = {
    _id: 'p1',
    name: 'Chinês até o HSK 4',
    status: 'in-progress',
    smartObjective: { summary: 'HSK 4' },
    longTermGoal: 'Morar um mês na China',
  };

  const open = async (props: Record<string, unknown> = {}) => {
    responses.set('GET /projects/p1/pace', { forecast: forecast(), nextSteps: steps });
    responses.set('GET /projects/p1/risks/board', board);
    responses.set('GET /projects/p1/rtm-matrix', { success: true, balance });
    const w = mount(GeneralInfoPage, { props: { project, editing: false, ...props } });
    await flushPromises();
    return w;
  };

  it('mostra o progresso do projeto inteiro, o próximo passo e o que pede atenção', async () => {
    const w = await open();
    expect(w.find('.work-value').text()).toBe('20h de 600h (3%)');
    expect(w.text()).toContain('Ditado de tons');
    expect(w.text()).toContain('Em andamento');
    expect(w.findAll('.attention')).toHaveLength(4);
    expect(w.find('.cover-goals').text()).toContain('Morar um mês na China');
    // corrige o progresso gravado, usado na lista de projetos
    expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/recalculate-stats'))).toBe(true);
  });

  it('o botão do alerta leva à página certa', async () => {
    const w = await open();
    await w.findAll('.attention-action')[2]!.trigger('click');
    await w.find('.go-pace').trigger('click');
    expect(w.emitted('go-to')).toEqual([['rtm', undefined], ['caminho-critico']]);
  });

  it('editando, mostra os campos do projeto e não consulta nada', async () => {
    const w = await open({ editing: true, project: { ...project, deadline: '2027-12-31T00:00:00Z' } });
    expect(calls).toHaveLength(0);
    expect((w.find('input.edit-deadline').element as HTMLInputElement).value).toBe('2027-12-31');
    await w.find('select.edit-status').setValue('completed');
    expect(w.emitted('update-field')).toContainEqual(['status', 'completed']);
  });

  it('editando, parte do que já estava salvo; "sem tipo" apaga o tipo de trabalho', async () => {
    const saved = { workType: 'study', narrativeMode: 'training-arc', githubRepo: 'dono/repo' };
    const w = await open({ editing: true, project: { ...project, ...saved } });
    const value = (selector: string) => (w.find(selector).element as HTMLInputElement).value;
    expect(value('.edit-work-type')).toBe('study');
    expect(value('.edit-narrative-mode')).toBe('training-arc');
    expect(value('.edit-github-repo')).toBe('dono/repo');
    await w.find('.edit-work-type').setValue('');
    expect(w.emitted('update-field')).toContainEqual(['workType', null]);
  });
});

describe('Objetivo SMART', () => {
  it('mostra os critérios por inteiro, sem lista de riscos própria, com atalho para Riscos', async () => {
    const long = 'Passar no HSK 4 com pelo menos 240 pontos, incluindo a parte escrita inteira.';
    const w = mount(SmartObjectivesPage, {
      props: {
        editing: false,
        project: {
          _id: 'p1',
          smartObjective: { summary: 'HSK 4', specific: long, risks: ['Risco antigo do SMART'] },
        },
      },
    });
    expect(w.text()).toContain(long);
    expect(w.text()).not.toContain('Risco antigo do SMART');
    await w.find('.go-risks').trigger('click');
    expect(w.emitted('go-to')).toEqual([['riscos']]);
  });
});

describe('Registrar sessão', () => {
  const open = async () => {
    responses.set('GET /projects/p1/sessions', {
      packages: [{ id: 'pk1', name: 'Prática de Fala' }],
      sessions: [
        {
          id: 'e1',
          date: '2026-11-29T12:00:00.000Z',
          hours: 1.5,
          packageId: null,
          packageName: null,
          note: null,
        },
      ],
    });
    const w = mount(StudySessionDialog, { props: { projectId: 'p1', modelValue: true } });
    await flushPromises();
    return w;
  };

  it('textos de duração e data', () => {
    expect([durationText(0.25), durationText(1), durationText(1.5)]).toEqual([
      '15 min',
      '1 h',
      '1 h 30 min',
    ]);
    expect(durationError(10)).toContain('15 minutos');
    expect(durationError(30)).toBe('');
    expect(todayInput(new Date(2026, 0, 5, 23, 0))).toBe('2026-01-05');
  });

  it('registra no pacote, avisa e fecha', async () => {
    const w = await open();
    await w.find('select.session-package').setValue('pk1');
    await w.find('input.session-minutes').setValue('45');
    await w.find('.session-save').trigger('click');
    await flushPromises();
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      url: '/projects/p1/sessions',
      body: { hours: 0.75, packageId: 'pk1' },
    });
    expect(useNotices().notices.value[0]!.text).toBe('Sessão registrada: 45 min em Prática de Fala.');
    expect(w.emitted('update:modelValue')).toEqual([[false]]);
  });

  it('recusa menos de 15 minutos e permite apagar um registro', async () => {
    const w = await open();
    await w.find('input.session-minutes').setValue('5');
    await w.find('.session-save').trigger('click');
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    await w.find('.session-remove').trigger('click');
    await flushPromises();
    expect(calls.find((c) => c.method === 'DELETE')?.url).toBe('/projects/p1/sessions/e1');
  });
});

describe('Avisos', () => {
  it('mostra, não repete o mesmo texto e fecha', async () => {
    const { notify } = await import('~/composables/ui/useNotice');
    const w = mount(NoticeHost);
    notify('Falhou', 'error');
    notify('Falhou', 'error');
    await w.vm.$nextTick();
    expect(w.findAll('.notice')).toHaveLength(1);
    expect(w.find('.notice').attributes('role')).toBe('alert');
    await w.find('.notice-close').trigger('click');
    expect(w.findAll('.notice')).toHaveLength(0);
  });
});
