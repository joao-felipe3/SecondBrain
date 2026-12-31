import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateRoomView from '~/features/relationships/components/PrivateRoomView.vue';
import type { CareItemView } from '~/features/relationships/care-gifts.types';
import type { AgreementView, MomentView, ReflectionView } from '~/features/relationships/journal.types';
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

describe('Fase 20 — Fatia 4: Diário de Momentos, Reflexão Semanal + Gratidão, Meu Lado, Visão de Fora e Combinados', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('salva momento e exporta álbum, revisa gratidão na reflexão semanal, registra Meu Lado e Visão de Fora pós-esfriar, e revisa Combinados', async () => {
    const moments: MomentView[] = [];
    const reflections: ReflectionView[] = [];
    const agreements: AgreementView[] = [];
    const careItems: CareItemView[] = [
      {
        id: 'grat-1',
        personId: 'person-1',
        kind: 'gratitude',
        status: 'done',
        routineCommitmentId: null,
        title: 'Fez sopa quando eu estava gripado',
        heavyPeriodLabel: '',
        scheduledDate: null,
        startMinute: 540,
        durationMinutes: 30,
        helped: null,
        thanked: false,
        thankedAt: null,
        reflectionNote: '',
        reusedFromId: null,
        createdAt: new Date().toISOString(),
      },
    ];

    mockFetch.mockImplementation(
      (url: string, opts?: { method?: string; body?: Record<string, unknown> }) => {
        const method = opts?.method ?? 'GET';
        if (url === '/relationships/vault/status') return Promise.resolve(makeStatus());
        if (url === '/relationships/vault/unlock' && method === 'POST') {
          return Promise.resolve({
            vaultToken: 'tok-4',
            expiresAt: '2026-05-11T10:10:00Z',
            status: makeStatus({ unlocked: true }),
          });
        }
        if (url === '/relationships/people') return Promise.resolve([makePartner()]);
        if (url.startsWith('/relationships/notes')) return Promise.resolve([]);
        if (url.startsWith('/relationships/threads')) return Promise.resolve([]);
        if (url.startsWith('/relationships/care') && method === 'GET') {
          return Promise.resolve({ items: careItems, pastHelpfulIdeas: [] });
        }
        if (url.startsWith('/relationships/care/') && method === 'PATCH') {
          careItems[0] = { ...careItems[0]!, thanked: Boolean(opts?.body?.thanked) };
          return Promise.resolve(careItems[0]);
        }
        if (url.startsWith('/relationships/dates')) return Promise.resolve([]);
        if (url.startsWith('/relationships/gifts')) return Promise.resolve({ ideas: [], history: [] });
        if (url.startsWith('/relationships/off-date-treat')) {
          return Promise.resolve({ enabled: true, suggestion: null });
        }
        if (url.startsWith('/relationships/date-ideas')) return Promise.resolve([]);
        if (url.startsWith('/relationships/protected-blocks/week-warning')) {
          return Promise.resolve({
            shouldWarn: false,
            message: null,
            busyDaysCount: 0,
            averageFreeMinutes: 200,
            scheduledProtectedCount: 0,
            suggestedSlots: [],
          });
        }
        if (url.startsWith('/relationships/protected-blocks')) return Promise.resolve([]);

        if (url.startsWith('/relationships/moments/album')) {
          return Promise.resolve({
            fileName: 'album-momentos-2026-05-11.html',
            html: '<html><body>Álbum</body></html>',
            count: moments.length,
          });
        }
        if (url.startsWith('/relationships/moments') && method === 'GET')
          return Promise.resolve(moments);
        if (url === '/relationships/moments' && method === 'POST') {
          const created: MomentView = {
            id: 'mom-1',
            personId: 'person-1',
            date: '2026-05-11',
            hasPhoto: false,
            title: String(opts?.body?.title ?? ''),
            text: String(opts?.body?.text ?? ''),
            photoDataUrl: null,
            photoCaption: '',
            createdAt: '2026-05-11T10:00:00Z',
          };
          moments.unshift(created);
          return Promise.resolve({
            moment: created,
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url.startsWith('/relationships/moments/') && method === 'DELETE') {
          moments.splice(0, 1);
          return Promise.resolve({ deleted: true });
        }

        if (url.startsWith('/relationships/reflections') && method === 'GET') {
          return Promise.resolve(reflections);
        }
        if (url === '/relationships/reflections' && method === 'POST') {
          const created: ReflectionView = {
            id: `ref-${reflections.length + 1}`,
            personId: 'person-1',
            kind: opts?.body?.kind as ReflectionView['kind'],
            date: '2026-05-11',
            whatWasGood: String(opts?.body?.whatWasGood ?? ''),
            whatSheMentioned: String(opts?.body?.whatSheMentioned ?? ''),
            whatToSayToHer: String(opts?.body?.whatToSayToHer ?? ''),
            reviewedGratitudeIds: [],
            whatIFeel: String(opts?.body?.whatIFeel ?? ''),
            whatINeed: String(opts?.body?.whatINeed ?? ''),
            whatIWantToTalk: String(opts?.body?.whatIWantToTalk ?? ''),
            cooledDown: Boolean(opts?.body?.cooledDown),
            facts: String(opts?.body?.facts ?? ''),
            neutralObserverView: String(opts?.body?.neutralObserverView ?? ''),
            obstaclesNextTime: String(opts?.body?.obstaclesNextTime ?? ''),
            whatToAskHer: String(opts?.body?.whatToAskHer ?? ''),
            createdAt: '2026-05-11T10:00:00Z',
          };
          reflections.unshift(created);
          return Promise.resolve({
            reflection: created,
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url.startsWith('/relationships/reflections/') && method === 'DELETE') {
          reflections.splice(0, 1);
          return Promise.resolve({ deleted: true });
        }

        if (url.startsWith('/relationships/agreements') && method === 'GET') {
          return Promise.resolve(agreements);
        }
        if (url === '/relationships/agreements' && method === 'POST') {
          const created: AgreementView = {
            id: 'agr-1',
            personId: 'person-1',
            status: 'active',
            reviewDate: '2026-05-10',
            dueForReview: true,
            title: String(opts?.body?.title ?? ''),
            details: '',
            agreedDate: '2026-05-01',
            lastReviewedAt: null,
            lastReviewOutcome: null,
            reviewNote: '',
            createdAt: '2026-05-11T10:00:00Z',
          };
          agreements.unshift(created);
          return Promise.resolve({
            agreement: created,
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url.includes('/review') && method === 'PATCH') {
          const outcome = String(opts?.body?.outcome ?? 'works');
          const status =
            outcome === 'works' ? 'active' : outcome === 'needs_change' ? 'needs_change' : 'retired';
          agreements[0] = { ...agreements[0]!, status, dueForReview: false };
          return Promise.resolve({
            agreement: agreements[0],
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url.startsWith('/relationships/agreements/') && method === 'DELETE') {
          agreements.splice(0, 1);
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

    // Abre aba Diário & Reflexões
    const tabs = wrapper.findAll('[role="tab"]');
    await tabs.find((t) => t.text().includes('Diário & Reflexões'))?.trigger('click');
    await flushPromises();

    // 1. Diário de Momentos + Álbum (Item 28)
    await wrapper.find('[data-input="moment-title"]').setValue('Domingo no parque');
    await wrapper.find('[data-input="moment-text"]').setValue('Lemos juntos na grama.');
    await wrapper.find('[data-action="add-moment"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-moments-timeline="true"]').text()).toContain('Domingo no parque');
    await wrapper.find('[data-action="export-album"]').trigger('click');
    await flushPromises();

    // 2. Reflexão semanal + Revisão de Gratidão específica (Itens 14 e 29)
    expect(wrapper.find('[data-weekly-gratitude="true"]').text()).toContain('Fez sopa');
    await wrapper.find('[data-weekly-thank="grat-1"]').trigger('click');
    await flushPromises();
    await wrapper.find('[data-input="weekly-good"]').setValue('Cozinhamos juntos');
    await wrapper.find('[data-action="save-weekly"]').trigger('submit');
    await flushPromises();

    // 3. Meu lado (Item 30)
    await wrapper.find('[data-mode="my_side"]').trigger('click');
    await wrapper.find('[data-input="myside-feel"]').setValue('Cansado da correria');
    await wrapper.find('[data-input="myside-need"]').setValue('Um domingo mais calmo');
    await wrapper.find('[data-action="save-myside"]').trigger('submit');
    await flushPromises();

    // 4. Visão de fora (Item 31): bloqueada até marcar que esfriou
    await wrapper.find('[data-mode="after_fight"]').trigger('click');
    expect(wrapper.find('[data-cooldown-hint="true"]').exists()).toBe(true);
    await wrapper.find('[data-toggle="cooled-down"]').setValue(true);
    await wrapper.find('[data-input="fight-facts"]').setValue('Chegamos atrasados');
    await wrapper.find('[data-input="fight-observer"]').setValue('Os dois estavam cansados');
    await wrapper.find('[data-action="save-after-fight"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-reflections-list="true"]').text()).toContain('Visão de fora');

    // 5. Combinados (Item 32): criar, revisar nas 3 opções e remover
    await wrapper.find('[data-input="agreement-title"]').setValue('Sexta sem celular na mesa');
    await wrapper.find('[data-action="add-agreement"]').trigger('submit');
    await flushPromises();
    await wrapper.find('[data-review-works="agr-1"]').trigger('click');
    await flushPromises();
    await wrapper.find('[data-review-change="agr-1"]').trigger('click');
    await flushPromises();
    await wrapper.find('[data-review-retire="agr-1"]').trigger('click');
    await flushPromises();

    // Remove momento, reflexão e combinado
    const removeButtons = wrapper.findAll('button').filter((b) => b.text().trim() === 'Remover');
    for (const btn of removeButtons) {
      await btn.trigger('click');
      await flushPromises();
    }
    expect(mockFetch).toHaveBeenCalledWith(
      '/relationships/agreements/agr-1',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});
