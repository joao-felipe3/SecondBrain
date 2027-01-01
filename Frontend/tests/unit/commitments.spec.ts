// Fase 17B, item 3: compromisso com hora no calendário.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import {
  commitmentHours,
  commitmentItems,
  groupByDay,
  type Commitment,
} from '~/features/calendar/composables/calendarDays';
import {
  resetCalendarFilters,
  useCalendarFilters,
} from '~/features/calendar/composables/useCalendarFilters';
import { useCalendar } from '~/features/calendar/composables/useCalendar';
import {
  choiceOf,
  noticeChoices,
  repeatChoices,
  repeatText,
  type CommitmentRepeat,
} from '~/features/calendar/composables/commitmentRepeat';
import CalendarRoom from '~/features/calendar/components/CalendarRoom.vue';
import CommitmentCard from '~/features/calendar/components/CommitmentCard.vue';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApiResource: () => ({ list: () => Promise.resolve({ data: [], error: null }) }),
  useApi: (path: string) => ({
    get: () => api.get(path),
    post: (body: unknown) => api.post(path, body),
    patch: (body: unknown) => api.patch(path, body),
    remove: () => api.remove(path),
  }),
}));
vi.mock('~/composables/api/useTasksApi', () => ({
  useTasksApi: () => ({
    list: () => Promise.resolve({ data: [], error: null }),
    fetchHabitsDashboard: vi.fn().mockResolvedValue({ data: null, error: null }),
  }),
}));
const nav = vi.hoisted(() => ({ query: {} as Record<string, string>, replace: vi.fn() }));
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: nav.query }),
  useRouter: () => ({ push: vi.fn(), replace: nav.replace }),
}));
vi.mock('~/composables/audio/useGuildAudio', () => ({
  useGuildAudio: () => ({ playPaperFlipSound: vi.fn(), playWaxStampSound: vi.fn() }),
}));

const TODAY = '2026-12-16';
const dentist: Commitment = {
  id: 'c1',
  name: 'Dentista',
  date: TODAY,
  startMinute: 840,
  durationMinutes: 60,
  place: 'Rua das Flores, 10',
  note: null,
  noticeMinutes: 60,
  repeat: null,
  startsOn: TODAY,
  exceptions: [],
};
/** Uma ocorrência do meio de uma série. */
const therapy: Commitment = {
  ...dentist,
  id: 's1',
  name: 'Terapia',
  repeat: { unit: 'week', every: 1, day: 2, until: null },
  startsOn: '2026-12-02',
  exceptions: ['2026-12-09'],
};
let saved: Commitment[];
let wrapper: VueWrapper | null = null;

beforeEach(() => {
  setActivePinia(createPinia());
  resetCalendarFilters();
  clearNotices();
  saved = [dentist];
  nav.query = {};
  nav.replace.mockReset();
  api.get.mockReset().mockImplementation(async (path: string) => ({
    data: path.startsWith('/commitments') ? saved : [],
    error: null,
  }));
  for (const fn of [api.post, api.patch, api.remove]) {
    fn.mockReset().mockResolvedValue({ data: {}, error: null });
  }
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 16, 10, 0));
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  resetPhoneLayout();
  vi.useRealTimers();
});

describe('contas do calendário', () => {
  it('fica no dia, antes das tarefas e na ordem do relógio', () => {
    const early = { ...dentist, id: 'c2', name: 'Aula', startMinute: 480 };
    const items = [
      { id: 't', kind: 'task' as const, day: TODAY, title: 'A', priority: 'high' as const },
      ...commitmentItems([dentist, early]),
      { id: 'd', kind: 'deadline' as const, day: TODAY, title: 'Prazo' },
    ];
    expect(
      groupByDay(items)
        .get(TODAY)!
        .map((item) => item.title),
    ).toEqual(['Prazo', '08:00 Aula', '14:00 Dentista', 'A']);
  });

  it('diz o horário, também quando passa da meia-noite', () => {
    expect(commitmentHours(dentist)).toBe('14:00 às 15:00');
    expect(commitmentHours({ ...dentist, startMinute: 1380, durationMinutes: 120 })).toBe(
      '23:00 às 01:00',
    );
  });
});

