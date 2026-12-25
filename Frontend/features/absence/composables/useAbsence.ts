// Modo ausência e a volta depois de sumir (Fase 17B, itens 22 e 23). Um estado só para o app inteiro; os dias que as
// regras de prazo consultam ficam em `utils/absence.ts`.
import { ref, shallowRef } from 'vue';
import { apiErrorMessage, apiRequest } from '~/composables/api/http';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { onReconnect } from '~/composables/offline/connection';
import { notify } from '~/composables/ui/useNotice';
import { offerUndo } from '~/composables/ui/useUndo';
import { scheduleCharacterRefresh } from '~/composables/useCharacter';
import { cyclePlanVersion } from '~/composables/useCyclePlan';
import { offerRestore } from '~/composables/useTaskArchive';
import { absences, type AbsencePeriod, type DaySpan } from '~/composables/utils/absence';
import { todayKey, type DayKey } from '~/composables/utils/dayKeys';
import { useTaskStore } from '~/stores/task';

/** A volta que espera resposta: dias sem abrir o app, ou uma ausência marcada que acabou. */
export interface Comeback extends DaySpan {
  reason: 'unused' | 'away';
}
export interface Restored {
  hp: number;
  /** De quantos dias ficou a sequência, ou `null` se ela não mudou. */
  streak: number | null;
}
interface AbsencesView {
  periods: AbsencePeriod[];
  comeback: Comeback | null;
  restored?: Restored;
}
export interface ComebackAnswer {
  wasAway: boolean;
  focusTaskIds: string[];
  moves: Array<{ taskId: string; to: DayKey | null }>;
  archiveTaskIds: string[];
}

const comeback = shallowRef<Comeback | null>(null);
const busy = ref(false);
/** O dia de hoje, que muda sozinho com o app aberto. */
const today = ref<DayKey>(todayKey());
let visitedDay: DayKey = '';
let visiting = false;
let nextVisitAt = 0;

/** Os períodos já chegaram, ou não vão chegar agora: antes disso um aviso sairia no meio de uma ausência. */
let settled: () => void = () => undefined;
let known = new Promise<void>((resolve) => (settled = resolve));
export const absencesKnown = (): Promise<void> => known;

/** Entre uma tentativa e outra de avisar a visita, sem servidor. */
const VISIT_RETRY_MS = 60_000;
const DAY_CHECK_MS = 60_000;
const VISIT_EVENTS = ['pointerdown', 'keydown'] as const;

/** Volta ao estado de antes de começar (usado nos testes). */
export function resetAbsence() {
  absences.value = [];
  comeback.value = null;
  busy.value = false;
  today.value = todayKey();
  visitedDay = '';
  visiting = false;
  nextVisitAt = 0;
  known = new Promise((resolve) => (settled = resolve));
}

const withZone = <T extends object>(body: T) => ({
  ...body,
  tzOffsetMinutes: new Date().getTimezoneOffset(),
});

function take(view: AbsencesView | null | undefined) {
  if (!Array.isArray(view?.periods)) return;
  absences.value = view.periods;
  comeback.value = view.comeback ?? null;
}

/** Os dias mudaram: o que o servidor calcula com eles precisa vir de novo. O plano do dia já observa os períodos. */
function refreshAround() {
  scheduleCharacterRefresh(0);
  cyclePlanVersion.value += 1;
  void useTaskStore().loadHabitsDashboard();
}

/** "40 de vida e a sequência de 12 dias"; vazio quando nada voltou. */
export const restoredText = (restored?: Restored): string =>
  [
    restored?.hp ? `${restored.hp} de vida` : '',
    restored?.streak
      ? `a sequência de ${restored.streak} ${restored.streak === 1 ? 'dia' : 'dias'}`
      : '',
  ]
    .filter(Boolean)
    .join(' e ');

const withRestored = (text: string, restored?: Restored): string => {
  const back = restoredText(restored);
  return back ? `${text} De volta: ${back}.` : text;
};

async function load() {
  // sem servidor, ficam os períodos que já estavam na tela
  take(await apiRequest<AbsencesView>('/absences').catch(() => null));
}

/** Conta ao servidor que o app foi aberto hoje: é assim que ele percebe que a pessoa sumiu. Uma vez por dia. */
async function visit() {
  const day = todayKey();
  today.value = day;
  if (visiting || visitedDay === day || Date.now() < nextVisitAt) return;
  visiting = true;
  nextVisitAt = Date.now() + VISIT_RETRY_MS;
  try {
    const view = await apiRequest<AbsencesView>('/absences/visit', {
      method: 'POST',
      body: withZone({}),
    });
    visitedDay = day;
    nextVisitAt = 0;
    take(view);
    if (view?.restored?.hp) scheduleCharacterRefresh(0);
  } catch {
    // sem servidor: tenta de novo no próximo uso e, enquanto isso, vale a cópia deste aparelho
    if (!absences.value.length) await load();
  } finally {
    visiting = false;
  }
}

