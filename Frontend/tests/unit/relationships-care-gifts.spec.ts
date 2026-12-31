import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateRoomView from '~/features/relationships/components/PrivateRoomView.vue';
import type {
  CareItemView,
  GiftView,
  ImportantDateView,
} from '~/features/relationships/care-gifts.types';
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
    essentials: { sizes: ['37'], allergies: [], favorites: ['Peônias'], supportStyle: 'Ouvir' },
    circle: [],
    goals: [],
    notesSummary: '',
    createdAt: '2026-05-11T10:00:00Z',
    updatedAt: '2026-05-11T10:00:00Z',
  };
}

describe('Fase 20 — Fatia 2: Cuidado no dia a dia, Datas e Presentes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('planeja ajuda discreta com reserva "Reservado", anota gratidão, cria data escalonada e prioriza "Ela pediu" nos presentes', async () => {
    const careItems: CareItemView[] = [];
    const dates: ImportantDateView[] = [];
    const ideas: GiftView[] = [];
    const history: GiftView[] = [];

    mockFetch.mockImplementation(
      (url: string, opts?: { method?: string; body?: Record<string, unknown> }) => {
        const method = opts?.method ?? 'GET';
        if (url === '/relationships/vault/status') return Promise.resolve(makeStatus());
        if (url === '/relationships/vault/unlock' && method === 'POST') {
          return Promise.resolve({
            vaultToken: 'tok-2',
            expiresAt: '2026-05-11T10:10:00Z',
            status: makeStatus({ unlocked: true }),
          });
        }
        if (url === '/relationships/people') return Promise.resolve([makePartner()]);
        if (url.startsWith('/relationships/notes')) return Promise.resolve([]);
        if (url.startsWith('/relationships/threads')) return Promise.resolve([]);
        if (url.startsWith('/relationships/care') && method === 'GET') {
          return Promise.resolve({ items: careItems, pastHelpfulIdeas: ['Deixar jantar encaminhado'] });
        }
        if (url === '/relationships/care' && method === 'POST') {
          const created: CareItemView = {
            id: `care-${careItems.length + 1}`,
            personId: 'person-1',
            kind: (opts?.body?.kind as CareItemView['kind']) ?? 'discreet_help',
            status: 'planned',
            routineCommitmentId: opts?.body?.reserveInRoutine ? 'comm-1' : null,
            title: String(opts?.body?.title ?? ''),
            heavyPeriodLabel: String(opts?.body?.heavyPeriodLabel ?? ''),
            scheduledDate: (opts?.body?.scheduledDate as string | null) ?? null,
            startMinute: 1080,
            durationMinutes: 45,
            helped: null,
            thanked: false,
            thankedAt: null,
            reflectionNote: '',
            reusedFromId: null,
            createdAt: '2026-05-11T10:00:00Z',
          };
          careItems.unshift(created);
          return Promise.resolve({
            item: created,
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url.startsWith('/relationships/care/') && method === 'PATCH') {
          const id = url.split('/').pop();
          const target = careItems.find((c) => c.id === id) ?? careItems[0];
          const updated = {
            ...target,
            ...(opts?.body?.helped ? { helped: opts.body.helped } : {}),
            ...(typeof opts?.body?.thanked === 'boolean' ? { thanked: opts.body.thanked } : {}),
          } as CareItemView;
          const idx = careItems.findIndex((c) => c.id === updated.id);
          if (idx >= 0) careItems[idx] = updated;
          return Promise.resolve(updated);
        }
        if (url.startsWith('/relationships/care/') && method === 'DELETE') {
          const id = url.split('/').pop();
          const idx = careItems.findIndex((c) => c.id === id);
          if (idx >= 0) careItems.splice(idx, 1);
          return Promise.resolve({ deleted: true });
        }
        if (url.startsWith('/relationships/dates') && method === 'GET') return Promise.resolve(dates);
        if (url.startsWith('/relationships/dates/') && method === 'PATCH') {
          const current = dates[0];
          if (!current) return Promise.resolve({});
          const updated: ImportantDateView = {
            ...current,
            title: String(opts?.body?.title ?? current.title),
            recurringYearly:
              typeof opts?.body?.recurringYearly === 'boolean'
                ? opts.body.recurringYearly
                : current.recurringYearly,
          };
          dates[0] = updated;
          return Promise.resolve(updated);
        }
        if (url.startsWith('/relationships/dates/') && method === 'DELETE') {
          dates.splice(0, dates.length);
          return Promise.resolve({ deleted: true });
        }
        if (url === '/relationships/dates' && method === 'POST') {
          const created: ImportantDateView = {
            id: 'date-1',
            personId: 'person-1',
            title: String(opts?.body?.title ?? ''),
            monthDay: '08-20',
            exactDate: '2026-08-20',
            recurringYearly: true,
            leadDays: [21, 7, 1],
            notes: '',
            createdAt: '2026-05-11T10:00:00Z',
            schedule: {
              nextOccurrence: '2026-08-20',
              daysUntil: 101,
              alertDates: [
                { leadDays: 21, date: '2026-07-30', label: '3 semanas antes' },
                { leadDays: 7, date: '2026-08-13', label: '1 semana antes' },
                { leadDays: 1, date: '2026-08-19', label: 'Véspera (1 dia antes)' },
              ],
              nextRemindAt: '2026-07-30',
            },
          };
          dates.push(created);
          return Promise.resolve(created);
        }
        if (url.startsWith('/relationships/gifts') && method === 'GET') {
          return Promise.resolve({ ideas, history });
        }
        if (url === '/relationships/gifts' && method === 'POST') {
          const created: GiftView = {
            id: `gift-${ideas.length + history.length + 1}`,
            personId: 'person-1',
            kind: (opts?.body?.kind as GiftView['kind']) ?? 'experience',
            origin: (opts?.body?.origin as GiftView['origin']) ?? 'she_asked',
            status: 'idea',
            title: String(opts?.body?.title ?? ''),
            linkedNoteId: null,
            linkedNotePreview: '',
            priceBrl: 180,
            budgetBrl: typeof opts?.body?.budgetBrl === 'number' ? opts.body.budgetBrl : null,
            url: String(opts?.body?.url ?? ''),
            deliveryLeadDays: 0,
            targetDate: null,
            occasionTitle: '',
            buyByDate: null,
            wrapByDate: null,
            deliverByDate: null,
            experienceDate: (opts?.body?.experienceDate as string | null) ?? null,
            reservationInfo: String(opts?.body?.reservationInfo ?? ''),
            validUntil: (opts?.body?.validUntil as string | null) ?? null,
            givenAt: null,
            reactionNote: '',
            notes: '',
            createdAt: '2026-05-11T10:00:00Z',
            timeline: {
              buyByDate: null,
              wrapByDate: null,
              deliverByDate: null,
              deliveryRiskWarning: null,
            },
          };
          ideas.unshift(created);
          return Promise.resolve(created);
        }
        if (url.startsWith('/relationships/gifts/') && method === 'PATCH') {
          const id = url.split('/').pop();
          const idx = ideas.findIndex((g) => g.id === id);
          const target = idx >= 0 ? ideas[idx] : ideas[0];
          if (opts?.body?.status === 'given') {
            const moved = {
              ...target,
              status: 'given',
              givenAt: '2026-05-11',
              reactionNote: String(opts?.body?.reactionNote ?? ''),
            } as GiftView;
            if (idx >= 0) ideas.splice(idx, 1);
            history.push(moved);
            return Promise.resolve(moved);
          }
          const updated = { ...target, status: String(opts?.body?.status ?? 'bought') } as GiftView;
          if (idx >= 0) ideas[idx] = updated;
          return Promise.resolve(updated);
        }
        if (url.startsWith('/relationships/gifts/') && method === 'DELETE') {
          const id = url.split('/').pop();
          const idx = ideas.findIndex((g) => g.id === id);
          if (idx >= 0) ideas.splice(idx, 1);
          return Promise.resolve({ deleted: true });
        }
        if (url.startsWith('/relationships/off-date-treat')) {
          return Promise.resolve({
            enabled: true,
            suggestion: url.includes('preview=true')
              ? { sourceKind: 'note', sourceId: 'n1', title: 'Buquê de peônias', hint: 'Das notas' }
              : null,
          });
        }
        return Promise.resolve({});
      },
    );

    const wrapper = mount(PrivateRoomView, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    });
    await flushPromises();

    // Destranca com senha
    await wrapper.find('[data-input="vault-unlock-pass"]').setValue('segredo');
    await wrapper.find('[data-action="unlock-vault"]').trigger('submit');
    await flushPromises();

    // Aba Cuidado (index 2): testa ideia anterior + ajuda discreta + avaliação + gratidão + remoção
    const tabs = wrapper.findAll('[role="tab"]');
    expect(tabs.length).toBeGreaterThanOrEqual(5);
    await tabs.find((t) => t.text().includes('Cuidado'))?.trigger('click');
    await flushPromises();

    const pastIdeaBtn = wrapper.findAll('button').find((b) => b.text().includes('Deixar jantar'));
    await pastIdeaBtn?.trigger('click');
    await wrapper.find('[data-input="help-title"]').setValue('Fazer mercado da semana');
    await wrapper.find('[data-toggle="help-reserve"]').setValue(true);
    await wrapper.find('[data-action="add-help"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Bloco "Reservado" na agenda');

    await wrapper.find('[data-help-yes="care-1"]').trigger('click');
    await flushPromises();

    await wrapper.find('[data-input="gratitude-text"]').setValue('Passou café cedo antes da reunião');
    await wrapper.find('[data-action="add-gratitude"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Passou café cedo antes da reunião');

    await wrapper.find('[data-toggle-thanked="care-2"]').trigger('click');
    await flushPromises();
    const removeCareBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Remover');
    await removeCareBtn?.trigger('click');
    await flushPromises();

    // Aba Datas & Presentes (index 3)
    await tabs[3]?.trigger('click');
    await flushPromises();

    await wrapper.find('[data-action="preview-treat"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Buquê de peônias');

    await wrapper.find('[data-input="date-title"]').setValue('Aniversário dela');
    await wrapper.find('[data-input="date-value"]').setValue('2026-08-20');
    await wrapper.find('[data-action="add-date"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('3 semanas antes');

    // Edita data importante inline (Item 15)
    await wrapper.find('[data-edit-date="date-1"]').trigger('click');
    await wrapper.find('[data-edit-date-title="date-1"]').setValue('Aniversário da Marina');
    await wrapper.find('[data-save-date-edit="date-1"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Aniversário da Marina');

    const removeDateBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Remover');
    await removeDateBtn?.trigger('click');
    await flushPromises();

    await wrapper.find('[data-select="gift-origin"]').setValue('she_asked');
    await wrapper.find('[data-select="gift-kind"]').setValue('experience');
    await wrapper.find('[data-input="gift-title"]').setValue('Oficina de cerâmica');
    await wrapper.find('[data-input="gift-budget"]').setValue('250');
    await wrapper.find('[data-input="gift-url"]').setValue('https://ceramica.exemplo.com');
    await wrapper.find('[data-input="gift-experience-date"]').setValue('2026-09-12');
    await wrapper.find('[data-input="gift-valid-until"]').setValue('2026-12-20');
    await wrapper.find('[data-action="add-gift"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-gift-ideas="true"]').text()).toContain('⭐ Ela pediu');
    expect(wrapper.find('[data-gift-ideas="true"]').text()).toContain('Abrir link');
    expect(wrapper.find('[data-gift-ideas="true"]').text()).toContain('teto R$ 250');

    const boughtBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Comprei');
    await boughtBtn?.trigger('click');
    await flushPromises();

    await wrapper.find('[data-mark-wrapped="gift-1"]').trigger('click');
    await flushPromises();

    await wrapper.find('[data-mark-given="gift-1"]').trigger('click');
    await wrapper.find('[data-reaction-input="gift-1"]').setValue('Amou o ateliê!');
    await wrapper.find('[data-confirm-given="gift-1"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-gift-history="true"]').text()).toContain('Oficina de cerâmica');
    expect(wrapper.find('[data-gift-history="true"]').text()).toContain('Amou o ateliê!');

    // Segundo presente para exercitar remoção
    await wrapper.find('[data-input="gift-title"]').setValue('Caneca artesanal');
    await wrapper.find('[data-action="add-gift"]').trigger('submit');
    await flushPromises();
    const removeGiftBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Remover');
    await removeGiftBtn?.trigger('click');
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledWith(
      '/relationships/gifts/gift-2',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});