describe('textos da repetição e do aviso', () => {
  const rule = (repeat: Partial<CommitmentRepeat>) =>
    ({ unit: 'week', every: 1, until: null, ...repeat }) as CommitmentRepeat;

  it('as opções falam do dia escolhido', () => {
    // 16/12/2026 é a 3ª quarta do mês
    const titles = repeatChoices(TODAY).map(({ title }) => title);
    expect(titles).toContain('Todo mês, no dia 16');
    expect(titles).toContain('Todo mês, na 3ª quarta');
    expect(repeatChoices('2027-01-31').map(({ title }) => title)).toContain(
      'Todo mês, no último domingo',
    );
  });

  it('reconhece as opções prontas e descreve as outras', () => {
    expect(choiceOf(null)).toBe('none');
    expect(choiceOf(rule({ every: 2 }))).toBe('two-weeks');
    expect(choiceOf(rule({ unit: 'day', every: 15 }))).toBe('custom');
    expect(repeatText(rule({}), TODAY)).toBe('Toda semana');
    expect(repeatText(rule({ unit: 'day', every: 15 }), TODAY)).toBe('A cada 15 dias');
    expect(repeatText(rule({ unit: 'month-weekday', every: 2 }), TODAY)).toBe(
      'A cada 2 meses, na 3ª quarta',
    );
    // cortada em fevereiro, a série ainda é do dia 31
    expect(repeatText(rule({ unit: 'month', day: 31 }), '2027-02-28')).toBe('Todo mês, no dia 31');
  });

  it('um aviso fora da lista continua à vista', () => {
    expect(noticeChoices(60)).toHaveLength(7);
    expect(noticeChoices(45).at(-1)).toEqual({ value: 45, title: '45 min antes' });
  });
});

describe('useCalendar', () => {
  it('pede o que está na tela e os próximos dias, e o filtro de projeto os esconde', async () => {
    const calendar = useCalendar();
    await calendar.load();
    expect(api.get).toHaveBeenCalledWith('/commitments?from=2026-11-29&to=2027-01-09');
    expect(calendar.itemsOf(TODAY).map((item) => item.title)).toEqual(['14:00 Dentista']);
    useCalendarFilters().state.projectFilter = 'p1';
    expect(calendar.itemsOf(TODAY)).toEqual([]);
  });

  it('apagar dá para desfazer: marca de novo com os mesmos dados', async () => {
    const calendar = useCalendar();
    await calendar.load();
    saved = [];
    await calendar.removeCommitment(dentist);
    expect(api.remove).toHaveBeenCalledWith('/commitments/c1');
    expect(calendar.itemsOf(TODAY)).toEqual([]);

    const notice = useNotices().notices.value.at(-1)!;
    expect(notice.text).toContain('Dentista');
    notice.action!.run();
    await flushPromises();
    const { id: _id, startsOn: _startsOn, ...fields } = dentist;
    expect(api.post).toHaveBeenCalledWith('/commitments', fields);
  });

  it('os dias de uma série são itens diferentes', () => {
    const ids = commitmentItems([therapy, { ...therapy, date: '2026-12-23' }]).map(({ id }) => id);
    expect(new Set(ids).size).toBe(2);
  });

  it('numa série, apaga só o que se pediu, e desfazer devolve o que ela perdeu', async () => {
    const calendar = useCalendar();
    await calendar.load();
    const undo = async () => {
      useNotices().notices.value.at(-1)!.action!.run();
      await flushPromises();
    };
    api.remove.mockResolvedValue({ data: { deleted: true, whole: false }, error: null });
    await calendar.removeCommitment(therapy, { on: TODAY, scope: 'one' });
    expect(api.remove).toHaveBeenLastCalledWith(`/commitments/s1?on=${TODAY}&scope=one`);
    await undo();
    expect(api.patch).toHaveBeenLastCalledWith('/commitments/s1', { exceptions: ['2026-12-09'] });

    await calendar.removeCommitment(therapy, { on: TODAY, scope: 'following' });
    await undo();
    expect(api.patch).toHaveBeenLastCalledWith('/commitments/s1', { repeat: therapy.repeat });

    // era o primeiro dia: o registro saiu inteiro, e volta desde o começo
    api.remove.mockResolvedValue({ data: { deleted: true, whole: true }, error: null });
    await calendar.removeCommitment(therapy, { on: TODAY, scope: 'following' });
    await undo();
    expect(api.post).toHaveBeenLastCalledWith(
      '/commitments',
      expect.objectContaining({
        date: '2026-12-02',
        repeat: therapy.repeat,
        exceptions: ['2026-12-09'],
      }),
    );
  });
});

