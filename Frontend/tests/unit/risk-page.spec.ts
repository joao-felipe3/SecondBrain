import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  boardSummary,
  impactLabel,
  probabilityLabel,
  signalSentence,
  sortByWeight,
  type Risk,
  type RiskBoard,
} from '~/features/projects/composables/useRisks';

const calls: Array<{ method: string; url: string; body?: any }> = [];
const responses = new Map<string, unknown>();
// a pesquisa na web do pré-mortem passa pelo cliente HTTP único (plannerApi)
const researchApi = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: async (url: string, opts: { body?: unknown }) => researchApi.post(url, opts.body),
}));
vi.mock('~/composables/api', () => ({
  useApi: (url: string) => {
    const reply = (method: string) => async (body?: unknown) => {
      calls.push({ method, url, body });
      return { data: responses.get(`${method} ${url}`) ?? {}, error: null };
    };
    return { get: reply('GET'), post: reply('POST'), patch: reply('PATCH'), remove: reply('DELETE') };
  },
}));

import RiskPage from '~/features/projects/components/pages/RiskPage.vue';
import RiskResponseDialog from '~/features/projects/components/dialogs/RiskResponseDialog.vue';

const risk = (over: Partial<Risk> = {}): Risk => ({
  _id: 'r1',
  projectId: 'p1',
  description: 'Abandonar o estudo por falta de progresso',
  probability: 50,
  impact: 5,
  severity: 'média',
  trigger: 'Duas semanas sem sessão',
  mitigationPlan: 'Estudar 15 minutos por dia',
  status: 'identificado',
  source: 'ai',
  suggestedResponse: 'watch',
  signal: { metric: 'weeks_without_session', threshold: 0, weeks: 2 },
  ...over,
});

const board: RiskBoard = {
  packages: [{ id: 'pk1', name: 'Prática de Fala' }],
  weeklyHours: 4,
  items: [
    { risk: risk(), bucket: 'decide', reading: null },
    {
      risk: risk({ _id: 'r2', description: 'Poucas horas', response: 'watch', status: 'mitigando' }),
      bucket: 'triggered',
      reading: { state: 'triggered', detail: '1,5 de 4 h nos últimos 7 dias.' },
    },
    {
      risk: risk({
        _id: 'r3',
        description: 'Não lembrar o vocabulário',
        response: 'watch',
        status: 'mitigando',
      }),
      bucket: 'triggered',
      reading: { state: 'ask', detail: 'Isso aconteceu?' },
    },
    {
      risk: risk({ _id: 'r4', description: 'Risco antigo', status: 'resolvido' }),
      bucket: 'closed',
      reading: null,
    },
  ],
};

const open = async () => {
  responses.set('GET /projects/p1/risks/board', board);
  const w = mount(RiskPage, { props: { project: { _id: 'p1' } as any, editing: false } });
  await flushPromises();
  return w;
};

describe('useRisks', () => {
  it('probabilidade, impacto e sinal em palavras', () => {
    expect(probabilityLabel(75)).toBe('Muito provável (75%)');
    expect(impactLabel(4)).toBe('Impacto grande (4/5)');
    expect(signalSentence({ metric: 'weekly_hours', threshold: 2.5, weeks: 2 })).toBe(
      'Disparo se eu ficar 2 semana(s) abaixo de 2,5 h.',
    );
    expect(signalSentence({ metric: 'manual', threshold: 0, weeks: 3 })).toContain('a cada 3');
  });

  it('mais graves primeiro e resumo do quadro', () => {
    const sorted = sortByWeight([
      { risk: risk({ _id: 'a', severity: 'baixa' }) },
      { risk: risk({ _id: 'b', severity: 'alta' }) },
    ]);
    expect(sorted.map((i) => i.risk._id)).toEqual(['b', 'a']);
    expect(boardSummary(board.items)).toBe('2 pedem atenção · 1 para decidir.');
  });
});

describe('Registro de Riscos (página)', () => {
  beforeEach(() => {
    calls.length = 0;
    responses.clear();
  });

  it('agrupa: atenção primeiro, decidir depois e o arquivo recolhido', async () => {
    const w = await open();
    const titles = w.findAll('.group-title').map((t) => t.text());
    expect(titles).toEqual(['🔔 Pede atenção (2)', '🧭 Decidir (1)', '🗄️ Aceitos e resolvidos (1)']);
    expect(w.text()).toContain('1,5 de 4 h nos últimos 7 dias.');
    expect(w.text()).not.toContain('Risco antigo');
    await w.find('.group-closed .group-head').trigger('click');
    expect(w.text()).toContain('Risco antigo');
    // não existe mais o botão único "Virar tarefa"
    expect(w.text()).not.toContain('Virar tarefa');
  });

  it('pergunta manual: responder "sim" avisa o backend', async () => {
    const w = await open();
    await w.find('.act-yes').trigger('click');
    await flushPromises();
    expect(calls.find((c) => c.url.endsWith('/check'))).toMatchObject({
      url: '/projects/p1/risks/r3/check',
      body: { happened: true },
    });
  });

  it('sinal disparado: fazer a ação agora cria a tarefa; "já tratei" descansa o sinal', async () => {
    const w = await open();
    await w.find('.act-now').trigger('click');
    await flushPromises();
    expect(calls.find((c) => c.url.endsWith('r2/respond'))?.body).toEqual({ response: 'once' });

    await w.find('.act-handled').trigger('click');
    await flushPromises();
    expect(calls.filter((c) => c.url.endsWith('r2/check')).at(-1)?.body).toEqual({
      happened: false,
    });
  });

  it('avalia sem mandar texto fixo', async () => {
    const w = await open();
    await w.find('.assess-btn').trigger('click');
    await flushPromises();
    const assess = calls.find((c) => c.url === '/projects/p1/assess-risks');
    expect(JSON.stringify(assess?.body)).toBe('{}');
  });
});

