// Quests de Recuperação e a pausa por volta de 80 min de foco (Fase 14, itens 20 a 26). Estado único do app. O relógio
// do foco vive no navegador, então é ele que percebe a hora da pausa; o aviso e os prêmios são do servidor.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useApiFetch } from './useApiFetch';
import { currentCharacter, useCharacter } from './useCharacter';
import { useMonitoring } from './useMonitoring';
import { usePomodoro } from './usePomodoro';
import { useSettings } from './useSettings';
import { notify } from './ui/useNotice';
import { usePlayerStore } from '~/stores/player';
import { getUserId } from './utils/userId';
import { rememberDone } from './utils/recoveryCheck';
import {
  BREAK_MS,
  breakAt,
  breakIsDue,
  gainedText,
  observeFocus,
  restOf,
  type FocusTrack,
  type RecoveryQuestId,
  type RecoveryResult,
  type RecoveryView,
} from './utils/recovery';

const TRACK_KEY = 'secondbrain:recovery:track';
const QUEST_KEY = 'secondbrain:recovery:quest';
const STEP_MS = 10_000;
const SNOOZE_MS = 10 * 60_000;
const STALE_BREAK_MS = 30 * 60_000;
const DEFAULT_LIMIT_MINUTES = 80;
/** Caminhada esquecida há muito tempo não volta. */
const STALE_QUEST_MS = 2 * 3_600_000;

export interface ActiveQuest {
  id: RecoveryQuestId;
  startedAt: number;
}

const read = <T>(key: string): T | null => {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // sem localStorage: só não sobrevive ao recarregar
  }
};

const view = ref<RecoveryView | null>(null);
const isOpen = ref(false);
const quest = ref<ActiveQuest | null>(null);
const track = ref<FocusTrack | null>(null);
/** A quest começou fora da janela (na Taverna): desistir fecha a janela, em vez de mostrar a lista. */
const direct = ref(false);

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetRecoveryState() {
  view.value = null;
  isOpen.value = false;
  quest.value = null;
  track.value = null;
  direct.value = false;
}

const url = (path = '') => `/recovery/${encodeURIComponent(getUserId())}${path}`;
const stretchOf = (t: FocusTrack) => new Date(t.startedAt).toISOString();
const limitMinutes = () => view.value?.rhythm.minutes ?? DEFAULT_LIMIT_MINUTES;

function setTrack(next: FocusTrack | null) {
  track.value = next;
  write(TRACK_KEY, next);
}

function setQuest(next: ActiveQuest | null) {
  quest.value = next;
  write(QUEST_KEY, next);
}

/** Descansar com o relógio do foco correndo não é descanso: ele para e continua depois. */
function pauseFocus() {
  const pomodoro = usePomodoro();
  if (pomodoro.isRunning.value && !pomodoro.isBreak.value) pomodoro.pause();
}

/** Mostra o que o servidor devolveu; o XP da ficha vem da leitura do herói. */
function showGains({ rewarded, character }: Partial<RecoveryResult>) {
  if (character) useCharacter().snapshot.value = character;
  if (rewarded) void usePlayerStore().load();
}

export function useRecovery() {
  const { get, post } = useApiFetch();

  async function load() {
    try {
      const next = await get<RecoveryView>(url());
      if (next?.rhythm) view.value = next;
    } catch {
      // sem servidor: valem os números padrão
    }
  }

  function open() {
    isOpen.value = true;
    void load();
  }
  const close = () => {
    isOpen.value = false;
  };

  function start(id: RecoveryQuestId) {
    direct.value = false;
    pauseFocus();
    setQuest({ id, startedAt: Date.now() });
  }
  const cancel = () => setQuest(null);

  /** Começa sem passar pela lista. Só o suspiro, que tem guia, abre a janela. */
  function begin(id: RecoveryQuestId) {
    start(id);
    direct.value = true;
    if (id === 'sigh') open();
  }

  async function finish(): Promise<RecoveryResult | null> {
    const done = quest.value;
    if (!done) return null;
    const seconds = Math.round((Date.now() - done.startedAt) / 1000);
    try {
      const result = await post<RecoveryResult>(url('/complete'), { quest: done.id, seconds });
      setQuest(null);
      rememberDone(done.id, done.startedAt);
      showGains(result ?? {});
      if (view.value && result?.rewards) view.value = { ...view.value, rewards: result.rewards };
      return result;
    } catch {
      notify('Não foi possível registrar a quest agora. Tente de novo.', 'error');
      return null;
    }
  }

  return { view, isOpen, quest, direct, load, open, close, start, begin, cancel, finish };
}

/** O aviso da pausa está pedindo resposta? */
export const breakPending = computed(() => track.value?.phase === 'asked');

