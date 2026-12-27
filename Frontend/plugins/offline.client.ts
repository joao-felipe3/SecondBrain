// O app instalado e o uso sem internet (Fase 17, item 15): registra o service worker, percebe quando a conexão cai e
// volta, e então envia o que ficou guardado e busca os dados de novo.
import { watch } from 'vue';
import { apiUrl } from '~/composables/api/http';
import { sessionLocked } from '~/composables/api/session';
import {
  checkConnection,
  offline,
  onReconnect,
  testDatabase,
  watchConnection,
} from '~/composables/offline/connection';
import {
  isOwnRecord,
  isSending,
  openOutbox,
  outboxItems,
  sendOutbox,
} from '~/composables/offline/outbox';
import { isStandalone, watchInstallOffer } from '~/composables/ui/useInstallApp';
import { notify } from '~/composables/ui/useNotice';
import { useBrainDump } from '~/composables/useBrainDump';
import { useCharacter } from '~/composables/useCharacter';
import { refreshNotes } from '~/composables/useNotes';
import { usePomodoro } from '~/composables/usePomodoro';
import { useSettings } from '~/composables/useSettings';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore } from '~/stores/player';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

const RETRY_MS = 20_000;
const PROBE_TIMEOUT_MS = 5000;

async function serverIsUp(): Promise<boolean> {
  const response = await fetch(apiUrl('/health'), {
    cache: 'no-store',
    signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
  });
  // só o Backend de desenvolvimento pode estar com o banco de teste
  if (import.meta.dev && response.ok) testDatabase.value = (await response.json()).testDatabase === true;
  return response.ok;
}

/** O que estava na tela veio da cópia guardada, ou já ficou velho. */
function refreshData() {
  void useTaskStore().loadTasks(true);
  void useTaskStore().loadHabitsDashboard();
  void useProjectStore().loadProjects(true);
  void usePlayerStore().load();
  void useCharacter().fetchCharacter();
  void useSettings().fetchSettings();
  void useAlertsStore().loadAlerts();
  refreshNotes();
}

export default defineNuxtPlugin((nuxtApp) => {
  watchInstallOffer();
  openOutbox();
  watchConnection(serverIsUp);

  nuxtApp.hook('app:mounted', () => {
    if (import.meta.dev) void checkConnection();
    else if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((error) => {
        console.warn('[offline] o service worker não foi registrado', error);
      });
      // instalado, o app pede para o navegador não apagar a cópia quando faltar espaço
      if (isStandalone()) void navigator.storage?.persist?.();
    }

    const pomodoro = usePomodoro();

    // o foco que terminou com o app fechado entra na fila agora, ao abrir: esse não esperou por internet
    const waiting = () => pomodoro.queue.value.filter((session) => session.waited).length;

    async function deliver() {
      if (sessionLocked.value) return;
      const sessions = waiting();
      await pomodoro.flushQueue();
      const sent = await sendOutbox();
      const total = sessions - waiting() + sent.filter(isOwnRecord).length;
      if (total === 1) notify('O que você fez sem internet já está no servidor.', 'success');
      else if (total > 1)
        notify(`${total} registros feitos sem internet já estão no servidor.`, 'success');
      if (sent.some((item) => item.kind === 'brain-dump')) void useBrainDump().refresh();
      // a nota já se atualiza com a própria resposta
      if (sent.some((item) => !['brain-dump', 'note'].includes(item.kind))) refreshData();
    }
    const tick = () => {
      // em desenvolvimento pergunta sempre, porque a resposta também diz qual banco está aberto
      if (offline.value || import.meta.dev) void checkConnection();
      // um envio em andamento é o de algo feito agora, com internet: não cabe o aviso de que chegou
      if (offline.value || isSending()) return;
      if (outboxItems.value.length || pomodoro.queue.value.length) void deliver();
    };

    onReconnect(() => void deliver().finally(refreshData));
    window.addEventListener('online', () => void checkConnection());
    window.addEventListener('offline', () => void checkConnection());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') tick();
    });
    watch(sessionLocked, (locked) => {
      if (!locked) tick();
    });
    setInterval(tick, RETRY_MS);
    void deliver();
    void useTaskStore().sendLeftBehind();
  });
});