describe('RiskResponseDialog', () => {
  beforeEach(() => {
    calls.length = 0;
    responses.clear();
  });

  const dialog = (over: Partial<Risk> = {}) =>
    mount(RiskResponseDialog, {
      props: { projectId: 'p1', risk: risk(over), packages: board.packages, weeklyHours: 4 },
    });
  const confirm = (w: ReturnType<typeof dialog>) => w.find('.confirm-btn');

  it('pré-mortem: pesquisa os riscos reais e a avaliação passa useResearch só se a pesquisa for usada', async () => {
    researchApi.post.mockResolvedValue({
      method: '**Desistência** por falta de feedback.',
      sources: [{ title: 'forum.com', url: 'https://forum.com/x' }],
      cached: false,
    });
    const w = await open();
    await w.find('[data-testid="research-toggle"]').trigger('click');
    await w.find('[data-testid="research-run"]').trigger('click');
    await flushPromises();

    expect(researchApi.post).toHaveBeenCalledWith('/projects/p1/plan-research', {
      objective: '',
      kind: 'premortem',
    });
    expect(w.find('[data-testid="research-text"]').text()).toContain('Desistência');

    await w.find('.assess-btn').trigger('click');
    await flushPromises();
    const withResearch = calls.filter((c) => c.url === '/projects/p1/assess-risks').at(-1);
    expect(withResearch?.body).toEqual({ useResearch: true });

    await w.find('[data-testid="research-use"]').setValue(false);
    await w.find('.assess-btn').trigger('click');
    await flushPromises();
    expect(calls.filter((c) => c.url === '/projects/p1/assess-risks').at(-1)?.body).toEqual({});
  });

  it('começa na resposta sugerida e vigia o sinal editado', async () => {
    const w = dialog();
    expect(w.find('.resp-option.is-selected').text()).toContain('Se acontecer, faço');
    await w.find('select.signal-metric').setValue('weekly_hours');
    await w.find('input.signal-threshold').setValue('3');
    await confirm(w).trigger('click');
    await flushPromises();
    expect(calls.at(-1)).toMatchObject({
      url: '/projects/p1/risks/r1/respond',
      body: { response: 'watch', signal: { metric: 'weekly_hours', threshold: 3, weeks: 2 } },
    });
    expect(w.emitted('done')).toBeTruthy();
  });

  it('hábito e aceitar mandam seus dados', async () => {
    const w = dialog();
    const option = (text: string) => w.findAll('.resp-option').find((o) => o.text().includes(text))!;
    await option('Virar hábito').trigger('click');
    await w.find('select.habit-frequency').setValue('daily');
    await confirm(w).trigger('click');
    await flushPromises();
    expect(calls.at(-1)!.body).toEqual({ response: 'habit', frequency: 'daily' });

    await option('Aceitar').trigger('click');
    await w.find('input.accept-weeks').setValue('6');
    await confirm(w).trigger('click');
    await flushPromises();
    expect(calls.at(-1)!.body).toEqual({ response: 'accept', reviewWeeks: 6 });
  });

  it('ajustar o plano: exige a prévia antes de aplicar e aplica antes de registrar', async () => {
    responses.set('POST /projects/p1/waves/spread', {
      changed: true,
      firstWaveBefore: 30,
      firstWaveAfter: 2,
      longestGapBefore: 10,
      longestGapAfter: 3,
      wavesAffected: 20,
      newPieces: 0,
      maxWaveHoursBefore: 30,
      maxWaveHoursAfter: 31,
    });
    const w = dialog({ suggestedResponse: 'plan' });
    expect(confirm(w).attributes('disabled')).toBeDefined();

    await w.find('select.plan-package').setValue('pk1');
    await w.find('.preview-btn').trigger('click');
    await flushPromises();
    expect(calls.at(-1)!.body).toEqual({ packageIds: ['pk1'], apply: false });
    expect(w.text()).toContain('Passa a começar na Onda 2');

    await confirm(w).trigger('click');
    await flushPromises();
    expect(calls.map((c) => c.url).slice(-2)).toEqual([
      '/projects/p1/waves/spread',
      '/projects/p1/risks/r1/respond',
    ]);
    expect(calls.at(-2)!.body).toEqual({ packageIds: ['pk1'], apply: true });
  });

  it('rever horas: mostra o novo término e deixa atualizar o prazo', async () => {
    responses.set('POST /projects/p1/weekly-hours', {
      currentWeekly: 4,
      newWeekly: 2,
      deadline: '2027-03-01T12:00:00.000Z',
      newFinish: '2027-11-10T12:00:00.000Z',
      newDeadline: '2027-11-30T12:00:00.000Z',
    });
    const w = dialog({ suggestedResponse: 'plan' });
    await w.find('.tab-hours').trigger('click');
    await w.find('input.plan-hours').setValue('2');
    await w.find('.preview-btn').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('30/11/2027');

    await confirm(w).trigger('click');
    await flushPromises();
    expect(calls.at(-2)!.body).toEqual({ weeklyHours: 2, updateDeadline: true, apply: true });
  });
});
