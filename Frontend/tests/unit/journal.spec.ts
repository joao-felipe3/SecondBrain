// Diário de treino (Fase 15B, Fatia 1): textos, linha do tempo, nota da sessão e a pergunta opcional ao terminar.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ref } from 'vue';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
const settings = vi.hoisted(() => ({ rpePromptEnabled: true }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    patch: (body: unknown) => http.patch(path, body),
  }),
}));
vi.mock('~/composables/useSettings', () => ({ useSettings: () => ({ effective: ref(settings) }) }));
vi.mock('~/composables/ui/useNotice', () => ({ notify: vi.fn() }));

import TrainingLog from '~/features/journal/components/TrainingLog.vue';
import { offerQualityFor, skipQualityOf, useSessionQuality } from '~/composables/useSessionQuality';
import {
  byDay,
  dayTotal,
  entryText,
  noteLines,
  storyLines,
  type JournalEntry,
  type TaskStory,
} from '~/features/journal/utils/journal';

const ok = (data: unknown) => Promise.resolve({ data, error: null });
const fail = () => Promise.resolve({ data: null, error: { status: 500 } });
const entry = (extra: Partial<JournalEntry> = {}): JournalEntry => ({
  id: 's1',
  day: '2026-12-22',
  kind: 'focus',
  timed: true,
  task: { id: 't1', name: 'Escrever o relatório' },
  startedAt: new Date(2026, 11, 22, 9, 10).toISOString(),
  endedAt: new Date(2026, 11, 22, 9, 35).toISOString(),
  minutes: 25,
  completed: true,
  interruptions: 0,
  switchReason: null,
  rpe: null,
  quality: null,
  ratable: true,
  ...extra,
});
const story = (extra: Partial<TaskStory> = {}): TaskStory => ({
  createdAt: new Date(2026, 11, 1, 12).toISOString(),
  startedAt: null,
  concludedAt: null,
  plannedMinutes: 100,
  minutes: 200,
  sessions: 5,
  days: 1,
  interruptions: 1,
  stopped: 0,
  pauses: { count: 2, minutes: 65 },
  postponeCount: 3,
  postpones: [
    {
      at: new Date(2026, 11, 5, 12).toISOString(),
      from: new Date(2026, 11, 6, 12).toISOString(),
      to: new Date(2026, 11, 9, 12).toISOString(),
    },
  ],
  ...extra,
});

beforeEach(() => {
  http.get.mockReset();
  http.patch.mockReset();
  settings.rpePromptEnabled = true;
  useSessionQuality().dismiss();
});

describe('textos do diário', () => {
  it('separa o tempo do cronômetro do confirmado depois', () => {
    const days = byDay([
      entry(),
      entry({ id: 's2', timed: false, kind: 'tracked', minutes: 90 }),
      entry({ id: 's3', day: '2026-12-21' }),
    ]);
    expect(days.map((day) => day.entries.length)).toEqual([2, 1]);
    expect(dayTotal(days[0]!)).toBe('25 min no cronômetro · 1 h 30 min confirmados depois');
  });

  it('descreve a sessão só com o que aconteceu', () => {
    expect(entryText(entry())).toBe('09:10 às 09:35 · Foco · 25 min');
    expect(entryText(entry({ interruptions: 2, rpe: 7, completed: false }))).toBe(
      '09:10 às 09:35 · Foco · 25 min · 2 interrupções · parou antes da hora · esforço 7 de 10',
    );
    expect(entryText(entry({ completed: false, switchReason: 'blocked' }))).toContain(
      'parou por travar',
    );
    // o trabalho sem cronômetro não "para antes da hora"
    expect(entryText(entry({ timed: false, kind: 'tracked', completed: false }))).toBe(
      '09:10 às 09:35 · Sem cronômetro · 25 min',
    );
  });

  it('mostra o que foi anotado ao terminar, só os campos preenchidos', () => {
    expect(noteLines(entry())).toEqual([]);
    const notes = { progress: 'Fechei a tabela', nextStep: 'Abrir a seção 3', blocker: null };
    expect(noteLines(entry({ notes }))).toEqual([
      'Avanço: Fechei a tabela',
      'Próximo passo: Abrir a seção 3',
    ]);
  });

  it('conta a história da tarefa e avisa dos adiamentos sem data', () => {
    expect(storyLines(story())).toEqual([
      'Criada em 01/12.',
      '3 h 20 min em 5 sessões e 1 dia, com 1 h 40 min no plano.',
      '2 pausas entre sessões, 1 h 5 min ao todo.',
      '1 interrupção.',
      'Adiada em 05/12, de 06/12 para 09/12.',
      '2 adiamentos sem data, de antes deste diário.',
    ]);
  });
});

