import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  onLiveView,
  reconnectDelay,
  resetLiveHandlers,
  retryLiveUpdates,
  startLiveUpdates,
  stopLiveUpdates,
  reviveLiveUpdates,
  RECONNECT_MAX_MS,
  SILENT_MS,
} from '~/composables/live/useLiveUpdates';
import { CLIENT_ID, CLIENT_ID_HEADER, clientIdHeaders } from '~/composables/live/clientId';

/** EventSource falso: o teste manda mensagens e derruba a conexão. */
class FakeSource {
  static all: FakeSource[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  closed = false;
  constructor(readonly url: string) {
    FakeSource.all.push(this);
  }
  close() {
    this.closed = true;
  }
  send(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent);
  }
  fail() {
    this.onerror?.(new Event('error'));
  }
}

const latest = () => FakeSource.all[FakeSource.all.length - 1]!;
const open = () => startLiveUpdates('http://api/events/stream', (url) => new FakeSource(url));

describe('avisos ao vivo (Fase 7, Onda C)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSource.all = [];
    resetLiveHandlers();
  });

  afterEach(() => {
    stopLiveUpdates();
    vi.useRealTimers();
  });

  it('chama quem assina a visão que mudou, e só ela', () => {
    const tasks = vi.fn();
    const character = vi.fn();
    onLiveView('tasks', tasks);
    onLiveView('character', character);
    open();
    latest().send({ type: 'ready' });
    latest().send({ type: 'view.updated', view: 'tasks', origin: 'outra-aba' });

    expect(tasks).toHaveBeenCalledWith({ type: 'view.updated', view: 'tasks', origin: 'outra-aba' });
    expect(character).not.toHaveBeenCalled();
  });

  it('depois de entrar, reconecta na hora em vez de esperar o intervalo', () => {
    open();
    latest().fail();
    expect(FakeSource.all).toHaveLength(1);
    retryLiveUpdates();
    expect(FakeSource.all).toHaveLength(2);
    // com a conexão aberta, não abre outra
    retryLiveUpdates();
    vi.advanceTimersByTime(RECONNECT_MAX_MS);
    expect(FakeSource.all).toHaveLength(2);
  });

  it('na volta depois de um silêncio longo, abre de novo e busca tudo', () => {
    const tasks = vi.fn();
    onLiveView('tasks', tasks);
    open();
    latest().send({ type: 'ready' });

    vi.advanceTimersByTime(SILENT_MS - 1);
    expect(reviveLiveUpdates()).toBe(false);

    vi.advanceTimersByTime(1);
    expect(reviveLiveUpdates()).toBe(true);
    expect(FakeSource.all[0]!.closed).toBe(true);
    latest().send({ type: 'ready' });
    expect(tasks).toHaveBeenCalledWith(null);
  });

  it('com os batimentos chegando, a volta não mexe na conexão', () => {
    open();
    latest().send({ type: 'ready' });
    vi.advanceTimersByTime(SILENT_MS);
    latest().send({ type: 'heartbeat' });

    expect(reviveLiveUpdates()).toBe(false);
    expect(FakeSource.all).toHaveLength(1);
  });

  it('não busca de novo o que esta aba acabou de mudar', () => {
    const tasks = vi.fn();
    onLiveView('tasks', tasks);
    open();
    latest().send({ type: 'view.updated', view: 'tasks', origin: CLIENT_ID });
    expect(tasks).not.toHaveBeenCalled();
  });

  it('desfazer a assinatura para de chamar', () => {
    const tasks = vi.fn();
    const off = onLiveView('tasks', tasks);
    open();
    off();
    latest().send({ type: 'view.updated', view: 'tasks' });
    expect(tasks).not.toHaveBeenCalled();
  });

  it('reconecta com espera crescente e, de volta, busca tudo de novo uma vez', () => {
    const tasks = vi.fn();
    const projects = vi.fn();
    onLiveView('tasks', tasks);
    onLiveView('projects', projects);
    open();
    latest().send({ type: 'ready' }); // primeira conexão: nada a buscar
    expect(tasks).not.toHaveBeenCalled();

    latest().fail();
    expect(latest().closed).toBe(true);
    vi.advanceTimersByTime(reconnectDelay(0) - 1);
    expect(FakeSource.all).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeSource.all).toHaveLength(2);

    latest().fail(); // caiu de novo: a espera dobra
    vi.advanceTimersByTime(reconnectDelay(0));
    expect(FakeSource.all).toHaveLength(2);
    vi.advanceTimersByTime(reconnectDelay(1) - reconnectDelay(0));
    expect(FakeSource.all).toHaveLength(3);

    latest().send({ type: 'ready' });
    expect(tasks).toHaveBeenCalledTimes(1);
    expect(tasks).toHaveBeenCalledWith(null);
    expect(projects).toHaveBeenCalledTimes(1);
  });

  it('a espera tem teto', () => {
    expect(reconnectDelay(0)).toBe(1000);
    expect(reconnectDelay(3)).toBe(8000);
    expect(reconnectDelay(20)).toBe(RECONNECT_MAX_MS);
  });

  it('abre uma conexão só por aba', () => {
    open();
    open();
    expect(FakeSource.all).toHaveLength(1);
  });

  it('mensagem estranha e batimento não chamam ninguém', () => {
    const tasks = vi.fn();
    onLiveView('tasks', tasks);
    open();
    latest().onmessage?.({ data: 'não é json' } as MessageEvent);
    latest().send({ type: 'heartbeat' });
    expect(tasks).not.toHaveBeenCalled();
  });

  it('só gravação leva o cabeçalho da aba', () => {
    expect(clientIdHeaders('GET')).toEqual({});
    expect(clientIdHeaders(undefined)).toEqual({});
    expect(clientIdHeaders('post')).toEqual({ [CLIENT_ID_HEADER]: CLIENT_ID });
    expect(clientIdHeaders('DELETE')).toEqual({ [CLIENT_ID_HEADER]: CLIENT_ID });
  });
});

