// O que a pessoa fez e ainda não chegou ao servidor (Fase 17, itens 15 e 42): check-ins, pensamentos da Caixa de
// Descarga, o pomodoro somado à tarefa, a distribuição do dia, os registros de peso e exercício e as notas. Fica no
// `localStorage` e é enviado, na ordem, quando há conexão. As sessões de foco têm a própria fila em `usePomodoro.ts`.
import { computed, ref } from 'vue';
import { apiErrorMessage, apiRequest, isUnreachable, toApiError, type HttpMethod } from '../api/http';
import { notify } from '../ui/useNotice';
import { offline } from './connection';
import { getUserId } from '../utils/userId';

export type OutboxKind =
  | 'mood'
  | 'morning'
  | 'brain-dump'
  | 'pomodoro'
  | 'day-layout'
  | 'wellbeing'
  | 'note'
  | 'training-session';

export interface OutboxItem {
  id: string;
  kind: OutboxKind;
  method: HttpMethod;
  path: string;
  body: Record<string, unknown>;
  /** Quando a pessoa fez. */
  at: string;
}

export const OUTBOX_KEY = 'secondbrain:offline:outbox';
/** O que o servidor recusou: sai da fila, mas fica guardado aqui (os 20 últimos). */
export const OUTBOX_REJECTED_KEY = 'secondbrain:offline:rejected';

const OLD_THOUGHTS_KEY = 'secondbrain:braindump:pending';

const items = ref<OutboxItem[]>([]);
let sending: Promise<OutboxItem[]> | null = null;

type Delivered = (item: OutboxItem, reply: unknown) => void;
const listeners = new Map<OutboxKind, Delivered>();

/** Quem precisa da resposta do servidor. É chamado antes de o item sair da fila, para a tela não piscar com o velho. */
export function onDelivered(kind: OutboxKind, listener: Delivered): void {
  listeners.set(kind, listener);
}

function read(key: string): OutboxItem[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** Relê o que está guardado (outra aba pode ter mudado) e aplica a mudança. */
function change(update: (current: OutboxItem[]) => OutboxItem[]): void {
  items.value = update(read(OUTBOX_KEY));
  try {
    window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(items.value));
  } catch {
    // sem localStorage: vale enquanto a página estiver aberta
  }
}

export function newLocalId(): string {
  // o `randomUUID` só existe em página segura (https ou localhost)
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Lê a fila guardada (ao abrir o app). */
export function openOutbox(): void {
  items.value = read(OUTBOX_KEY);
  adoptOldThoughts();
}

/** Até a Fase 17, o pensamento capturado durante o foco parava nesta chave e nunca chegava à Caixa de Descarga. */
function adoptOldThoughts(): void {
  const old = read(OLD_THOUGHTS_KEY) as unknown as Array<{ text?: string; createdAt?: string }>;
  if (!old.length) return;
  window.localStorage.removeItem(OLD_THOUGHTS_KEY);
  for (const { text, createdAt } of old) {
    if (!text) continue;
    const body = { text, source: 'focus-intrusion', clientId: newLocalId(), capturedAt: createdAt };
    const path = `/cognitive/${getUserId()}/brain-dump`;
    keepForLater({ kind: 'brain-dump', method: 'POST', path, body });
  }
}

export function keepForLater(item: Omit<OutboxItem, 'id' | 'at'> & Partial<OutboxItem>): void {
  const kept = { id: newLocalId(), at: new Date().toISOString(), ...item };
  change((current) => [...current, kept]);
}

/**
 * Tenta enviar; sem servidor, guarda para depois. Qualquer outra recusa (limite de um por hora, por exemplo) continua
 * sendo erro para a tela.
 */
export async function sendOrKeep<T>(
  send: () => Promise<T>,
  item: Parameters<typeof keepForLater>[0],
): Promise<{ kept: false; data: T } | { kept: true }> {
  try {
    return { kept: false, data: await send() };
  } catch (error) {
    if (!isUnreachable(error)) throw error;
    keepForLater(item);
    return { kept: true };
  }
}

async function sendAll(): Promise<OutboxItem[]> {
  const sent: OutboxItem[] = [];
  // um "apagar tudo" que falhou segura o que veio depois dele; senão, ao repetir, levaria junto os registros novos
  const held = new Set<OutboxKind>();
  for (const item of read(OUTBOX_KEY)) {
    if (held.has(item.kind)) continue;
    try {
      const reply = await apiRequest(item.path, { method: item.method, body: item.body });
      listeners.get(item.kind)?.(item, reply);
      sent.push(item);
    } catch (error) {
      const { status } = toApiError(error);
      if (isUnreachable(error) || status === 429) break;
      // erro do servidor: este item espera a próxima vez, e não segura os outros
      if (status >= 500) {
        if (item.method === 'DELETE') held.add(item.kind);
        continue;
      }
      const refused = [...read(OUTBOX_REJECTED_KEY), item].slice(-20);
      window.localStorage.setItem(OUTBOX_REJECTED_KEY, JSON.stringify(refused));
      notify(`Algo feito sem internet não foi aceito: ${apiErrorMessage(error)}`, 'error');
    }
    change((current) => current.filter((other) => other.id !== item.id));
  }
  return sent;
}

export const isSending = () => sending !== null;

/** Envia o que estiver guardado e devolve o que chegou. Duas abas não enviam ao mesmo tempo. */
export function sendOutbox(): Promise<OutboxItem[]> {
  if (!read(OUTBOX_KEY).length) return Promise.resolve([]);
  const locks = globalThis.navigator?.locks;
  sending ??= Promise.resolve(locks ? locks.request('secondbrain-outbox', sendAll) : sendAll()).finally(
    () => {
      sending = null;
    },
  );
  return sending;
}

/**
 * Guarda antes de enviar: fechar a página no meio não perde nada. `replaces` tira da fila a versão anterior da mesma
 * coisa (só a última distribuição do dia interessa).
 */
export async function deliver(
  item: Parameters<typeof keepForLater>[0],
  replaces: (other: OutboxItem) => boolean = () => false,
): Promise<void> {
  const id = newLocalId();
  change((current) => current.filter((other) => !replaces(other)));
  keepForLater({ ...item, id });
  if (offline.value) return;
  await sendOutbox();
  // um envio que já estava em andamento leu a fila antes de este item entrar
  if (items.value.some((other) => other.id === id)) await sendOutbox();
}

/** Tenta enviar o que está na fila e diz se ainda sobrou algo deste tipo: enquanto sobrar, o servidor está atrasado. */
export async function isWaiting(match: (item: OutboxItem) => boolean): Promise<boolean> {
  if (!read(OUTBOX_KEY).some(match)) return false;
  await sendOutbox();
  return read(OUTBOX_KEY).some(match);
}

export const outboxItems = items;

/** O que a pessoa fez. O pomodoro somado à tarefa não conta: é parte da sessão, que está na fila do Pomodoro. */
export const isOwnRecord = (item: OutboxItem) => item.kind !== 'pomodoro';
export const waitingCount = computed(() => items.value.filter(isOwnRecord).length);
