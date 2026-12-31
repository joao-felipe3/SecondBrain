import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateRoomView from '~/features/relationships/components/PrivateRoomView.vue';
import {
  formatMinuteOfDay,
  type DateIdeaView,
  type NextWeekSpaceWarning,
  type ProtectedBlockView,
} from '~/features/relationships/dates-time.types';
import type { RelationshipPersonItem, VaultStatus } from '~/features/relationships/relationships.types';

const mockFetch = vi.fn();

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    fetch: mockFetch,
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    remove: vi.fn(),
  }),
}));

const NuxtLinkStub = {
  template: '<a :href="to"><slot /></a>',
  props: ['to'],
};

function makeStatus(overrides: Partial<VaultStatus> = {}): VaultStatus {
  return {
    initialized: true,
    unlocked: false,
    paused: false,
    autoLockMinutes: 10,
    discreteNotifications: true,
    offDateTreatsEnabled: true,
    biometricEnabled: false,
    biometricCredentialId: null,
    biometricLabel: null,
    dueDiscreteReminderCount: 0,
    discreteReminderText: null,
    ...overrides,
  };
}

function makePartner(): RelationshipPersonItem {
  return {
    id: 'person-1',
    role: 'partner',
    isPrimaryPartner: true,
    displayName: 'Marina',
    nickname: 'Mari',
    essentials: { sizes: ['37'], allergies: [], favorites: ['Café'], supportStyle: 'Calma' },
    circle: [],
    goals: [],
    notesSummary: '',
    createdAt: '2026-05-11T10:00:00Z',
    updatedAt: '2026-05-11T10:00:00Z',
  };
}