describe('CommitmentCard', () => {
  const save = vi.fn();
  const erase = vi.fn();
  const open = (commitment: Commitment | null = null) =>
    (wrapper = mount(CommitmentCard, { props: { commitment, day: TODAY, save, erase } }));
  const set = (type: string, value: string, at = 0) =>
    wrapper!.findAll(`input[type="${type}"]`)[at]!.setValue(value);
  const submit = async () => {
    await wrapper!.get('form').trigger('submit');
    await flushPromises();
  };
  beforeEach(() => {
    save.mockReset().mockResolvedValue(null);
    erase.mockReset().mockResolvedValue(undefined);
  });

  it('mudar o começo leva o fim junto, e grava a duração', async () => {
    open();
    await set('text', ' Dentista ');
    await set('time', '14:00');
    expect((wrapper!.findAll('input[type="time"]')[1]!.element as HTMLInputElement).value).toBe('15:00');
    await set('time', '15:30', 1);
    await submit();
    expect(save).toHaveBeenCalledWith(
      {
        id: undefined,
        name: 'Dentista',
        date: TODAY,
        startMinute: 840,
        durationMinutes: 90,
        place: null,
        note: null,
        noticeMinutes: 60,
        repeat: null,
      },
      undefined,
    );
    expect(wrapper!.emitted('saved')).toEqual([[TODAY]]);
  });

  it('fim antes do começo é no dia seguinte', async () => {
    open({ ...dentist, startMinute: 1320 });
    await set('time', '06:00', 1);
    expect(wrapper!.text()).toContain('8h, até o dia seguinte');
    await submit();
    expect(save.mock.calls[0]![0]).toMatchObject({ id: 'c1', durationMinutes: 480 });
  });

  it('sem nome ou com erro do servidor, fica aberto e diz o motivo', async () => {
    open();
    await submit();
    expect(wrapper!.get('[role="alert"]').text()).toContain('nome');
    expect(save).not.toHaveBeenCalled();
    save.mockResolvedValue('Sem conexão.');
    await set('text', 'Aula');
    await submit();
    expect(wrapper!.get('[role="alert"]').text()).toBe('Sem conexão.');
    expect(wrapper!.emitted('saved')).toBeUndefined();
  });
});