describe('TrainingLog', () => {
  const open = async () => {
    const wrapper = mount(TrainingLog);
    await flushPromises();
    return wrapper;
  };
  const press = async (wrapper: Awaited<ReturnType<typeof open>>, text: string) => {
    const found = wrapper
      .findAll('button')
      .find((b) => b.text() === text || b.attributes('aria-label') === text);
    await found!.trigger('click');
    await flushPromises();
  };

  it('busca as semanas anteriores sem repetir sessão', async () => {
    http.get.mockImplementation((path: string) =>
      path === '/journal'
        ? ok({ entries: [entry()], next: '2026-11-30' })
        : ok({ entries: [entry(), entry({ id: 's0', day: '2026-11-30' })], next: null }),
    );
    const wrapper = await open();
    await press(wrapper, 'Ver semanas anteriores');
    expect(http.get).toHaveBeenLastCalledWith('/journal?to=2026-11-30');
    expect(wrapper.findAll('.entry')).toHaveLength(2);
    expect(wrapper.text()).not.toContain('Ver semanas anteriores');
  });

  it('dá e apaga a nota; sessão curta não pede; no erro, nada muda', async () => {
    http.get.mockImplementation(() =>
      ok({ entries: [entry(), entry({ id: 's2', ratable: false })], next: null }),
    );
    const wrapper = await open();
    expect(wrapper.findAll('.scale')).toHaveLength(1);
    http.patch.mockImplementation(() => ok({}));
    await press(wrapper, '4 de 5, boa');
    expect(http.patch).toHaveBeenLastCalledWith('/journal/sessions/s1/quality', { quality: 4 });
    expect(wrapper.find('.is-on').text()).toBe('4');
    http.patch.mockImplementation(fail);
    await press(wrapper, '4 de 5, boa');
    expect(http.patch).toHaveBeenLastCalledWith('/journal/sessions/s1/quality', { quality: null });
    expect(wrapper.find('.is-on').text()).toBe('4');
    expect(wrapper.text()).toContain('Não foi possível');
  });

  it('abre a história da tarefa e fecha no segundo toque', async () => {
    http.get.mockImplementation((path: string) =>
      path === '/journal' ? ok({ entries: [entry()], next: null }) : ok(story()),
    );
    const wrapper = await open();
    await press(wrapper, 'História da tarefa');
    expect(http.get).toHaveBeenLastCalledWith('/journal/tasks/t1');
    expect(wrapper.find('.story').text()).toContain('Criada em 01/12.');
    await press(wrapper, 'História da tarefa');
    expect(wrapper.find('.story').exists()).toBe(false);
  });
});

describe('a pergunta ao fim da sessão', () => {
  const record = (extra: object = {}) =>
    ({
      kind: 'focus',
      taskId: 't1',
      actualSeconds: 1500,
      endedAt: new Date().toISOString(),
      ...extra,
    }) as never;
  const asked = () => useSessionQuality().prompt.value?.sessionId ?? null;

  it('só vale para sessão recente, de 25 min ou mais, com a pergunta ligada', () => {
    offerQualityFor({ _id: 'a' }, record({ actualSeconds: 1499 }));
    offerQualityFor({ _id: 'a' }, record({ kind: 'long-break' }));
    offerQualityFor({ _id: 'a' }, record({ endedAt: new Date(Date.now() - 3_600_000).toISOString() }));
    offerQualityFor(undefined, record());
    settings.rpePromptEnabled = false;
    offerQualityFor({ _id: 'a' }, record());
    expect(asked()).toBeNull();
    settings.rpePromptEnabled = true;
    offerQualityFor({ _id: 'a' }, record());
    expect(asked()).toBe('a');
  });

  it('não pergunta da sessão que terminou com a tarefa concluída, só da seguinte', () => {
    offerQualityFor({ _id: 'a' }, record());
    skipQualityOf('outra');
    expect(asked()).toBe('a');
    skipQualityOf('t1');
    expect(asked()).toBeNull();
    offerQualityFor({ _id: 'b' }, record({ endedAt: new Date(Date.now() - 1000).toISOString() }));
    expect(asked()).toBeNull();
    offerQualityFor({ _id: 'c' }, record({ endedAt: new Date(Date.now() + 1000).toISOString() }));
    expect(asked()).toBe('c');
  });

  it('responder guarda a nota e fecha', async () => {
    http.patch.mockImplementation(() => ok({}));
    // outra tarefa: a 't1' foi concluída no teste anterior, talvez neste mesmo milissegundo
    offerQualityFor({ _id: 'a' }, record({ taskId: 't2' }));
    await useSessionQuality().answer(5);
    expect(http.patch).toHaveBeenCalledWith('/journal/sessions/a/quality', { quality: 5 });
    expect(asked()).toBeNull();
  });
});
