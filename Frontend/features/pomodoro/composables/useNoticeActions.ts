// Os botões de um aviso que mexem no relógio, que vive neste navegador (Fase 17, item 31): "Pausar", na pausa do foco
// longo, e "Mais 10 min", no fim do foco e da pausa. Os demais botões o service worker responde direto ao servidor.
import { onBeforeUnmount } from 'vue';
import { notify } from '~/composables/ui/useNotice';
import { usePomodoro } from '~/composables/usePomodoro';
import { useBreakAnswer } from '~/composables/useRecovery';

export const NOTICE_DONE_KEY = 'secondbrain:pomodoro:notice';
export const EXTRA_SECONDS = 10 * 60;
/** Um aviso esquecido na gaveta não liga o relógio horas depois. */
const STALE_MS = 30 * 60_000;

export interface NoticeTap {
  action: string;
  /** Quando o aviso saiu: identifica o toque, para uma página recarregada não repeti-lo. */
  at: number;
  taskId?: string | null;
}

export function useNoticeActions() {
  const pomodoro = usePomodoro();
  const answerBreak = useBreakAnswer();

  function moreTime(taskId: string | null | undefined) {
    if (!pomodoro.isIdle.value && !pomodoro.isBreak.value) {
      notify('O relógio já está correndo.', 'info');
      return;
    }
    // a pausa que começou sozinha dá lugar aos 10 minutos (o estado muda na hora; o registro segue pela fila)
    if (!pomodoro.isIdle.value) void pomodoro.skip();
    if (taskId) pomodoro.startSprint(taskId, EXTRA_SECONDS);
    else pomodoro.extendBreak(EXTRA_SECONDS);
    notify('Mais 10 minutos no relógio.', 'success');
  }

  function isNew(at: number): boolean {
    try {
      if (Number(window.localStorage.getItem(NOTICE_DONE_KEY)) === at) return false;
      window.localStorage.setItem(NOTICE_DONE_KEY, String(at));
    } catch {
      // sem localStorage: vale o toque
    }
    return true;
  }

  function apply({ action, at, taskId }: NoticeTap) {
    if (action !== 'pause' && action !== 'more10') return;
    if (!(Date.now() - at < STALE_MS)) {
      notify('Este aviso é antigo: o relógio ficou como estava.', 'info');
      return;
    }
    if (!isNew(at)) return;
    pomodoro.init();
    if (action === 'more10') return moreTime(taskId);
    if (pomodoro.isRunning.value && !pomodoro.isBreak.value) pomodoro.pause();
    void answerBreak('pause');
  }

  /** O app estava fechado: o toque vem no endereço, que é limpo em seguida. */
  function applyFromAddress() {
    const url = new URL(window.location.href);
    const action = url.searchParams.get('notice');
    if (!action) return;
    const tap = { action, at: Number(url.searchParams.get('at')), taskId: url.searchParams.get('task') };
    for (const name of ['notice', 'at', 'task']) url.searchParams.delete(name);
    window.history.replaceState(window.history.state, '', url);
    apply(tap);
  }

  function onMessage({ data }: MessageEvent) {
    if (data?.type === 'notice-action') apply(data as NoticeTap);
  }

  /** No app Android, quem conta o toque é a parte nativa (ADR-044). */
  function onAppTap(event: Event) {
    apply((event as CustomEvent<NoticeTap>).detail);
  }

  applyFromAddress();
  navigator.serviceWorker?.addEventListener('message', onMessage);
  window.addEventListener('secondbrain:notice-action', onAppTap);
  onBeforeUnmount(() => {
    navigator.serviceWorker?.removeEventListener('message', onMessage);
    window.removeEventListener('secondbrain:notice-action', onAppTap);
  });
  return { apply };
}
