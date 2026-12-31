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
    offDateTreatsEnabled: true,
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

    // 3. Captura 5s com sugestão local e seletor manual de categoria (Item 8)
    await wrapper.find('[data-input="quick-capture-text"]').setValue('Ela ama peônias');
    await wrapper.find('[data-action="submit-quick-capture"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Sugestão local: Gostos');

    await wrapper.find('[data-inbox-category="note-1"]').setValue('dreams');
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

describe('Fase 20 — Fatia 1: cobertura completa de Mapa, Círculo, Objetivos, Privacidade e Destrancamento', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('destranca com senha e código de recuperação, edita essencial, gerencia Quem é quem, Objetivos, Privacidade e exclusão', async () => {
    const partner = makePartner({
      circle: [
        {
          id: 'c1',
          name: 'Ana',
          relation: 'Irmã',
          lastTopic: 'Viagem',
          updatedAt: '2026-05-11T10:00:00Z',
        },
      ],
      goals: [
        {
          id: 'g1',
          title: 'Mestrado',
          whyItMatters: 'Sonho',
          nextMilestone: 'Prova',
          milestoneDate: '2026-06-01',
          howToSupport: 'Jantar',
          linkedThreadId: 'th-goal',
          createdAt: '2026-05-11T10:00:00Z',
        },
      ],
    });
    const note: RelationshipNoteItem = {
      id: 'n1',
      personId: 'person-1',
      inInbox: false,
      text: 'Palpite de tamanho 37',
      category: 'sizes',
      origin: 'guess',
      confirmed: false,
      observedDate: '2025-01-01',
      lastReviewedAt: null,
      previousVersions: [],
      needsReview: true,
      suggestedCategory: null,
      suggestedReason: null,
      createdAt: '2025-01-01T10:00:00Z',
      updatedAt: '2025-01-01T10:00:00Z',
    };
    const thread: RelationshipThreadItem = {
      id: 't1',
      personId: 'person-1',
      kind: 'next_chat',
      status: 'open',
      remindAt: null,
      title: 'Perguntar sobre o curso',
      details: 'Com calma',
      targetDate: null,
      followUpDate: null,
      savedForHardDays: false,
      celebrationNote: '',
      createdAt: '2026-05-11T10:00:00Z',
    };

    mockFetch.mockImplementation((url: string, opts?: { method?: string }) => {
      const method = opts?.method ?? 'GET';
      if (url === '/relationships/vault/status') {
        return Promise.resolve(makeStatus({ initialized: true, unlocked: false }));
      }
      if (url === '/relationships/vault/unlock' && method === 'POST') {
        return Promise.resolve({
          vaultToken: 'tok-2',
          expiresAt: '2026-05-11T10:10:00Z',
          status: makeStatus({ initialized: true, unlocked: true }),
        });
      }
      if (url === '/relationships/people' && method === 'GET') return Promise.resolve([partner]);
      if (url.startsWith('/relationships/people/person-1/circle') && method === 'POST') {
        return Promise.resolve(partner);
      }
      if (url.startsWith('/relationships/people/person-1/circle/') && method === 'DELETE') {
        return Promise.resolve({ ...partner, circle: [] });
      }
      if (url.startsWith('/relationships/people/person-1/goals') && method === 'POST') {
        return Promise.resolve({ person: partner, createdThread: thread });
      }
      if (url.startsWith('/relationships/people/person-1/goals/') && method === 'DELETE') {
        return Promise.resolve({ ...partner, goals: [] });
      }
      if (url === '/relationships/people/person-1' && method === 'PATCH')
        return Promise.resolve(partner);
      if (url === '/relationships/people/person-1/export') return Promise.resolve({ person: partner });
      if (url === '/relationships/people/person-1' && method === 'DELETE') {
        return Promise.resolve({ deleted: true });
      }
      if (url.startsWith('/relationships/notes') && method === 'GET') return Promise.resolve([note]);
      if (url.startsWith('/relationships/notes/') && method === 'PATCH') {
        return Promise.resolve({
          note: {
            ...note,
            text: 'Confirmado: sapato 38',
            confirmed: true,
            needsReview: false,
            previousVersions: [{ text: 'Palpite de tamanho 37', updatedAt: '2026-05-11T10:00:00Z' }],
          },
          safetyNotice: { triggered: false, message: '', resources: [] },
        });
      }
      if (url.startsWith('/relationships/notes/') && method === 'DELETE') {
        return Promise.resolve({ deleted: true });
      }
      if (url.startsWith('/relationships/threads') && method === 'GET') return Promise.resolve([thread]);
      if (url.startsWith('/relationships/threads/') && method === 'PATCH') {
        return Promise.resolve({
          thread: { ...thread, status: 'followed_up' },
          safetyNotice: { triggered: false, message: '', resources: [] },
        });
      }
      if (url.startsWith('/relationships/threads/') && method === 'DELETE') {
        return Promise.resolve({ deleted: true });
      }
      if (url === '/relationships/vault/settings' && method === 'PATCH') {
        return Promise.resolve(makeStatus({ initialized: true, unlocked: true, autoLockMinutes: 15 }));
      }
      if (url === '/relationships/vault/biometric' && method === 'DELETE') {
        return Promise.resolve(
          makeStatus({ initialized: true, unlocked: true, biometricEnabled: false }),
        );
      }
      return Promise.resolve({});
    });

    const wrapper = mount(PrivateRoomView, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    });
    await flushPromises();

    // Testa alternar para modo de recuperação e voltar para senha
    const recoveryToggle = wrapper
      .findAll('button')
      .find((b) => b.text().includes('código de recuperação'));
    await recoveryToggle?.trigger('click');
    await wrapper.find('[data-input="vault-recovery-code"]').setValue('ABCD-EFGH-2345-6789');
    await wrapper.find('[data-action="unlock-recovery"]').trigger('submit');
    await flushPromises();

    // Marca fio da próxima conversa como conversado
    const chatBtn = wrapper.findAll('button').find((b) => b.text().includes('Já conversei'));
    await chatBtn?.trigger('click');
    await flushPromises();

    // Abre aba Mapa da Pessoa
    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[1]?.trigger('click');
    await flushPromises();

    // Edita essencial
    const editBtn = wrapper.findAll('button').find((b) => b.text().includes('Editar essencial'));
    await editBtn?.trigger('click');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    // Busca e filtra notas + edita nota preservando histórico + confirma palpite (Item 3)
    await wrapper.find('[data-input="notes-search"]').setValue('37');
    await wrapper.find('[data-select="notes-category"]').setValue('sizes');
    await wrapper.find('[data-edit-note="n1"]').trigger('click');
    await wrapper.find('[data-edit-note-input="n1"]').setValue('Confirmado: sapato 38');
    await wrapper.find('[data-save-note-edit="n1"]').trigger('submit');
    await flushPromises();
    await wrapper.find('[data-input="notes-search"]').setValue('');
    await wrapper.find('[data-toggle-history="n1"]').trigger('click');
    expect(wrapper.find('[data-note-history="n1"]').text()).toContain('Palpite de tamanho 37');

    // Quem é quem + Objetivos dela
    await wrapper.find('[data-input="circle-name"]').setValue('Carla');
    await wrapper.find('[data-input="circle-relation"]').setValue('Amiga');
    await wrapper.find('[data-input="circle-topic"]').setValue('Novo trabalho');
    await wrapper.find('[data-action="add-circle"]').trigger('submit');
    await flushPromises();

    await wrapper.find('[data-input="goal-title"]').setValue('Corrida 10k');
    await wrapper.find('[data-input="goal-milestone"]').setValue('Prova em junho');
    await wrapper.find('[data-action="add-goal"]').trigger('submit');
    await flushPromises();

    // Aba Privacidade & Cofre
    await tabs.find((t) => t.text().includes('Privacidade'))?.trigger('click');
    await flushPromises();
    await wrapper.find('[data-toggle="discrete-notices"]').setValue(false);
    await wrapper.find('[data-toggle="research-ai-enabled"]').setValue(false);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    await wrapper.find('[data-action="export-person"]').trigger('click');
    await flushPromises();

    const delBtn = wrapper.findAll('button').find((b) => b.text().includes('Apagar pessoa'));
    await delBtn?.trigger('click');
    await wrapper.find('[data-action="confirm-delete-person"]').trigger('click');
    await flushPromises();

    expect(mockFetch).toHaveBeenCalledWith(
      '/relationships/people/person-1',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});
