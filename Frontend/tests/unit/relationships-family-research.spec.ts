import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateRoomView from '~/features/relationships/components/PrivateRoomView.vue';
import type {
  RelationshipPersonItem,
  ThoughtOfYouSuggestion,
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
    essentials: { sizes: ['37'], allergies: [], favorites: ['Peônias'], supportStyle: 'Calma' },
    circle: [],
    goals: [],
    notesSummary: '',
    createdAt: '2026-05-11T10:00:00Z',
    updatedAt: '2026-05-11T10:00:00Z',
  };
}

function makeFriend(): RelationshipPersonItem {
  return {
    id: 'person-2',
    role: 'friend',
    isPrimaryPartner: false,
    displayName: 'Lucas',
    nickname: '',
    essentials: { sizes: [], allergies: [], favorites: [], supportStyle: '' },
    circle: [],
    goals: [],
    notesSummary: '',
    checkInIntervalDays: 21,
    lastContactAt: '2026-04-01',
    lastTopic: 'Viagem para o Chile',
    createdAt: '2026-05-11T10:00:00Z',
    updatedAt: '2026-05-11T10:00:00Z',
  };
}

describe('Fase 20 — Fatias 5 e 6: Família & Amigos ("Pensei em você") e Pesquisa IA com prévia/recusa', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('gerencia Família & Amigos em versão leve com "Pensei em você" e executa Pesquisa IA com recusa determinística e prévia mínima', async () => {
    const people: RelationshipPersonItem[] = [makePartner(), makeFriend()];
    let thoughtList: ThoughtOfYouSuggestion[] = [
      {
        personId: 'person-2',
        displayName: 'Lucas',
        role: 'friend',
        lastTopic: 'Viagem para o Chile',
        prompt: 'Que tal mandar um oi para Lucas? Último assunto: Viagem para o Chile.',
      },
    ];

    mockFetch.mockImplementation(
      (url: string, opts?: { method?: string; body?: Record<string, unknown> }) => {
        const method = opts?.method ?? 'GET';
        if (url === '/relationships/vault/status') return Promise.resolve(makeStatus());
        if (url === '/relationships/vault/unlock' && method === 'POST') {
          return Promise.resolve({
            vaultToken: 'tok-56',
            expiresAt: '2026-05-11T10:10:00Z',
            status: makeStatus({ unlocked: true }),
          });
        }
        if (url === '/relationships/people' && method === 'GET') return Promise.resolve(people);
        if (url === '/relationships/people' && method === 'POST') {
          const added: RelationshipPersonItem = {
            ...makeFriend(),
            id: 'person-3',
            role: 'family',
            displayName: String(opts?.body?.displayName ?? 'Mãe'),
            lastTopic: String(opts?.body?.lastTopic ?? ''),
          };
          people.push(added);
          return Promise.resolve(added);
        }
        if (url === '/relationships/people/person-2' && method === 'PATCH') {
          const current = people[1];
          if (!current) return Promise.resolve({});
          const updated: RelationshipPersonItem = {
            ...current,
            checkInIntervalDays: Number(opts?.body?.checkInIntervalDays ?? 14),
            lastTopic: String(opts?.body?.lastTopic ?? current.lastTopic ?? ''),
          };
          people[1] = updated;
          return Promise.resolve(updated);
        }
        if (url === '/relationships/people/person-2/touch' && method === 'POST') {
          thoughtList = [];
          return Promise.resolve({ ...people[1], lastContactAt: '2026-05-11' });
        }
        if (url === '/relationships/thought-of-you') return Promise.resolve(thoughtList);
        if (url === '/relationships/research/preview' && method === 'POST') {
          const q = String(opts?.body?.queryText ?? '');
          if (q.toLowerCase().includes('desculpas')) {
            return Promise.resolve({
              blocked: true,
              refusal: {
                blocked: true,
                category: 'write_personal_message',
                reason: 'A IA não redige mensagens nem pedidos de desculpas.',
                reflectionQuestions: ['O que você sente de verdade agora?'],
              },
              previewText: '',
              removedItems: [],
              linkedNoteId: null,
              linkedNoteExcerpt: '',
            });
          }
          return Promise.resolve({
            blocked: false,
            refusal: null,
            previewText: 'gosta de peônias, até R$ 150',
            removedItems: ['nome/apelido'],
            linkedNoteId: null,
            linkedNoteExcerpt: '',
          });
        }
        if (url === '/relationships/research/execute' && method === 'POST') {
          return Promise.resolve({
            blocked: false,
            refusal: null,
            aiUsed: true,
            consultedAt: '2026-05-11',
            approvedPreviewText: 'gosta de peônias, até R$ 150',
            notice: 'Opções marcadas como sugestão.',
            options: [
              {
                title: 'Buquê de peônias na Floricultura Central',
                summary: 'Cerca de R$ 130 com entrega no sábado.',
                url: 'https://flor.exemplo.com/peonias',
                consultedAt: '2026-05-11',
                linkedNoteReason: 'Critérios mínimos',
                isSuggestion: true,
                source: 'ai_grounded',
              },
            ],
          });
        }
        if (url === '/relationships/gifts' && method === 'POST') {
          return Promise.resolve({ id: 'g-ai', title: opts?.body?.title, origin: 'my_idea' });
        }
        if (url === '/relationships/date-ideas' && method === 'POST') {
          return Promise.resolve({
            idea: { id: 'd-ai', title: opts?.body?.title },
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url.startsWith('/relationships/notes')) return Promise.resolve([]);
        if (url.startsWith('/relationships/threads')) return Promise.resolve([]);
        if (url.startsWith('/relationships/care'))
          return Promise.resolve({ items: [], pastHelpfulIdeas: [] });
        if (url.startsWith('/relationships/dates')) return Promise.resolve([]);
        if (url.startsWith('/relationships/gifts')) return Promise.resolve({ ideas: [], history: [] });
        if (url.startsWith('/relationships/off-date-treat'))
          return Promise.resolve({ enabled: true, suggestion: null });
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
        if (url.startsWith('/relationships/moments')) return Promise.resolve([]);
        if (url.startsWith('/relationships/reflections')) return Promise.resolve([]);
        if (url.startsWith('/relationships/agreements')) return Promise.resolve([]);
        return Promise.resolve({});
      },
    );

    const wrapper = mount(PrivateRoomView, { global: { stubs: { NuxtLink: NuxtLinkStub } } });
    await flushPromises();

    // Destranca
    await wrapper.find('[data-input="vault-unlock-pass"]').setValue('segredo');
    await wrapper.find('[data-action="unlock-vault"]').trigger('submit');
    await flushPromises();

    // 1. Aba Pesquisa IA (Itens 36–39): testa recusa determinística primeiro
    let tabs = wrapper.findAll('[role="tab"]');
    await tabs.find((t) => t.text().includes('Pesquisa IA'))?.trigger('click');
    await flushPromises();

    await wrapper.find('[data-input="research-query"]').setValue('Escreva um pedido de desculpas');
    await wrapper.find('[data-action="preview-research"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-ai-refusal="true"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('O que você sente de verdade agora?');

    // 2. Prévia mínima + confirmação obrigatória + execução + salvar sugestão
    await wrapper.find('[data-input="research-query"]').setValue('Marina gosta de peônias');
    await wrapper.find('[data-action="preview-research"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-research-preview="true"]').text()).toContain('Removido automaticamente');

    await wrapper.find('[data-toggle="confirm-preview"]').setValue(true);
    await wrapper.find('[data-action="execute-research"]').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-research-results="true"]').text()).toContain('🏷️ Sugestão');

    const saveGiftBtn = wrapper.findAll('button').find((b) => b.text().includes('Salvar como presente'));
    await saveGiftBtn?.trigger('click');
    const saveDateBtn = wrapper.findAll('button').find((b) => b.text().includes('Salvar como encontro'));
    await saveDateBtn?.trigger('click');
    await flushPromises();

    // 3. Aba Família & Amigos (Itens 34–35): "Pensei em você", "Mandei um oi", adicionar familiar e abrir versão leve
    tabs = wrapper.findAll('[role="tab"]');
    await tabs.find((t) => t.text().includes('Família & Amigos'))?.trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-thought-of-you="true"]').text()).toContain('Viagem para o Chile');

    await wrapper.find('[data-touch-person="person-2"]').trigger('click');
    await flushPromises();

    await wrapper.find('[data-input="new-person-name"]').setValue('Mãe');
    await wrapper.find('[data-select="new-person-role"]').setValue('family');
    await wrapper.find('[data-input="new-person-topic"]').setValue('Receita de bolo');
    await wrapper.find('[data-action="add-family-friend"]').trigger('submit');
    await flushPromises();

    // Edita intervalo e último assunto do amigo inline (Item 34)
    await wrapper.find('[data-edit-person="person-2"]').trigger('click');
    await wrapper.find('[data-edit-person-interval="person-2"]').setValue('14');
    await wrapper.find('[data-edit-person-topic="person-2"]').setValue('Fotos da Patagônia');
    await wrapper.find('[data-save-person-edit="person-2"]').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Fotos da Patagônia');

    // Ao selecionar amigo (role !== 'partner'), entra na versão leve (5 abas e sem card de parceira no Mapa)
    await wrapper.find('[data-select-person="person-2"]').trigger('click');
    await flushPromises();
    const lightTabs = wrapper.findAll('[role="tab"]');
    expect(lightTabs).toHaveLength(5);
    expect(lightTabs.some((t) => t.text().includes('Encontros'))).toBe(false);
    await lightTabs[1]?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).not.toContain('Objetivos dela');
    expect(wrapper.text()).toContain('Preferências de contato / apoio');
  });
});
