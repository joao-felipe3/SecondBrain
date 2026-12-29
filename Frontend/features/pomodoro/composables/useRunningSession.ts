// Conta ao servidor o que corre no cronômetro deste navegador, para o fim do foco e da pausa avisar também com o app
// fechado (Fase 17, itens 16 e 30) e os outros aparelhos mostrarem o que corre aqui (item 21). Montado uma vez em
// `app.vue`.
import { computed, onBeforeUnmount, watch } from 'vue';
import {
  ending,
  pushWasShown,
  readDevice,
  saveDevice,
  type Ending,
} from '~/composables/live/runningSession';
import { onReconnect } from '~/composables/offline/connection';
import { useApiFetch } from '~/composables/useApiFetch';
import { usePomodoro } from '~/composables/usePomodoro';
import { usePushNotifications } from '~/composables/usePushNotifications';
import { useNextBreak } from '~/composables/useRecovery';
import { useSettings } from '~/composables/useSettings';
import { finish } from '~/composables/utils/pomodoroMachine';

/** O servidor espera pouco pela palavra da tela: depois disto ele já avisou sozinho. */
const FRESH_MS = 10_000;
/** Um pedido preso (sem sinal, ou à espera da senha) mandaria um tempo que já passou: recomeça com o de agora. */
const REQUEST_MS = 10_000;
const RETRY_MS = 15_000;

export function useRunningSession() {
  const { fetch } = useApiFetch();
  const { state, config, init, tick } = usePomodoro();
  const { settings, effective, ensureSettings } = useSettings();
  const { endpointHere } = usePushNotifications();
  const nextBreak = useNextBreak();

  /** O que o servidor precisa saber, só com o que não muda a cada segundo. */
  const running = computed(() => {
    const { status, kind, endsAt, taskId } = state.value;
    if (status !== 'running' || endsAt === null) return null;
    const notices = effective.value.pushNotificationsEnabled;
    const { next } = finish(state.value, endsAt, true, config.value);
    const rest = nextBreak.value;
    return {
      notices,
      kind,
      taskId,
      endsAt,
      next: next.status === 'running' ? { kind: next.kind, seconds: next.plannedSeconds } : null,
      // depois do fim, quem avisa é o próprio fim
      // sem os avisos, a pausa é só da tela
      ultradian: notices && rest && rest.at < endsAt ? rest : undefined,
    };
  });

  const device = readDevice();
  /** Só desfaz o que este navegador contou, e uma segunda aba parada não derruba o cronômetro da primeira. */
  let told: string | null = device.announced ? '' : null;
  let isSending = false;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const wanted = () => (running.value ? JSON.stringify(running.value) : null);

  async function announce(over: Ending | null) {
    const endpoint = effective.value.pushNotificationsEnabled
      ? await endpointHere().catch(() => null)
      : null;
    const target = wanted();
    const now = Date.now();
    const secondsTo = (at: number) => Math.max(0, (at - now) / 1000);
    const { endsAt = now, ultradian, notices: _local, ...clock } = running.value ?? {};
    const isFresh = over && now - over.at < FRESH_MS;
    await fetch(`/running-sessions/${encodeURIComponent(device.key)}`, {
      method: 'PUT',
      signal: AbortSignal.timeout(REQUEST_MS),
      body: {
        running: target && {
          ...clock,
          endpoint,
          onPhone: /Android|Mobile/i.test(navigator.userAgent),
          secondsLeft: secondsTo(endsAt),
          ultradian: ultradian && { stretch: ultradian.stretch, seconds: secondsTo(ultradian.at) },
        },
        ended: isFresh ? { kind: over.kind, shownOn: over.seen ? endpoint : null } : null,
      },
    });
    told = target;
    Object.assign(device, { announced: target !== null, receives: endpoint !== null });
    saveDevice(device);
  }

  /** Um pedido por vez, sempre com o estado mais novo. */
  async function sync() {
    // sem as configurações, os avisos parecem desligados, e um foco em andamento seria esquecido
    if (isSending || !settings.value) return;
    isSending = true;
    clearTimeout(retry);
    try {
      while (wanted() !== told) {
        const over = ending.value;
        await announce(over);
        if (ending.value === over) ending.value = null;
      }
    } catch {
      // sem servidor: o cronômetro segue igual, e a próxima tentativa conta o que valer na hora
      retry = setTimeout(() => void sync(), RETRY_MS);
    } finally {
      isSending = false;
    }
  }

  /** O aviso apareceu enquanto o navegador segurava os segundos desta aba: ela se acerta já. */
  function onMessage({ data }: MessageEvent) {
    if (data?.type !== 'push-shown' || data.tag !== 'pomodoro') return;
    pushWasShown();
    tick();
  }

  // o estado guardado precisa estar lido: sem ele, um foco em andamento pareceria parado
  init();
  void ensureSettings();
  watch([running, settings], () => void sync(), { immediate: true });
  const stopListening = onReconnect(() => void sync());
  navigator.serviceWorker?.addEventListener('message', onMessage);
  onBeforeUnmount(() => {
    clearTimeout(retry);
    stopListening();
    navigator.serviceWorker?.removeEventListener('message', onMessage);
  });
}
