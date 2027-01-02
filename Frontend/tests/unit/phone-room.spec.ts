// O Quarto no celular, tocado de ponta a ponta com a API simulada. Nomes fictícios.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useRoomDraft } from '~/composables/useRoomDraft';
import { todayKey } from '~/composables/utils/dayKeys';
import PrivateRoomView from '~/features/relationships/components/PrivateRoomView.vue';

type Body = Record<string, unknown>;
const api = vi.hoisted(() => ({ fetch: vi.fn() }));
const askConfirm = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));
vi.mock('~/composables/ui/useConfirm', async (original) => ({
  ...(await original<object>()),
  askConfirm,
}));

const person = (id: string, displayName: string, role: string, over: Body = {}): Body => ({
  id,
  displayName,
  role,
  isPrimaryPartner: role === 'partner',
  nickname: '',
  essentials: { sizes: [], allergies: [], favorites: [], supportStyle: '' },
  circle: [],
  goals: [],
  notesSummary: '',
  checkInIntervalDays: null,
  lastTopic: '',
  ...over,
});

describe('Quarto no celular', () => {
  let view: VueWrapper;
  let status: Body;
  let people: Body[];
  let threads: Body[];
  let thoughts: Body[];
  let broken: string | null;
  let sent: Array<{ call: string; body?: Body }>;
  let safety: Body;

  const text = (selector: string) =>
    document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  async function press(selector: string, words = '') {
    const found = [...document.querySelectorAll<HTMLButtonElement>(selector)].find((el) =>
      `${el.textContent} ${el.getAttribute('aria-label')}`.includes(words),
    );
    if (!found) throw new Error(`sem "${words}" em ${selector}`);
    if (found.disabled) throw new Error(`"${words}" está desligado`);
    found.click();
    await flushPromises();
  }
  async function write(selector: string, value: string) {
    const field = document.querySelector<HTMLInputElement>(selector);
    if (!field) throw new Error(`sem campo ${selector}`);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await flushPromises();
  }
  async function submit(selector: string) {
    document.querySelector(selector)!.dispatchEvent(new Event('submit', { cancelable: true }));
    await flushPromises();
  }
  const bodyOf = (call: string) => sent.filter((item) => item.call === call).at(-1)?.body;

  async function answer(url: string, options: { method?: string; body?: Body } = {}) {
    const path = url.replace('/relationships/', '').replace(/\?.*/, '');
    const call = `${options.method ?? 'GET'} ${path}`;
    sent.push({ call, body: options.body });
    if (broken === call) throw new Error('Sem conexão');
    const { body } = options;
    if (call === 'GET vault/status') return status;
    if (call === 'POST vault/setup') {
      status = { ...status, initialized: true };
      return { vaultToken: 'tok', recoveryCode: 'ABCD-EFGH-2345-6789', status };
    }
    if (call === 'POST vault/unlock') {
      if (body?.passphrase === '2468' || body?.recoveryCode) return { vaultToken: 'tok', status };
      throw new Error('Senha ou código de recuperação incorreto.');
    }
    if (call === 'PATCH vault/settings') return (status = { ...status, ...body });
    if (call === 'POST vault/recovery-code') return { recoveryCode: 'NOVO-NOVO-NOVO-NOVO' };
    if (call === 'GET people') return [...people];
    if (call === 'POST people') {
      const saved = person(`p${people.length + 1}`, String(body?.displayName), String(body?.role), body);
      people.push(saved);
      return saved;
    }
    if (call === 'GET thought-of-you') return thoughts;
    if (call === 'GET threads') return threads;
    if (call === 'POST notes')
      return { note: { id: 'n1', inInbox: true, ...body }, safetyNotice: safety };
    if (call.startsWith('PATCH threads/')) {
      return { thread: { ...threads[0], ...body }, safetyNotice: { triggered: false } };
    }
    if (call.startsWith('DELETE people/')) {
      people = people.filter((item) => !path.endsWith(String(item.id)));
      return { deleted: true };
    }
    return [];
  }

  async function start() {
    view = mount(PrivateRoomView, {
      attachTo: document.body,
      global: { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
    });
    await flushPromises();
  }
  async function unlock(secret = '2468') {
    await write('[data-input=vault-unlock-pass] input', secret);
    await submit('.cover-form');
  }

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    resetPhoneLayout();
    status = {
      initialized: true,
      paused: false,
      autoLockMinutes: 10,
      discreteNotifications: true,
      dueDiscreteReminderCount: 0,
    };
    people = [
      person('p1', 'Ana', 'partner'),
      person('p2', 'Lucas', 'friend', { lastTopic: 'a viagem' }),
    ];
    threads = [];
    thoughts = [];
    broken = null;
    sent = [];
    safety = { triggered: false, message: '', resources: [] };
    api.fetch.mockReset().mockImplementation(answer);
    askConfirm.mockReset().mockResolvedValue(true);
  });
  afterEach(() => {
    view.unmount();
    vi.unstubAllGlobals();
    resetPhoneLayout();
    document.body.innerHTML = '';
  });

  it('cria o diário, guarda o código até a pessoa anotar e abre a primeira página', async () => {
    status.initialized = false;
    people = [];
    await start();
    await write('[data-input=vault-setup-pass] input', '2468');
    await write('[data-input=vault-setup-confirm] input', '24x');
    expect(text('.cover')).toContain('As duas senhas estão diferentes.');
    await write('[data-input=vault-setup-confirm] input', '2468');
    await submit('.cover-form');
    expect(text('[data-recovery-code]')).toBe('ABCD-EFGH-2345-6789');
    await press('.cover-go', 'Já anotei');
    expect(text('.cover')).toContain('O diário está em branco');
    await press('.cover-go', 'Criar a primeira página');
    await write('[data-input=person-name]', 'Ana');
    await submit('.bottom-sheet form');
    expect(bodyOf('POST people')).toMatchObject({ role: 'partner', isPrimaryPartner: true });
    expect(text('.trail-card')).toContain('Sobre Ana');
  });

  it('trancado, mostra só o aviso neutro; a senha errada não abre e o código abre', async () => {
    status.dueDiscreteReminderCount = 2;
    await start();
    expect(text('.cover')).toContain('Você tem um lembrete');
    expect(document.body.textContent).not.toContain('Ana');
    await unlock('0000');
    expect(text('.cover-error')).toContain('incorreto');
    await press('.cover-link', 'Esqueci');
    await write('[data-input=vault-recovery-code]', 'ABCD');
    await submit('.bottom-sheet form');
    expect(bodyOf('POST vault/unlock')).toEqual({ recoveryCode: 'ABCD' });
    expect(text('h1')).toBe('Quarto');
    expect(document.querySelector('.bottom-sheet')).toBeNull();
  });

  it('sem conexão depois da senha, não diz que o diário está vazio e deixa tentar de novo', async () => {
    broken = 'GET people';
    await start();
    await unlock();
    expect(text('.cover')).toContain('As páginas não carregaram');
    expect(text('.cover')).not.toContain('em branco');
    broken = null;
    await press('.cover-go', 'Tentar de novo');
    expect(text('.trail-card')).toContain('Sobre Ana');
  });

  it('sem resposta do servidor, não oferece criar outro diário', async () => {
    broken = 'GET vault/status';
    await start();
    expect(text('.cover')).toContain('O Quarto não abriu');
    broken = null;
    await press('.cover-go', 'Tentar de novo');
    expect(text('.cover')).toContain('Diário trancado');
  });

  it('dá baixa no assunto do dia e, para um amigo, registra o oi', async () => {
    const today = todayKey();
    threads = [
      { id: 't1', kind: 'event', status: 'open', title: 'Prova', remindAt: today, targetDate: null },
    ];
    thoughts = [{ personId: 'p2', displayName: 'Lucas', role: 'friend' }];
    await start();
    await unlock();
    expect(text('.room-near')).toContain('Prova');
    await press('.room-near button', 'Perguntei');
    expect(bodyOf('PATCH threads/t1')).toEqual({ status: 'followed_up' });
    expect(document.querySelector('.room-near')).toBeNull();
    threads = [];
    await press('.shelf-person', 'Lucas');
    expect([...document.querySelectorAll('[data-place]')]).toHaveLength(3);
    expect(text('.room-near')).toContain('Último assunto: a viagem');
    await press('.room-near button', 'Falei hoje');
    expect(sent.some((item) => item.call === 'POST people/p2/touch')).toBe(true);
  });

  it('guarda a nota; se falhar, o texto fica na folha', async () => {
    await start();
    await unlock();
    await press('.room-capture');
    await write('.bottom-sheet textarea', 'Gosta de peônias');
    await press('.seg button', 'Eu percebi');
    broken = 'POST notes';
    await submit('.bottom-sheet form');
    expect(text('.bottom-sheet')).toContain('Sem conexão');
    expect(document.querySelector<HTMLTextAreaElement>('.bottom-sheet textarea')!.value).toBe(
      'Gosta de peônias',
    );
    broken = null;
    await submit('.bottom-sheet form');
    expect(bodyOf('POST notes')).toEqual({
      personId: 'p1',
      text: 'Gosta de peônias',
      origin: 'i_noticed',
      inInbox: true,
    });
    expect(document.querySelector('.bottom-sheet')).toBeNull();
  });

  it('o texto trazido de fora abre a folha, e o aviso de segurança aparece ao guardar', async () => {
    useRoomDraft().carry('tenho medo');
    safety = {
      triggered: true,
      message: 'Você merece segurança.',
      resources: [{ name: 'Central', contact: 'Ligue 180 (24h)', note: 'Sigiloso' }],
    };
    await start();
    await unlock();
    expect(document.querySelector<HTMLTextAreaElement>('.bottom-sheet textarea')!.value).toBe(
      'tenho medo',
    );
    await submit('.bottom-sheet form');
    expect(text('.bottom-sheet')).toContain('Você merece segurança.');
    expect(document.querySelector('.bottom-sheet a')?.getAttribute('href')).toBe('tel:180');
    await press('.bottom-close');
    await press('.room-support');
    expect(text('.bottom-sheet')).toContain('Central');
  });

  it('no cofre, ajusta, gera outro código e só apaga depois de confirmar', async () => {
    await start();
    await unlock();
    await press('.top-vault');
    await press('.vault-row', 'Trancar sozinho');
    await press('.seg button', '5 min');
    expect(bodyOf('PATCH vault/settings')).toEqual({ autoLockMinutes: 5 });
    await press('.vault-row', 'Exportar ou apagar');
    askConfirm.mockResolvedValueOnce(false);
    await press('[data-action=delete-person]');
    expect(sent.some((item) => item.call.startsWith('DELETE'))).toBe(false);
    await press('.bottom-close');
    await press('.vault-row', 'Senha e código');
    await press('[data-action=renew-recovery]');
    expect(text('[data-recovery-code]')).toBe('NOVO-NOVO-NOVO-NOVO');
    await press('.cover-go', 'Já anotei');
    await press('.top-vault');
    await press('.vault-row', 'Pausar');
    expect(text('.cover')).toContain('Quarto em pausa');
  });

  it('abre um lugar com a Pesquisa dentro e, ao trancar, nada continua na tela', async () => {
    await start();
    await unlock();
    await press('[data-place=gifts]');
    expect(text('.leaf-titles')).toContain('Presentes');
    await press('.seg button', 'Pesquisar');
    expect(text('.academy-leaf')).toContain('Nada é enviado ainda');
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    expect(document.querySelector('.academy-leaf')).toBeNull();
    expect(text('.cover')).toContain('Diário trancado');
    expect(document.body.textContent).not.toContain('Ana');
  });
});
