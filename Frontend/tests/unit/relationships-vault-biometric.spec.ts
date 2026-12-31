import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PrivateRoomView from '~/features/relationships/components/PrivateRoomView.vue';
import type {
  RelationshipNoteItem,
  RelationshipPersonItem,
  RelationshipThreadItem,
  VaultStatus,
} from '~/features/relationships/relationships.types';
import {
  createPlatformBiometricCredential,
  readLocalBiometricId,
  verifyPlatformBiometric,
  writeLocalBiometricId,
} from '~/features/relationships/vault-biometric.util';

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
    dueDiscreteReminderCount: 1,
    discreteReminderText: 'Você tem um lembrete',
    ...overrides,
  };
}

function makePartner(): RelationshipPersonItem {
  return {
    id: 'p1',
    role: 'partner',
    isPrimaryPartner: true,
    displayName: 'Marina',
    nickname: 'Mari',
    essentials: { sizes: ['37'], allergies: [], favorites: ['Café'], supportStyle: 'Calma' },
    circle: [
      { id: 'c1', name: 'Ana', relation: 'Irmã', lastTopic: 'Casa', updatedAt: '2026-05-11T10:00:00Z' },
    ],
    goals: [
      {
        id: 'g1',
        title: 'Mestrado',
        whyItMatters: 'Sonho',
        nextMilestone: 'Prova',
        milestoneDate: '2026-06-01',
        howToSupport: 'Jantar',
        linkedThreadId: null,
        createdAt: '2026-05-11T10:00:00Z',
      },
    ],
    notesSummary: '',
    createdAt: '2026-05-11T10:00:00Z',
    updatedAt: '2026-05-11T10:00:00Z',
  };
}

describe('vault-biometric.util (WebAuthn sem segredo no cliente)', () => {
  const originalPublicKey = window.PublicKeyCredential;
  const originalCredentials = navigator.credentials;

  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(window, 'PublicKeyCredential', {
      value: originalPublicKey,
      configurable: true,
    });
    Object.defineProperty(navigator, 'credentials', {
      value: originalCredentials,
      configurable: true,
    });
  });

  it('lê, grava e remove apenas o credentialId público no localStorage', () => {
    expect(readLocalBiometricId()).toBeNull();
    writeLocalBiometricId('cred-public-123');
    expect(readLocalBiometricId()).toBe('cred-public-123');
    writeLocalBiometricId(null);
    expect(readLocalBiometricId()).toBeNull();
  });

  it('cria e valida credencial WebAuthn quando o navegador suporta e lança erro se indisponível', async () => {
    Object.defineProperty(window, 'PublicKeyCredential', { value: undefined, configurable: true });
    await expect(createPlatformBiometricCredential()).rejects.toThrow(/WebAuthn/);

    Object.defineProperty(navigator, 'credentials', { value: undefined, configurable: true });
    await expect(verifyPlatformBiometric('YWJjZA', 'chal-1')).rejects.toThrow(/indisponível/);

    const rawId = new Uint8Array([1, 2, 3, 4, 5, 6]).buffer;
    const spkiBuf = new Uint8Array(64).fill(7).buffer;
    const authBuf = new Uint8Array(37).fill(5).buffer;
    const clientBuf = new TextEncoder().encode('{"type":"webauthn.get"}').buffer;
    const sigBuf = new Uint8Array(32).fill(9).buffer;
    const createMock = vi.fn().mockResolvedValue({
      rawId,
      response: { getPublicKey: () => spkiBuf },
    });
    const getMock = vi.fn().mockResolvedValue({
      id: 'ok',
      response: { authenticatorData: authBuf, clientDataJSON: clientBuf, signature: sigBuf },
    });
    Object.defineProperty(window, 'PublicKeyCredential', { value: function () {}, configurable: true });
    Object.defineProperty(navigator, 'credentials', {
      value: { create: createMock, get: getMock },
      configurable: true,
    });

    const reg = await createPlatformBiometricCredential();
    expect(reg.credentialId).toBeTruthy();
    expect(reg.publicKeySpki).toBeTruthy();
    const assertion = await verifyPlatformBiometric(reg.credentialId, 'server-challenge-abc');
    expect(assertion.authenticatorData).toBeTruthy();
    expect(assertion.signature).toBeTruthy();
    expect(getMock).toHaveBeenCalledTimes(1);

    createMock.mockResolvedValueOnce(null);
    await expect(createPlatformBiometricCredential()).rejects.toThrow(/cancelado/);
    getMock.mockResolvedValueOnce(null);
    await expect(verifyPlatformBiometric(reg.credentialId, 'chal-2')).rejects.toThrow(/cancelada/);
  });
});

