import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '~/composables/api';
import { answerConfirm } from '~/composables/ui/useConfirm';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import type { StudyModule, StudyProject, TrackProject } from '~/features/academy/academy.types';
import { linkText } from '~/features/academy/academy.types';
import AcademyProjectLine from '~/features/academy/components/AcademyProjectLine.vue';
import StudyProjectPanel from '~/features/academy/components/StudyProjectPanel.vue';
import { syncGroups } from '~/features/academy/composables/useStudyProject';
import { forecastSentence, type PaceForecast } from '~/features/projects/composables/usePace';

const calls: Array<{ method: string; url: string; body?: unknown }> = [];
const replies = new Map<string, unknown>();
vi.mock('~/composables/api', async (original) => {
  const { ApiError, apiErrorMessage } = await original<typeof import('~/composables/api')>();
  return {
    ApiError,
    apiErrorMessage,
    useApi: (url: string) => {
      const reply = (method: string) => async (body?: unknown) => {
        calls.push({ method, url, body });
        const answer = replies.get(`${method} ${url}`) ?? null;
        return answer instanceof Error ? { data: null, error: answer } : { data: answer, error: null };
      };
      return { get: reply('GET'), post: reply('POST'), patch: reply('PATCH'), remove: reply('DELETE') };
    },
  };
});

const BASE = '/academy/projects/p1';
const unit = (id: string, minutes = 120) => ({
  key: `task:${id}`,
  taskId: id,
  packageId: null,
  title: `Capítulo ${id}`,
  minutes,
  done: false,
});
const emptySync: StudyProject['sync'] = {
  add: [],
  link: [],
  change: [],
  drop: [],
  left: 0,
  skipped: 0,
  count: 0,
  fingerprint: 'f0',
};
const view = (over: Partial<StudyProject> = {}): StudyProject => ({
  state: 'suggested',
  declined: false,
  project: { id: 'p1', name: 'Cristianismo Puro e Simples', weeklyHours: 7 },
  track: null,
  sync: { ...emptySync, add: [unit('1'), unit('2', 90)], count: 2, fingerprint: 'f1' },
  privacy: {
    allowAi: true,
    shareBackground: true,
    shareStudyHistory: false,
    allowWebResearch: false,
    useMyNotes: false,
  },
  ...over,
});
const linked = (over: Partial<StudyProject> = {}) =>
  view({
    state: 'linked',
    track: {
      id: 't1',
      title: 'Cristianismo Puro e Simples',
      connected: true,
      completedModules: 1,
      totalModules: 3,
      next: { id: 'm2', title: 'Capítulo 2' },
      dueCards: 0,
      quizzes: { total: 0, open: 0, lastScore: null },
      notes: [],
    },
    sync: emptySync,
    ...over,
  });

const dialogStubs = {
  VDialog: { template: '<div class="dialog"><slot /></div>' },
  VCard: { template: '<div><slot /></div>' },
  VCardTitle: { template: '<h3><slot /></h3>' },
  VCardText: { template: '<div><slot /></div>' },
  VCardActions: { template: '<div><slot /></div>' },
  VBtn: { template: '<button><slot /></button>' },
  NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] },
};
async function open(data: unknown) {
  replies.set(`GET ${BASE}`, data);
  const panel = mount(StudyProjectPanel, {
    props: { projectId: 'p1' },
    global: { stubs: dialogStubs },
  });
  await flushPromises();
  return panel;
}
const press = async (panel: Awaited<ReturnType<typeof open>>, text: string) => {
  const button = panel.findAll('button').find((item) => item.text() === text);
  expect(button, `botão "${text}"`).toBeTruthy();
  await button!.trigger('click');
  await flushPromises();
};
const sent = (method: string) => calls.filter((call) => call.method === method);

beforeEach(() => {
  calls.length = 0;
  replies.clear();
  clearNotices();
});