/** Começa a ouvir (uma vez, no `app.vue`). Devolve a função que para. */
export function startAbsence(): () => void {
  const onUse = () => void visit();
  const onVisible = () => {
    if (document.visibilityState === 'visible') onUse();
  };
  document.addEventListener('visibilitychange', onVisible);
  // o app pode ficar aberto de um dia para o outro
  for (const name of VISIT_EVENTS) window.addEventListener(name, onUse, { passive: true });
  const stops = [
    onLiveView('absences', () => void load()),
    onReconnect(() => {
      nextVisitAt = 0;
      void load().then(visit);
    }),
  ];
  const clock = setInterval(() => (today.value = todayKey()), DAY_CHECK_MS);
  void visit().then(settled);
  return () => {
    clearInterval(clock);
    document.removeEventListener('visibilitychange', onVisible);
    for (const name of VISIT_EVENTS) window.removeEventListener(name, onUse);
    for (const stop of stops) stop();
  };
}

export function useAbsence() {
  /** Faz o pedido e guarda a resposta. Devolve o erro para a tela mostrar, ou a resposta. */
  async function send(
    path: string,
    options: Parameters<typeof apiRequest>[1],
    failure: string,
  ): Promise<{ view?: AbsencesView; problem?: string }> {
    if (busy.value) return { problem: '' };
    busy.value = true;
    try {
      const view = await apiRequest<AbsencesView>(path, options);
      take(view);
      return { view };
    } catch (error) {
      return { problem: apiErrorMessage(error, failure) };
    } finally {
      busy.value = false;
    }
  }

  async function mark(span: DaySpan): Promise<string | null> {
    const { view, problem } = await send(
      '/absences',
      { method: 'POST', body: withZone({ from: span.from, to: span.to }) },
      'Não foi possível marcar agora. Tente de novo.',
    );
    if (!view) return problem ?? '';
    notify(withRestored('Ausência marcada.', view.restored), 'success');
    refreshAround();
    return null;
  }

  /** "Voltei antes": a partir de hoje tudo volta a contar. */
  async function end(period: AbsencePeriod): Promise<void> {
    const { view, problem } = await send(
      `/absences/${period.id}/end`,
      { method: 'POST', body: withZone({}) },
      'Não foi possível encerrar agora. Tente de novo.',
    );
    if (!view) {
      if (problem) notify(problem, 'error');
      // pode ter acabado ou sumido por outro aparelho
      void load();
      return;
    }
    if (!view.comeback) notify('Ausência encerrada. Hoje já conta.', 'success');
    refreshAround();
  }

  async function remove(period: AbsencePeriod): Promise<void> {
    const { view, problem } = await send(
      `/absences/${period.id}`,
      { method: 'DELETE' },
      'Não foi possível apagar agora. Tente de novo.',
    );
    if (!view) {
      if (problem) notify(problem, 'error');
      void load();
      return;
    }
    refreshAround();
    offerUndo({
      text: 'Período de ausência apagado.',
      undo: async () => {
        const refused = await mark(period);
        if (refused) notify(refused, 'error');
      },
    });
  }

  async function answer(body: ComebackAnswer): Promise<string | null> {
    const { view, problem } = await send(
      '/absences/comeback',
      { method: 'POST', body: withZone(body) },
      'Não foi possível guardar agora. Tente de novo.',
    );
    if (!view) return problem ?? '';
    await useTaskStore().loadTasks(true);
    refreshAround();
    notify(withRestored('Pronto, o dia está arrumado.', view.restored), 'success');
    const count = body.archiveTaskIds.length;
    if (count) {
      offerRestore(
        count === 1 ? '1 tarefa foi para “Um dia”.' : `${count} tarefas foram para “Um dia”.`,
        [...body.archiveTaskIds],
      );
    }
    return null;
  }

  async function dismiss(): Promise<void> {
    // some já: sem servidor, a pergunta volta na próxima vez
    comeback.value = null;
    await apiRequest('/absences/comeback/dismiss', { method: 'POST' }).catch(() => undefined);
  }

  return { absences, comeback, busy, today, load, mark, end, remove, answer, dismiss };
}