describe('CommitmentCard: repetição, lugar e aviso', () => {
  const save = vi.fn();
  const erase = vi.fn();
  const open = (commitment: Commitment | null = null) =>
    (wrapper = mount(CommitmentCard, { props: { commitment, day: TODAY, save, erase } }));
  const field = (label: string) => wrapper!.findAll('.field').find((el) => el.text().startsWith(label))!;
  const submit = async () => {
    await wrapper!.get('form').trigger('submit');
    await flushPromises();
  };
  beforeEach(() => {
    save.mockReset().mockResolvedValue(null);
    erase.mockReset().mockResolvedValue(undefined);
  });

  it('guarda lugar, anotação, aviso e a repetição escolhida, com fim', async () => {
    open();
    await field('O quê').get('input').setValue('Terapia');
    await field('Onde').get('input').setValue(' Sala 3 ');
    await field('Anotação').get('textarea').setValue('Levar o exame');
    await field('Avisar').get('select').setValue('10');
    await field('Repete').get('select').setValue('month-weekday');
    await field('Até').get('input').setValue('2027-06-30');
    await submit();
    expect(save.mock.calls[0]![0]).toMatchObject({
      place: 'Sala 3',
      note: 'Levar o exame',
      noticeMinutes: 10,
      repeat: { unit: 'month-weekday', every: 1, until: '2027-06-30' },
    });
  });

  it('"Outro intervalo" começa em 15 dias e recusa um número sem sentido', async () => {
    open();
    await field('O quê').get('input').setValue('Faxina');
    await field('Repete').get('select').setValue('custom');
    await field('A cada').get('input').setValue('0');
    await submit();
    expect(wrapper!.get('[role="alert"]').text()).toContain('1 a 99');
    expect(save).not.toHaveBeenCalled();
    await field('A cada').get('input').setValue('15');
    await submit();
    expect(save.mock.calls[0]![0].repeat).toEqual({ unit: 'day', every: 15, until: null });
  });

  it('numa série, muda só o dia aberto, a não ser que se peça dele em diante', async () => {
    open(therapy);
    expect(field('Repete')).toBeUndefined();
    await submit();
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 's1', date: TODAY, repeat: null }),
      { on: TODAY, scope: 'one' },
    );
    await wrapper!.findAll('.scope button')[1]!.trigger('click');
    expect((field('Repete').get('select').element as HTMLSelectElement).value).toBe('week');
    await submit();
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ repeat: { unit: 'week', every: 1, until: null } }),
      { on: TODAY, scope: 'following' },
    );
    await wrapper!.findAll('.actions .btn')[1]!.trigger('click');
    expect(erase).toHaveBeenCalledWith(therapy, { on: TODAY, scope: 'following' });
  });

  it('sem repetição, não pergunta o que mudar', () => {
    open(dentist);
    expect(wrapper!.find('.scope').exists()).toBe(false);
  });
});

describe('na sala', () => {
  const room = async () => {
    wrapper = mount(CalendarRoom, { global: { stubs: { teleport: true } } });
    await flushPromises();
    return wrapper;
  };

  it('no computador, a agenda abre o cartão, o novo e o que já existe', async () => {
    const page = await room();
    expect(page.get('.pip.is-commitment').attributes('title')).toBe('14:00 Dentista');
    await page.get('.agenda .add').trigger('click');
    expect(page.get('form[role="dialog"]').attributes('aria-label')).toBe('Novo compromisso');
    await page.get('.close').trigger('click');
    await page.get('.note.kind-commitment').trigger('click');
    expect(page.get('form[role="dialog"]').attributes('aria-label')).toBe('Compromisso: Dentista');
  });

  it('no celular, aparece no dia com o horário', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const page = await room();
    expect(page.get('[data-day="2026-12-16"]').attributes('aria-label')).toContain('1 compromisso');
    const card = page.findAll('.ph-card').find((el) => el.text().includes('Dentista'))!;
    expect(card.text()).toContain('14:00 às 15:00 · Rua das Flores, 10');
    await card.trigger('click');
    expect(page.find('form[role="dialog"]').exists()).toBe(true);
    vi.unstubAllGlobals();
  });

  it('o aviso abre o dia do compromisso', async () => {
    nav.query = { dia: '2026-12-21' };
    const page = await room();
    expect(page.get('[data-day="2026-12-21"]').classes().join(' ')).toContain('selected');
    expect(nav.replace).toHaveBeenCalledWith({ query: {} });
  });
});