const storeMocks = vi.hoisted(() => ({
  loadTasks: vi.fn(),
  loadProjects: vi.fn(),
  scheduleCharacterRefresh: vi.fn(),
}));
vi.mock('~/stores/task', () => ({ useTaskStore: () => ({ loadTasks: storeMocks.loadTasks }) }));
vi.mock('~/stores/project', () => ({
  useProjectStore: () => ({ loadProjects: storeMocks.loadProjects }),
}));
vi.mock('~/composables/useCharacter', () => ({
  scheduleCharacterRefresh: storeMocks.scheduleCharacterRefresh,
}));

describe('qual store busca de novo', () => {
  let off: () => void;

  beforeEach(async () => {
    resetLiveHandlers();
    Object.values(storeMocks).forEach((mock) => mock.mockReset());
    const { registerLiveStores } = await import('~/composables/live/liveStores');
    off = registerLiveStores();
    open();
  });

  afterEach(() => {
    off();
    stopLiveUpdates();
  });

  it('tarefas recarregam o mural; projetos, a lista; a ficha, o personagem', () => {
    latest().send({ type: 'view.updated', view: 'tasks' });
    expect(storeMocks.loadTasks).toHaveBeenCalledWith(true);
    expect(storeMocks.loadProjects).not.toHaveBeenCalled();

    latest().send({ type: 'view.updated', view: 'projects' });
    expect(storeMocks.loadProjects).toHaveBeenCalledWith(true);

    latest().send({ type: 'view.updated', view: 'character' });
    expect(storeMocks.scheduleCharacterRefresh).toHaveBeenCalledWith(0);
  });

  it('visão sem store (Gantt) não recarrega nada', () => {
    latest().send({ type: 'view.updated', view: 'gantt' });
    expect(storeMocks.loadTasks).not.toHaveBeenCalled();
    expect(storeMocks.loadProjects).not.toHaveBeenCalled();
  });
});