export function useBreakAnswer() {
  const { post } = useApiFetch();
  const { loadInterventions } = useMonitoring();

  return async function answer(kind: 'pause' | 'snooze' | 'bypass') {
    const current = track.value;
    if (!current) return;
    if (kind === 'pause') {
      pauseFocus();
      setTrack({ ...current, phase: 'accepted' });
      notify('Relógio parado. Depois de 3 minutos a pausa já conta.', 'info');
    } else if (kind === 'snooze') {
      setTrack({ ...current, phase: 'snoozed', snoozeUntil: Date.now() + SNOOZE_MS });
    } else {
      setTrack({ ...current, phase: 'closed' });
    }
    try {
      await post(url('/break/answer'), { stretch: stretchOf(current), answer: kind });
    } catch {
      // sem servidor: a resposta vale nesta tela
    }
    await loadInterventions();
  };
}

/** A pausa que o foco daqui vai pedir: com o app fechado, quem a sugere na hora é o servidor (Fase 17, item 30). */
export function useNextBreak() {
  const { state } = usePomodoro();
  const { effective } = useSettings();
  return computed(() => {
    const current = track.value;
    const at = breakAt(current, state.value, limitMinutes());
    if (!current || at === null || effective.value.ultradianBreakEnabled === false) return null;
    return { stretch: stretchOf(current), at };
  });
}

/** Acompanha o foco e chama a pausa na hora. Montado uma vez em `app.vue`. */
export function useUltradianBreak() {
  const { post } = useApiFetch();
  const { load } = useRecovery();
  const { interventions, loadInterventions } = useMonitoring();
  const { effective } = useSettings();
  const pomodoro = usePomodoro();
  let busy = false;

  /** A pausa sugerida aconteceu: conta como respeitada. */
  async function taken(done: FocusTrack, rest: number) {
    const seconds = Math.min(86_400, Math.round(rest / 1000));
    const result = await post<Partial<RecoveryResult>>(url('/break/taken'), {
      stretch: stretchOf(done),
      seconds,
    });
    if (result?.rewarded) {
      showGains(result);
      notify(`Pausa respeitada: ${gainedText(result.gained ?? {})}.`, 'success');
    }
    await loadInterventions();
  }

  /** Aviso que ficou sem resposta em outra sessão: sai, para não segurar os próximos. */
  async function clearStale(now: number) {
    const old = interventions.value.find((i) => i.triggerType === 'ultradian-break');
    // adiada várias vezes, ela é antiga, mas o servidor acabou de trazê-la de volta para esta tela
    const isExpected = breakPending.value || track.value?.phase === 'snoozed';
    if (!old || isExpected || !(now - Date.parse(old.occurredAt ?? '') > STALE_BREAK_MS)) return;
    const stretch = new Date(track.value?.startedAt ?? now).toISOString();
    await post(url('/break/answer'), { stretch, answer: 'over' });
    await loadInterventions();
  }

  async function due(current: FocusTrack) {
    const res = await post<{ show: boolean }>(url('/break/due'), { stretch: stretchOf(current) });
    if (track.value?.startedAt !== current.startedAt) return;
    if (res?.show) await loadInterventions();
    setTrack({ ...track.value, phase: res?.show ? 'asked' : 'closed' });
  }

  async function step(now = Date.now()) {
    if (busy) return;
    busy = true;
    try {
      const state = pomodoro.state.value;
      const before = track.value;
      if (before && ['asked', 'snoozed', 'accepted'].includes(before.phase)) {
        const rest = restOf(before, state, now);
        if (rest >= BREAK_MS) {
          setTrack({ ...before, phase: 'closed' });
          await taken(before, rest);
        }
      }
      await clearStale(now);
      const next = observeFocus(track.value, state, now);
      if (next !== track.value) setTrack(next);
      if (next && next.startedAt !== before?.startedAt) void load();
      if (!next || !pomodoro.isRunning.value || pomodoro.isBreak.value) return;
      if (currentCharacter.value?.status !== 'active') return;
      if (effective.value.ultradianBreakEnabled === false) return;
      if (effective.value.silenceNotifications) return;
      if (breakIsDue(next, limitMinutes(), now)) await due(next);
    } catch {
      // sem servidor: tenta de novo no próximo passo
    } finally {
      busy = false;
    }
  }

  track.value = read<FocusTrack>(TRACK_KEY);
  const saved = read<ActiveQuest>(QUEST_KEY);
  quest.value = saved?.id === 'walk' && Date.now() - saved.startedAt < STALE_QUEST_MS ? saved : null;
  if (breakPending.value) void loadInterventions();

  const timer = setInterval(() => void step(), STEP_MS);
  // começar, parar ou retomar o relógio não espera o próximo passo
  watch(pomodoro.state, () => void step());
  watch(
    () => [effective.value.ultradianBreakMinutes, currentCharacter.value?.status],
    () => {
      if (currentCharacter.value?.status === 'active') void load();
    },
    { immediate: true },
  );
  onBeforeUnmount(() => clearInterval(timer));
  return { step };
}
