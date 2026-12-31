import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateRoomView from '~/features/relationships/components/PrivateRoomView.vue';
import type {
  RelationshipNoteItem,
  RelationshipPersonItem,
  RelationshipThreadItem,
  VaultStatus,
} from '~/features/relationships/relationships.types';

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
    initialized: false,
    unlocked: false,
    paused: false,
    autoLockMinutes: 10,
    discreteNotifications: true,
    biometricEnabled: false,
    biometricCredentialId: null,
    biometricLabel: null,
    dueDiscreteReminderCount: 0,
    discreteReminderText: null,
    ...overrides,
  };
}

function makePartner(overrides: Partial<RelationshipPersonItem> = {}): RelationshipPersonItem {
  return {
    id: 'person-1',
    role: 'partner',
    isPrimaryPartner: true,
    displayName: 'Marina',
    nickname: 'Mari',
    essentials: {
      sizes: ['Sapato 37'],
      allergies: ['Camarão'],
      favorites: ['Peônias'],
      supportStyle: 'Ouvir primeiro com calma',
    },
    circle: [],
    goals: [],
    notesSummary: '',
    createdAt: '2026-05-11T10:00:00Z',
    updatedAt: '2026-05-11T10:00:00Z',
    ...overrides,
  };
}

describe('Fase 20 — Fatia 1: Quarto & Diário Trancado, Mapa do Par, Captura 5s e Fios Abertos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('configura cofre exibindo código de recuperação único, captura em 5s, organiza nota, cria boa notícia e mostra aviso de segurança', async () => {
    let people: RelationshipPersonItem[] = [];
    const notes: RelationshipNoteItem[] = [];
    const threads: RelationshipThreadItem[] = [];

    mockFetch.mockImplementation(
      (url: string, opts?: { method?: string; body?: Record<string, unknown> }) => {
        const method = opts?.method ?? 'GET';
        if (url === '/relationships/vault/status') return Promise.resolve(makeStatus());
        if (url === '/relationships/vault/setup' && method === 'POST') {
          return Promise.resolve({
            vaultToken: 'tok-mem-1',
            expiresAt: '2026-05-11T10:10:00Z',
            recoveryCode: 'ABCD-EFGH-2345-6789',
            status: makeStatus({ initialized: true, unlocked: true }),
          });
        }
        if (url === '/relationships/people' && method === 'GET') return Promise.resolve(people);
        if (url === '/relationships/people' && method === 'POST') {
          people = [makePartner()];
          return Promise.resolve(people[0]);
        }
        if (url.startsWith('/relationships/notes') && method === 'GET') return Promise.resolve(notes);
        if (url === '/relationships/notes' && method === 'POST') {
          const text = String(opts?.body?.text ?? '');
          const triggered = text.toLowerCase().includes('medo');
          const created: RelationshipNoteItem = {
            id: `note-${notes.length + 1}`,
            personId: 'person-1',
            inInbox: true,
            text,
            category: 'inbox',
            origin: 'guess',
            confirmed: false,
            observedDate: '2026-05-11',
            lastReviewedAt: null,
            previousVersions: [],
            needsReview: false,
            suggestedCategory: 'likes',
            suggestedReason: 'Mencionou preferência',
            createdAt: '2026-05-11T10:01:00Z',
            updatedAt: '2026-05-11T10:01:00Z',
          };
          notes.unshift(created);
          return Promise.resolve({
            note: created,
            safetyNotice: triggered
              ? {
                  triggered: true,
                  message: 'A resposta nunca é "agradar mais".',
                  resources: [{ name: 'Ligue 180', contact: '180', note: 'Sigiloso' }],
                }
              : { triggered: false, message: '', resources: [] },
          });
        }
        if (url.startsWith('/relationships/notes/') && method === 'PATCH') {
          const updated = { ...notes[0], category: 'likes', inInbox: false, confirmed: true };
          notes[0] = updated as RelationshipNoteItem;
          return Promise.resolve({
            note: updated,
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url.startsWith('/relationships/threads') && method === 'GET')
          return Promise.resolve(threads);
        if (url === '/relationships/threads' && method === 'POST') {
          const created: RelationshipThreadItem = {
            id: 'th-1',
            personId: 'person-1',
            kind: 'good_news',
            status: 'open',
            remindAt: '2026-05-15',
            title: 'Foi aprovada no projeto!',
            details: 'Comemorar no fim de semana',
            targetDate: '2026-05-11',
            followUpDate: '2026-05-15',
            savedForHardDays: true,
            celebrationNote: '',
            createdAt: '2026-05-11T10:02:00Z',
          };
          threads.unshift(created);
          return Promise.resolve({
            thread: created,
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url === '/relationships/vault/lock' && method === 'POST') {
          return Promise.resolve({ locked: true });
        }
        return Promise.resolve({});
      },
    );

    const wrapper = mount(PrivateRoomView, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    });
    await flushPromises();

    // 1. Cria Diário Trancado
    await wrapper.find('[data-input="vault-setup-pass"]').setValue('segredo123');
    await wrapper.find('[data-input="vault-setup-confirm"]').setValue('segredo123');
    await wrapper.find('[data-action="setup-vault"]').trigger('submit');
    await flushPromises();

    expect(wrapper.find('[data-recovery-code="true"]').text()).toContain('ABCD-EFGH-2345-6789');

    // 2. Cria página do par
    await wrapper.find('[data-input="partner-name"]').setValue('Marina');
    await wrapper.find('[data-action="create-partner"]').trigger('submit');
    await flushPromises();

    // 3. Captura 5s com sugestão local de categoria
    await wrapper.find('[data-input="quick-capture-text"]').setValue('Ela ama peônias');
    await wrapper.find('[data-action="submit-quick-capture"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Sugestão local: Gostos');

    await wrapper.find('[data-accept-suggestion="note-1"]').trigger('click');
    await flushPromises();

    // 4. Boa notícia guardada para dias difíceis (Item 10)
    await wrapper.find('[data-select="thread-kind"]').setValue('good_news');
    await wrapper.find('[data-input="thread-title"]').setValue('Foi aprovada no projeto!');
    await wrapper.find('[data-action="add-thread"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Boas notícias guardadas');

    // 5. Detector de segurança (Item 33)
    await wrapper.find('[data-input="quick-capture-text"]').setValue('Estou com medo de voltar');
    await wrapper.find('[data-action="submit-quick-capture"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-safety-notice="true"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Ligue 180');

    // 6. Aba Mapa da Pessoa exibe essencial de imediato
    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[1]?.trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-essentials="true"]').text()).toContain('Sapato 37');
    expect(wrapper.find('[data-essentials="true"]').text()).toContain('Camarão');

    // 7. Tranca manualmente
    await wrapper.find('[data-action="lock-vault"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Destrancar Quarto & Diário');
  });

  it('exibe estado pausado com opção de reativar sem apagar nada (Item 45)', async () => {
    mockFetch.mockImplementation((url: string, opts?: { method?: string }) => {
      if (url === '/relationships/vault/status') {
        return Promise.resolve(makeStatus({ initialized: true, paused: true }));
      }
      if (url === '/relationships/vault/settings' && opts?.method === 'PATCH') {
        return Promise.resolve(makeStatus({ initialized: true, paused: false }));
      }
      return Promise.resolve({});
    });

    const wrapper = mount(PrivateRoomView, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Quarto & Diário pausado');
    await wrapper.find('[data-action="resume-vault"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Destrancar Quarto & Diário');
  });
});