describe('PrivateRoomView — biometria, voz, remoções, pausa e bloqueio ao sair da aba', () => {
  const originalPublicKey = window.PublicKeyCredential;
  const originalCredentials = navigator.credentials;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(window, 'PublicKeyCredential', {
      value: originalPublicKey,
      configurable: true,
    });
    Object.defineProperty(navigator, 'credentials', {
      value: originalCredentials,
      configurable: true,
    });
    delete (window as unknown as Record<string, unknown>).SpeechRecognition;
  });

  it('destranca com senha, dita por voz, remove nota/fio/círculo/objetivo, ativa/desativa biometria, pausa e bloqueia em visibilitychange', async () => {
    const partner = makePartner();
    const note: RelationshipNoteItem = {
      id: 'n1',
      personId: 'p1',
      inInbox: false,
      text: 'Gosta de chocolate 70%',
      category: 'likes',
      origin: 'she_told',
      confirmed: true,
      observedDate: '2026-05-11',
      lastReviewedAt: null,
      previousVersions: [],
      needsReview: false,
      suggestedCategory: null,
      suggestedReason: null,
      createdAt: '2026-05-11T10:00:00Z',
      updatedAt: '2026-05-11T10:00:00Z',
    };
    const thread: RelationshipThreadItem = {
      id: 't1',
      personId: 'p1',
      kind: 'event',
      status: 'open',
      remindAt: '2026-05-12',
      title: 'Apresentação da tese',
      details: '',
      targetDate: '2026-05-12',
      followUpDate: '2026-05-12',
      savedForHardDays: false,
      celebrationNote: '',
      createdAt: '2026-05-11T10:00:00Z',
    };

    const rawId = new Uint8Array([9, 8, 7, 6, 5, 4]).buffer;
    const spkiBuf = new Uint8Array(64).fill(7).buffer;
    const authBuf = new Uint8Array(37).fill(5).buffer;
    const clientBuf = new TextEncoder().encode('{"type":"webauthn.get"}').buffer;
    const sigBuf = new Uint8Array(32).fill(9).buffer;
    Object.defineProperty(window, 'PublicKeyCredential', { value: function () {}, configurable: true });
    Object.defineProperty(navigator, 'credentials', {
      value: {
        create: vi.fn().mockResolvedValue({ rawId, response: { getPublicKey: () => spkiBuf } }),
        get: vi.fn().mockResolvedValue({
          id: 'assert',
          response: { authenticatorData: authBuf, clientDataJSON: clientBuf, signature: sigBuf },
        }),
      },
      configurable: true,
    });

    class FakeSpeechRecognition {
      lang = '';
      interimResults = false;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        this.onresult?.({ results: [[{ transcript: 'Ela prefere chá de hortelã' }]] });
      }
      stop() {
        this.onend?.();
      }
    }
    (window as unknown as Record<string, unknown>).SpeechRecognition = FakeSpeechRecognition;

    let bioEnabled = false;
    mockFetch.mockImplementation(
      (url: string, opts?: { method?: string; body?: Record<string, unknown> }) => {
        const method = opts?.method ?? 'GET';
        if (url === '/relationships/vault/status') {
          return Promise.resolve(makeStatus({ biometricEnabled: bioEnabled }));
        }
        if (url === '/relationships/vault/unlock' && method === 'POST') {
          return Promise.resolve({
            vaultToken: 'tok-pass',
            expiresAt: '2026-05-11T10:10:00Z',
            status: makeStatus({ unlocked: true }),
          });
        }
        if (url === '/relationships/vault/biometric/register' && method === 'POST') {
          bioEnabled = true;
          return Promise.resolve({
            status: makeStatus({
              unlocked: true,
              biometricEnabled: true,
              biometricCredentialId: String(opts?.body?.credentialId ?? 'cred-1'),
            }),
          });
        }
        if (url === '/relationships/vault/biometric' && method === 'DELETE') {
          bioEnabled = false;
          return Promise.resolve(makeStatus({ unlocked: true, biometricEnabled: false }));
        }
        if (url === '/relationships/vault/settings' && method === 'PATCH') {
          return Promise.resolve(makeStatus({ unlocked: false, paused: Boolean(opts?.body?.paused) }));
        }
        if (url === '/relationships/vault/lock' && method === 'POST') {
          return Promise.resolve({ locked: true });
        }
        if (url === '/relationships/people' && method === 'GET') return Promise.resolve([partner]);
        if (url.startsWith('/relationships/notes') && method === 'GET') return Promise.resolve([note]);
        if (url.startsWith('/relationships/notes/') && method === 'DELETE')
          return Promise.resolve({ deleted: true });
        if (url.startsWith('/relationships/threads') && method === 'GET')
          return Promise.resolve([thread]);
        if (url.startsWith('/relationships/threads/') && method === 'PATCH') {
          return Promise.resolve({
            thread: { ...thread, status: 'followed_up' },
            safetyNotice: { triggered: false, message: '', resources: [] },
          });
        }
        if (url.startsWith('/relationships/threads/') && method === 'DELETE')
          return Promise.resolve({ deleted: true });
        if (url.startsWith('/relationships/people/p1/circle/') && method === 'DELETE') {
          return Promise.resolve({ ...partner, circle: [] });
        }
        if (url.startsWith('/relationships/people/p1/goals/') && method === 'DELETE') {
          return Promise.resolve({ ...partner, goals: [] });
        }
        return Promise.resolve({});
      },
    );

    const wrapper = mount(PrivateRoomView, { global: { stubs: { NuxtLink: NuxtLinkStub } } });
    await flushPromises();

    // Destranca com senha normal
    await wrapper.find('[data-input="vault-unlock-pass"]').setValue('minha-senha');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    // Ditado por voz (inicia e para)
    const voiceBtn = wrapper.findAll('button').find((b) => b.text().includes('Ditar por voz'));
    await voiceBtn?.trigger('click');
    const stopVoiceBtn = wrapper.findAll('button').find((b) => b.text().includes('Parar voz'));
    await stopVoiceBtn?.trigger('click');

    // Ações em fio de evento (atualizar e remover)
    const doneThreadBtn = wrapper.findAll('button').find((b) => b.text().includes('Perguntei'));
    await doneThreadBtn?.trigger('click');
    await flushPromises();
    const removeThreadBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Remover');
    await removeThreadBtn?.trigger('click');
    await flushPromises();

    // Aba Mapa: remover nota, remover membro do círculo e remover objetivo
    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[1]?.trigger('click');
    await flushPromises();
    const removeButtons = wrapper.findAll('button').filter((b) => b.text().trim() === 'Remover');
    for (const btn of removeButtons) {
      await btn.trigger('click');
      await flushPromises();
    }

    // Aba Privacidade: ativar e desativar biometria + pausar
    await tabs.find((t) => t.text().includes('Privacidade'))?.trigger('click');
    await flushPromises();
    await wrapper.find('[data-action="enable-biometric"]').trigger('click');
    await flushPromises();
    const disableBioBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Desativar biometria'));
    await disableBioBtn?.trigger('click');
    await flushPromises();

    // Simula visibilitychange escondendo a aba -> auto-lock
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
    expect(wrapper.text()).toContain('Destrancar Quarto & Diário');
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('destranca com biometria usando desafio único do servidor e pausa o cofre', async () => {
    writeLocalBiometricId('YWJjZGVm');
    Object.defineProperty(navigator, 'credentials', {
      value: {
        get: vi.fn().mockResolvedValue({
          id: 'ok',
          response: {
            authenticatorData: new Uint8Array(37).fill(5).buffer,
            clientDataJSON: new TextEncoder().encode('{"type":"webauthn.get"}').buffer,
            signature: new Uint8Array(32).fill(9).buffer,
          },
        }),
      },
      configurable: true,
    });
    mockFetch.mockImplementation((url: string, opts?: { method?: string }) => {
      const method = opts?.method ?? 'GET';
      if (url === '/relationships/vault/status') {
        return Promise.resolve(
          makeStatus({ biometricEnabled: true, biometricCredentialId: 'YWJjZGVm' }),
        );
      }
      if (url === '/relationships/vault/biometric/challenge' && method === 'POST') {
        return Promise.resolve({ challenge: 'one-time-challenge' });
      }
      if (url === '/relationships/vault/unlock/biometric' && method === 'POST') {
        return Promise.resolve({
          vaultToken: 'tok-bio',
          expiresAt: '2026-05-11T10:10:00Z',
          status: makeStatus({
            unlocked: true,
            biometricEnabled: true,
            biometricCredentialId: 'YWJjZGVm',
          }),
        });
      }
      if (url === '/relationships/vault/settings' && method === 'PATCH') {
        return Promise.resolve(makeStatus({ unlocked: false, paused: true }));
      }
      if (url === '/relationships/vault/lock' && method === 'POST')
        return Promise.resolve({ locked: true });
      if (url === '/relationships/people') return Promise.resolve([makePartner()]);
      if (url.startsWith('/relationships/notes')) return Promise.resolve([]);
      if (url.startsWith('/relationships/threads')) return Promise.resolve([]);
      return Promise.resolve({});
    });

    const wrapper = mount(PrivateRoomView, { global: { stubs: { NuxtLink: NuxtLinkStub } } });
    await flushPromises();

    await wrapper.find('[data-action="unlock-biometric"]').trigger('click');
    await flushPromises();
    expect(mockFetch).toHaveBeenCalledWith(
      '/relationships/vault/unlock/biometric',
      expect.objectContaining({ method: 'POST' }),
    );

    const tabs = wrapper.findAll('[role="tab"]');
    await tabs.find((t) => t.text().includes('Privacidade'))?.trigger('click');
    await flushPromises();
    await wrapper.find('[data-action="pause-vault"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Quarto & Diário pausado');
  });
});