describe('o projeto de estudo na Visão Geral', () => {
  it('não mostra nada em projeto que não é de estudo, nem sem resposta do servidor', async () => {
    expect((await open(view({ state: 'none' }))).text()).toBe('');
    expect((await open(new Error('fora do ar'))).text()).toBe('');
    expect((await open({})).text()).toBe('');
  });

  it('pergunta, mostra como fica e só cria depois de confirmar', async () => {
    const panel = await open(view());
    expect(panel.text()).toContain('Parece um projeto de estudo');
    await press(panel, 'Ver como fica');
    expect(panel.text()).toContain('nasce com 2 módulos, um para cada tarefa');
    expect(panel.text()).toContain('3h 30min');
    expect(sent('POST')).toHaveLength(0);

    await panel.get('textarea').setValue(' Já li até a metade ');
    const [allowAi, background] = panel.findAll<HTMLInputElement>('input[type="checkbox"]');
    await background!.setValue(false);
    expect(allowAi!.element.checked).toBe(true);
    replies.set(`POST ${BASE}/track`, linked());
    await press(panel, 'Criar trilha');

    expect(sent('POST')).toEqual([
      {
        method: 'POST',
        url: `${BASE}/track`,
        body: {
          currentBackground: 'Já li até a metade',
          weeklyHours: 7,
          privacy: {
            allowAi: true,
            shareBackground: false,
            shareStudyHistory: false,
            allowWebResearch: false,
            useMyNotes: false,
          },
        },
      },
    ]);
    expect(panel.find('.dialog').exists()).toBe(false);
    expect(panel.text()).toContain('1 de 3 módulos');
    expect(panel.get('.project-study-btn').attributes('href')).toBe('/academy?trilha=t1&modulo=m2');
    expect(panel.emitted('changed')).toHaveLength(1);
    expect(useNotices().notices.value.at(-1)?.text).toBe('Trilha criada na Academia.');
  });

  it('leva ao próximo módulo, aos cartões, aos quizzes e às anotações', async () => {
    const track = linked().track!;
    const panel = await open(
      linked({
        track: {
          ...track,
          dueCards: 4,
          quizzes: { total: 2, open: 0, lastScore: 80 },
          notes: [{ moduleId: 'm1', title: 'Capítulo 1', excerpt: 'A lei moral…' }],
        },
      }),
    );
    const tiles = panel.get('.project-study-tiles');
    expect(tiles.text()).toContain('4 a revisar');
    expect(tiles.text()).toContain('último 80%');
    expect(tiles.findAll('a').map((link) => link.attributes('href'))).toEqual([
      '/academy?trilha=t1&abrir=cartoes',
      '/academy?trilha=t1&abrir=quizzes',
    ]);

    expect(panel.find('.project-study-notes').exists()).toBe(false);
    await tiles.get('button').trigger('click');
    const note = panel.get('.project-study-notes a');
    expect(note.text()).toContain('A lei moral…');
    expect(note.attributes('href')).toBe('/academy?trilha=t1&modulo=m1');
  });

  it('com tudo estudado e nada guardado, sobra a porta da trilha', async () => {
    const panel = await open(linked({ track: { ...linked().track!, next: null } }));
    expect(panel.find('.project-study-btn').exists()).toBe(false);
    expect(panel.get('.project-study-tiles').text()).toContain('em dia');
    expect(panel.get('.project-study-tiles button').attributes('disabled')).toBeDefined();
    expect(panel.get('a.project-study-link').attributes('href')).toBe('/academy?trilha=t1');
  });

  it('quem disse que não quer fica só com a porta aberta', async () => {
    const panel = await open(view({ state: 'study' }));
    replies.set(`POST ${BASE}/decline`, view({ state: 'study', declined: true }));
    await press(panel, 'Agora não');
    expect(panel.text()).toBe('Estudar este projeto na Academia');
  });

  it('mostra o que mudou no plano e avisa quando ele mudou de novo', async () => {
    const changed = linked({
      sync: {
        ...emptySync,
        change: [{ moduleId: 'm1', title: 'Capítulo 1', newTitle: 'Capítulo um', minutes: 45 }],
        drop: [
          { moduleId: 'm2', title: 'Capítulo 2', keeps: true },
          { moduleId: 'm3', title: 'Capítulo 3', keeps: false },
        ],
        count: 3,
        fingerprint: 'f2',
      },
    });
    const panel = await open(changed);
    expect(panel.text()).toContain('3 mudanças do projeto ainda não estão na trilha');
    await press(panel, 'Conferir');
    expect(panel.text()).toContain('vira “Capítulo um” · 45 min');
    expect(panel.text()).toContain('fica na trilha, porque tem estudo');
    expect(panel.text()).toContain('sai, ainda sem estudo');

    const conflict = 'O projeto mudou enquanto você olhava.';
    replies.set(`POST ${BASE}/sync`, new ApiError(conflict, 409, null, false, conflict));
    await press(panel, 'Atualizar trilha');
    expect(sent('POST')[0]!.body).toEqual({ fingerprint: 'f2' });
    expect(panel.get('[role="alert"]').text()).toContain('mudou');
    expect(panel.find('.dialog').exists()).toBe(true);
    expect(panel.emitted('changed')).toBeUndefined();

    replies.set(`POST ${BASE}/sync`, linked());
    await press(panel, 'Atualizar trilha');
    expect(panel.find('.dialog').exists()).toBe(false);
  });

  it('soltar a trilha pede confirmação', async () => {
    const panel = await open(linked());
    await press(panel, 'Soltar a trilha');
    answerConfirm(false);
    await flushPromises();
    expect(sent('DELETE')).toHaveLength(0);

    replies.set(`DELETE ${BASE}/track`, view({ state: 'study', declined: true }));
    await press(panel, 'Soltar a trilha');
    answerConfirm(true);
    await flushPromises();
    expect(sent('DELETE')).toHaveLength(1);
    expect(panel.text()).toBe('Estudar este projeto na Academia');
  });

  it('a trilha que só aponta para o projeto é ligada sem perguntar a base de novo', async () => {
    const panel = await open(
      linked({
        track: { ...linked().track!, connected: false },
        sync: {
          ...emptySync,
          link: [{ moduleId: 'm1', title: 'Capítulo 1', reopens: true }],
          count: 1,
        },
      }),
    );
    await press(panel, 'Ver como fica');
    expect(panel.find('textarea').exists()).toBe(false);
    expect(panel.text()).toContain('reabre, porque a tarefa está aberta');
    replies.set(`POST ${BASE}/track`, linked());
    await press(panel, 'Ligar ao projeto');
    expect(sent('POST')[0]!.body).toEqual({});
  });

  it('sem mudança, não há grupos para conferir', () => {
    expect(syncGroups(emptySync)).toEqual([]);
  });
});

