// Avisos ao vivo do Backend (SSE, Fase 7, Onda C): o servidor diz qual visão mudou e quem cuida dela busca de novo.
// Os dados não vêm no aviso. Uma conexão por aba, aberta pelo plugin `live-updates.client.ts`.
import { CLIENT_ID } from './clientId';

export type LiveView =
  | 'tasks'
  | 'projects'
  | 'gantt'
  | 'pert'
  | 'critical-path'
  | 'waves'
  | 'character'
  | 'pomodoro'
  | 'rpg'
  | 'monitoring'
  | 'alerts'
  | 'progress'
  | 'day-layout'
  | 'commitments'
  | 'absences'
  | 'week-priorities'
  | 'life-areas'
  | 'due-items'
  | 'notes'
  | 'wellbeing';

export interface ViewUpdatedMessage {
  type: 'view.updated';
  view: LiveView;
  projectId?: string;
  origin?: string;
}

type Handler = (message: ViewUpdatedMessage | null) => void;
type EventSourceLike = Pick<EventSource, 'close'> & {
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
};
type EventSourceFactory = (url: string) => EventSourceLike;

/** Espera antes de reconectar: 1 s, 2 s, 4 s… até 30 s. */
export const RECONNECT_BASE_MS = 1_000;
export const RECONNECT_MAX_MS = 30_000;
/** O servidor bate a cada 25 s: mais que dois batimentos sem nada, a conexão morreu calada. */
export const SILENT_MS = 60_000;

export function reconnectDelay(attempt: number): number {
  return Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** Math.max(0, attempt));
}

const handlers = new Map<LiveView, Set<Handler>>();
let source: EventSourceLike | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let attempts = 0;
let connectedBefore = false;
let connected = false;
let heardAt = 0;
let streamUrl = '';
// a sessão vai no cookie, e a API fica em outra porta ou endereço (ADR-025)
const openSource: EventSourceFactory = (url) => new EventSource(url, { withCredentials: true });
let createSource = openSource;

/**
 * Chama `handler` quando a visão mudar por outra aba (ou pelo servidor). Devolve a função que desfaz a assinatura.
 * O `handler` recebe `null` quando a conexão volta depois de cair: avisos podem ter se perdido e vale buscar tudo.
 */
export function onLiveView(view: LiveView, handler: Handler): () => void {
  const set = handlers.get(view) ?? new Set<Handler>();
  set.add(handler);
  handlers.set(view, set);
  return () => set.delete(handler);
}

/** Os avisos estão chegando? Sem conexão, quem depende deles precisa perguntar por conta própria. */
export const isLiveConnected = () => connected;

function refreshEverything() {
  const unique = new Set<Handler>();
  for (const set of handlers.values()) for (const handler of set) unique.add(handler);
  for (const handler of unique) safely(handler, null);
}

function safely(handler: Handler, message: ViewUpdatedMessage | null) {
  try {
    handler(message);
  } catch (error) {
    console.warn('[live] quem ouvia a visão falhou', error);
  }
}

/** Trata uma mensagem do fluxo (exportada para os testes). */
export function handleLiveMessage(raw: string) {
  let message: { type?: string; view?: LiveView; origin?: string };
  try {
    message = JSON.parse(raw);
  } catch {
    return;
  }
  heardAt = Date.now();
  if (message.type === 'ready') {
    attempts = 0;
    connected = true;
    if (connectedBefore) refreshEverything();
    connectedBefore = true;
    return;
  }
  if (message.type !== 'view.updated' || !message.view) return;
  // esta aba fez a mudança e já tem o dado: buscar de novo só faria a tela piscar
  if (message.origin && message.origin === CLIENT_ID) return;
  for (const handler of handlers.get(message.view) ?? []) {
    safely(handler, message as ViewUpdatedMessage);
  }
}

function connect() {
  reconnectTimer = null;
  heardAt = Date.now();
  const current = createSource(streamUrl);
  source = current;
  current.onmessage = (event) => handleLiveMessage(String(event.data));
  current.onerror = () => {
    // o EventSource tenta sozinho sem parar; aqui a espera cresce para não martelar o servidor fora do ar
    current.close();
    if (source !== current) return;
    source = null;
    connected = false;
    reconnectTimer = setTimeout(connect, reconnectDelay(attempts));
    attempts += 1;
  };
}

/** Abre a conexão (uma só por aba; chamar de novo não abre outra). */
export function startLiveUpdates(url: string, factory?: EventSourceFactory) {
  if (source || reconnectTimer) return;
  if (factory) createSource = factory;
  else if (typeof EventSource === 'undefined') return;
  streamUrl = url;
  connect();
}

/** A pessoa entrou de novo: reconecta já, sem esperar o próximo intervalo. */
export function retryLiveUpdates() {
  if (!reconnectTimer) return;
  clearTimeout(reconnectTimer);
  attempts = 0;
  connect();
}

/**
 * O app voltou para a frente. No celular o sistema congela a página e derruba a conexão sem avisar, e o que mudou
 * em outro aparelho não chega. Depois de um silêncio longo, abre de novo: o `ready` busca tudo (Fase 17, item 21).
 * Devolve se precisou.
 */
export function reviveLiveUpdates(now = Date.now()): boolean {
  if ((!source && !reconnectTimer) || now - heardAt < SILENT_MS) return false;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;
  source?.close();
  source = null;
  connected = false;
  attempts = 0;
  connect();
  return true;
}

/** Fecha a conexão e esquece o estado (troca de usuário, testes). As assinaturas ficam. */
export function stopLiveUpdates() {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;
  source?.close();
  source = null;
  attempts = 0;
  connected = false;
  connectedBefore = false;
  createSource = openSource;
}

/** Só para os testes: tira todas as assinaturas. */
export function resetLiveHandlers() {
  handlers.clear();
}

/** Para quem prefere o jeito de composable: `const { onLiveView } = useLiveUpdates()`. */
export const useLiveUpdates = () => ({
  onLiveView,
  start: startLiveUpdates,
  stop: stopLiveUpdates,
});