describe('Fase 20 — Fatia 3: Encontros, "Algo novo juntos", Energia e Tempo Protegido', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('formata minutos do dia corretamente', () => {
    expect(formatMinuteOfDay(0)).toBe('00:00');
    expect(formatMinuteOfDay(1170)).toBe('19:30');
    expect(formatMinuteOfDay(2000)).toBe('23:59');
  });

  it('exibe aviso de agenda da próxima semana, agenda tempo protegido "Reservado", busca sugestões por Energia e gerencia banco de encontros', async () => {
    const ideas: DateIdeaView[] = [];
    const blocks: ProtectedBlockView[] = [];
    let warning: NextWeekSpaceWarning = {
      shouldWarn: true,
      message: 'A próxima semana está bem cheia na agenda e sem bloco reservado.',
      busyDaysCount: 5,
      averageFreeMinutes: 80,
      scheduledProtectedCount: 0,
      suggestedSlots: [{ date: '2026-05-22', startMinute: 1170, freeMinutes: 150 }],
    };

    mockFetch.mockImplementation(
      (url: string, opts?: { method?: string; body?: Record<string, unknown> }) => {
        const method = opts?.method ?? 'GET';
        if (url === '/relationships/vault/status') return Promise.resolve(makeStatus());
        if (url === '/relationships/vault/unlock' && method === 'POST') {
          return Promise.resolve({
            vaultToken: 'tok-3',
            expiresAt: '2026-05-11T10:10:00Z',
            status: makeStatus({ unlocked: true }),
          });
        }
        if (url === '/relationships/people') return Promise.resolve([makePartner()]);
        if (url.startsWith('/relationships/notes')) return Promise.resolve([]);
        if (url.startsWith('/relationships/threads')) return Promise.resolve([]);
        if (url.startsWith('/relationships/care')) {
          return Promise.resolve({ items: [], pastHelpfulIdeas: [] });
        }
        if (url.startsWith('/relationships/dates')) return Promise.resolve([]);
        if (url.startsWith('/relationships/gifts')) return Promise.resolve({ ideas: [], history: [] });
        if (url.startsWith('/relationships/off-date-treat')) {
          return Promise.resolve({ enabled: true, suggestion: null });
        }
        if (url.startsWith('/relationships/date-ideas/suggestions') && method === 'GET') {
          return Promise.resolve({
            context: {
              date: '2026-05-22',
              energyScore: 65,
              energyLevel: 'medium',
              availableMinutes: 180,
              maxBudgetBrl: 150,
              weather: 'any',
              onlyNewTogether: true,
            },
            suggestions: ideas[0]
              ? [
                  {
                    idea: ideas[0],
                    totalMinutesWithTravel: 160,
                    score: 82,
                    reasons: ['Algo novo juntos', 'Combina com sua Energia atual'],
                    reservationReminder: 'Precisa de reserva.',
                    travelReminder: 'Conte ~20 min de ida e 20 min de volta.',
                  },
                ]
              : [],
          });
        }
        if (url.startsWith('/relationships/date-ideas') && method === 'GET') {
          return Promise.resolve(ideas);
        }
        if (url === '/relationships/date-ideas' && method === 'POST') {
          const created: DateIdeaView = {
            id: `idea-${ideas.length + 1}`,
            personId: 'person-1',
            title: String(opts?.body?.title ?? ''),
            costLevel: 'low',
            estimatedCostBrl: 100,
            durationMinutes: 120,
            travelMinutes: 20,
            weather: 'any',
            energyRequired: 'medium',
            needsReservation: true,
            reservationLeadDays: 2,
            reservationInfo: 'Site',
            tried: false,
            wantToRepeat: false,
            notes: '',
            createdAt: '2026-05-11T10:00:00Z',
          };
          ideas.unshift(created);
          return Promise.resolve({
            idea: created,
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url.startsWith('/relationships/date-ideas/') && method === 'PATCH') {
          const updated = {
            ...ideas[0],
            ...(typeof opts?.body?.tried === 'boolean' ? { tried: opts.body.tried } : {}),
            ...(typeof opts?.body?.wantToRepeat === 'boolean'
              ? { wantToRepeat: opts.body.wantToRepeat }
              : {}),
          } as DateIdeaView;
          ideas[0] = updated;
          return Promise.resolve(updated);
        }
        if (url.startsWith('/relationships/date-ideas/') && method === 'DELETE') {
          ideas.splice(0, 1);
          return Promise.resolve({ deleted: true });
        }
        if (url.startsWith('/relationships/protected-blocks/week-warning')) {
          return Promise.resolve(warning);
        }
        if (url.startsWith('/relationships/protected-blocks') && method === 'GET') {
          return Promise.resolve(blocks);
        }
        if (url === '/relationships/protected-blocks' && method === 'POST') {
          const created: ProtectedBlockView = {
            id: 'blk-1',
            personId: 'person-1',
            title: String(opts?.body?.title ?? ''),
            date: String(opts?.body?.date ?? '2026-05-22'),
            startMinute: Number(opts?.body?.startMinute ?? 1170),
            durationMinutes: Number(opts?.body?.durationMinutes ?? 120),
            travelMinutes: 20,
            isRitual: Boolean(opts?.body?.isRitual),
            recurrenceWeeklyDay: null,
            silenceGuardian: true,
            muteWorkNotices: true,
            status: 'scheduled',
            routineCommitmentId: 'comm-1',
            dateIdeaId: null,
            needsReservation: true,
            reservationDone: false,
            reservationLeadDays: 2,
            notes: '',
            createdAt: '2026-05-11T10:00:00Z',
          };
          blocks.push(created);
          warning = { ...warning, shouldWarn: false, message: null, scheduledProtectedCount: 1 };
          return Promise.resolve({
            block: created,
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url.startsWith('/relationships/protected-blocks/') && method === 'PATCH') {
          const updated = {
            ...blocks[0],
            ...(typeof opts?.body?.reservationDone === 'boolean'
              ? { reservationDone: opts.body.reservationDone }
              : {}),
            ...(opts?.body?.status ? { status: opts.body.status } : {}),
          } as ProtectedBlockView;
          blocks[0] = updated;
          return Promise.resolve(updated);
        }
        if (url.startsWith('/relationships/protected-blocks/') && method === 'DELETE') {
          blocks.splice(0, 1);
          return Promise.resolve({ deleted: true });
        }
        return Promise.resolve({});
      },
    );

    const wrapper = mount(PrivateRoomView, { global: { stubs: { NuxtLink: NuxtLinkStub } } });
    await flushPromises();

    // Destranca
    await wrapper.find('[data-input="vault-unlock-pass"]').setValue('segredo');
    await wrapper.find('[data-action="unlock-vault"]').trigger('submit');
    await flushPromises();

    // Abre aba Encontros & Tempo
    const tabs = wrapper.findAll('[role="tab"]');
    await tabs.find((t) => t.text().includes('Encontros'))?.trigger('click');
    await flushPromises();

    // 1. Aviso antecipado de agenda (Item 27) + clique no slot sugerido
    expect(wrapper.find('[data-week-space-warning="true"]').exists()).toBe(true);
    await wrapper.find('[data-action="pick-suggested-slot"]').trigger('click');

    // 2. Cria bloco de Tempo Protegido como ritual semanal (Itens 25–26)
    await wrapper.find('[data-input="protected-title"]').setValue('Jantar sem celular');
    await wrapper.find('[data-toggle="protected-ritual"]').setValue(true);
    expect(wrapper.find('[data-ritual-recurrence="true"]').exists()).toBe(true);
    await wrapper.find('[data-input="ritual-repeat-weeks"]').setValue('2');
    await wrapper.find('[data-action="add-protected-block"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-protected-blocks="true"]').text()).toContain('"Reservado" na agenda');
    expect(wrapper.find('[data-protected-blocks="true"]').text()).toContain(
      'Guardião cobrindo distrações',
    );

    // Marca reserva feita, concluído e depois remove
    const reserveDoneBtn = wrapper.findAll('button').find((b) => b.text().includes('Reserva feita'));
    await reserveDoneBtn?.trigger('click');
    await flushPromises();
    const doneBlockBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Concluído');
    await doneBlockBtn?.trigger('click');
    await flushPromises();
    const removeBlockBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Remover');
    await removeBlockBtn?.trigger('click');
    await flushPromises();

    // 3. Adiciona ideia ao banco de encontros (Item 22)
    await wrapper.find('[data-input="date-idea-title"]').setValue('Oficina de cerâmica');
    await wrapper.find('[data-toggle="date-idea-reserve"]').setValue(true);
    await wrapper.find('[data-action="add-date-idea"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-date-ideas-list="true"]').text()).toContain('Oficina de cerâmica');

    // 4. Pede sugestão por Energia + orçamento + Algo novo juntos (Item 24)
    await wrapper.find('[data-input="suggest-budget"]').setValue('150');
    await wrapper.find('[data-toggle="suggest-new-only"]').setValue(true);
    await wrapper.find('[data-action="fetch-suggestions"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-date-suggestions="true"]').text()).toContain('Energia atual: 65/100');
    expect(wrapper.find('[data-date-suggestions="true"]').text()).toContain('Precisa de reserva');

    // 5. Prefill no Tempo Protegido, marca já fizemos / quero repetir, filtra Algo novo juntos e remove
    const scheduleBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Agendar');
    await scheduleBtn?.trigger('click');
    const triedBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Já fizemos');
    await triedBtn?.trigger('click');
    await flushPromises();
    const repeatBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Quero repetir');
    await repeatBtn?.trigger('click');
    await flushPromises();
    await wrapper.find('[data-toggle="filter-new-together"]').setValue(true);
    expect(wrapper.text()).toContain('Nenhum encontro encontrado neste filtro.');
    await wrapper.find('[data-toggle="filter-new-together"]').setValue(false);
    const removeIdeaBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Remover');
    await removeIdeaBtn?.trigger('click');
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledWith(
      '/relationships/date-ideas/idea-1',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});
