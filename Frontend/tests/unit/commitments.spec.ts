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
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ push: vi.fn() }) }));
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
};
let saved: Commitment[];
let wrapper: VueWrapper | null = null;

beforeEach(() => {
  setActivePinia(createPinia());
  resetCalendarFilters();
  clearNotices();
  saved = [dentist];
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
    const { id: _id, ...fields } = dentist;
    expect(api.post).toHaveBeenCalledWith('/commitments', fields);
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
    expect(save).toHaveBeenCalledWith({
      id: undefined,
      name: 'Dentista',
      date: TODAY,
      startMinute: 840,
      durationMinutes: 90,
    });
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
    expect(card.text()).toContain('14:00 às 15:00');
    await card.trigger('click');
    expect(page.find('form[role="dialog"]').exists()).toBe(true);
    vi.unstubAllGlobals();
  });
});