describe('o projeto visto da Academia', () => {
  const forecast: PaceForecast = {
    totalHours: 54,
    doneHours: 4,
    remainingHours: 50,
    weeklyPlanned: 7,
    reviewWeekly: 0.5,
    weeklyActual: null,
    deadline: '2027-03-31T12:00:00.000Z',
    finishAtPlannedPace: '2027-02-24T12:00:00.000Z',
    finishAtActualPace: null,
    slackWeeksPlanned: 5,
    slackWeeksActual: null,
    requiredWeekly: 4,
    status: 'on_track',
    currentWave: null,
  };
  const info: TrackProject = {
    project: { id: 'p1', name: 'Cristianismo' },
    connected: true,
    forecast,
    minutes: { m1: 50 },
    looseMinutes: 90,
    pending: 2,
    materials: [],
  };
  const line = (over: Partial<TrackProject> = {}) =>
    mount(AcademyProjectLine, {
      props: { info: { ...info, ...over } },
      global: { stubs: dialogStubs },
    });

  it('a previsão conta as revisões dos cartões', () => {
    expect(forecastSentence(forecast)).toContain('(7h/semana, com 0,5h delas em revisão de cartões)');
    expect(forecastSentence({ ...forecast, reviewWeekly: 0 })).toContain('(7h/semana)');
  });

  it('diz o prazo, o tempo sem módulo e o que falta conferir', () => {
    const text = line().text();
    expect(text).toContain('5 semanas de folga');
    expect(text).toContain('1h 30min registradas no projeto, sem módulo.');
    expect(text).toContain('2 mudanças do projeto');
    expect(line().get('a').attributes('href')).toBe('/projects?projectId=p1');
    expect(line({ connected: false }).text()).toContain('ainda não acompanham as tarefas');
  });

  it('o módulo ligado diz que conclui a tarefa e quanto já foi estudado', () => {
    const mod = { id: 'm1', link: { taskId: 't', packageId: null } } as unknown as StudyModule;
    expect(linkText(mod, info)).toBe(
      'Ligado a uma tarefa do projeto: concluir aqui conclui a tarefa. 50 min de estudo até agora.',
    );
    const pack = { id: 'm9', link: { taskId: null, packageId: 'x' } } as unknown as StudyModule;
    expect(linkText(pack, info)).toContain('conclui as tarefas dele');
  });
});
