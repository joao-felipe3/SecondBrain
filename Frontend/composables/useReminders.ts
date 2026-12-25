// Lembretes do app, com o app aberto: prazo (por dia, a partir da hora configurada) e inatividade. Usa a notificação do
// navegador com plano B no aviso em pergaminho (`notifyUser`) e respeita "Silenciar notificações". Cada prazo é avisado
// uma vez só no dia (registro no `localStorage`).
import { isPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useSettings } from '~/composables/useSettings';
import { openDueItems, useDueItems } from '~/composables/useDueItems';
import { dueNoticeKey, dueText } from '~/composables/utils/dueItems';
import { usePomodoro } from '~/composables/usePomodoro';
import { useTaskStore } from '~/stores/task';
import {
  createDailyLog,
  localDayKey,
  notifyUser,
  showBrowserNotification,
} from '~/composables/ui/browserNotify';
import { dismissNotice, notify } from '~/composables/ui/useNotice';
import { usePushNotifications } from '~/composables/usePushNotifications';
import {
  reminderRang,
  reminderTitle,
  remindersToShow,
  whenText,
} from '~/composables/utils/taskReminder';
import { deadlineCount, dueReminders, followUpReminders, idleDue } from '~/composables/utils/reminders';
import { absenceOn } from '~/composables/utils/absence';
import { todayKey } from '~/composables/utils/dayKeys';
import { isSuggestionOn } from '~/composables/utils/suggestions';
import { isWaiting } from '~/composables/utils/waiting';
import { reviewDue } from '~/composables/utils/weeklyReview';
import {
  CLOSING_NOTICE_LOG_KEY,
  CLOSING_PROMPT,
  shutdownDue,
  wasClosedHere,
} from '~/composables/utils/dayClosing';
import { getEffectiveStatus, isHabitTask } from '~/features/tasks/composables/kanbanRules';

export const DEADLINE_LOG_KEY = 'secondbrain:deadline-reminders';
export const REVIEW_LOG_KEY = 'secondbrain:weekly-review-reminder';
export const TIMED_LOG_KEY = 'secondbrain:timed-reminders';
export const DUE_LOG_KEY = 'secondbrain:due-reminders';
/** A mesma hora em que o servidor começa a avisar. */
const DUE_FROM_HOUR = 9;
const DUE_ON_SCREEN_MS = 10 * 60_000;
const CHECK_EVERY_MS = 60_000;
const CHECK_TIMED_EVERY_MS = 10_000;
/** Quem marcou a hora pode estar longe da tela. */
const REMINDER_ON_SCREEN_MS = 60 * 60_000;
const ACTIVITY_THROTTLE_MS = 5_000;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;

let lastActivity = Date.now();
let nudged = false;
let timer: ReturnType<typeof setInterval> | null = null;
let timedTimer: ReturnType<typeof setInterval> | null = null;

function stopTimers() {
  if (timer !== null) clearInterval(timer);
  if (timedTimer !== null) clearInterval(timedTimer);
  timer = null;
  timedTimer = null;
}

/** Os pergaminhos de lembrete à espera de resposta: tarefa e hora, e o aviso na tela. */
const onScreen = new Map<string, number>();

/** O que já foi mostrado neste aparelho: recarregar a página não repete. */
function remembered(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
}
function remember(key: string, keys: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(keys.slice(-200)));
  } catch {
    // sem `localStorage`: só deixa de lembrar entre recargas
  }
}

/** Volta ao estado de antes de começar (usado nos testes). */
export function resetRemindersState(now: number = Date.now()) {
  stopTimers();
  onScreen.clear();
  lastActivity = now;
  nudged = false;
}

export function useReminders() {
  const { effective, settings } = useSettings();
  const taskStore = useTaskStore();
  const pomodoro = usePomodoro();
  const push = usePushNotifications();
  const { items: dueItems } = useDueItems();

  /** Modo privado: sem o nome das missões. Se as configurações não chegaram, o nome também fica de fora. */
  const hidesNames = () => settings.value?.privateMode ?? settings.value === null;

  /** Avisa os prazos do dia que ainda não foram avisados. Devolve quantos avisos saíram. */
  function checkDeadlines(now: Date = new Date()): number {
    const s = effective.value;
    if (s.silenceNotifications || !s.notifyDeadline) return 0;
    const log = createDailyLog(DEADLINE_LOG_KEY, () => now);
    const due = dueReminders(
      taskStore.tasks as any[],
      localDayKey(now),
      now.getHours(),
      s.deadlineReminderHour,
      s.deadlineReminderLeadDays,
    ).map((reminder) => ({ ...reminder, key: `${reminder.task._id}:${reminder.deadlineDay}` }));
    const fresh = due.filter(({ key }) => !log.has(key));
    if (fresh.length && hidesNames()) {
      notifyUser({
        title: 'Prazo chegando',
        body: deadlineCount(due),
        tag: 'deadline',
        fallbackType: 'info',
      });
      for (const { key } of fresh) log.add(key);
      return 1;
    }
    let sent = 0;
    for (const { task, when, key } of fresh) {
      notifyUser({
        title: isHabitTask(task) ? 'Lembrete de hábito' : 'Prazo chegando',
        body: `${task.name || 'Uma missão'} vence ${when === 'today' ? 'hoje' : 'amanhã'}.`,
        tag: `deadline-${key}`,
        fallbackType: 'info',
      });
      log.add(key);
      sent += 1;
    }
    return sent;
  }

  /** Os lembretes com hora marcada, com os dois botões. O aparelho que recebe Web Push só mostra o que não chegou por lá. */
  function checkTimed(now: Date = new Date()): number {
    const s = effective.value;
    const keyOf = (task: any) => `${task._id}:${new Date(task.reminder.at).getTime()}`;
    const ringing = (taskStore.tasks as any[]).filter((task) => reminderRang(task, now)).map(keyOf);
    for (const [key, notice] of onScreen) {
      // respondido na ficha ou em outro aparelho: o pergaminho sai da frente
      if (ringing.includes(key)) continue;
      dismissNotice(notice);
      onScreen.delete(key);
    }
    if (s.silenceNotifications) return 0;
    const seen = remembered(TIMED_LOG_KEY);
    const pushHere = push.subscribed.value && s.pushNotificationsEnabled;
    const fresh = remindersToShow(taskStore.tasks as any[], now, pushHere).filter(
      (task) => !seen.includes(keyOf(task)),
    );
    for (const task of fresh) onScreen.set(keyOf(task), showReminder(task, now));
    if (fresh.length) remember(TIMED_LOG_KEY, [...seen, ...fresh.map(keyOf)]);
    return fresh.length;
  }

  function showReminder(task: any, now: Date): number {
    const id = String(task._id);
    const title = reminderTitle(task.reminder.at, now);
    const body = hidesNames() ? 'Você marcou um lembrete.' : task.name || 'Uma missão';
    // com o app em outra aba, o aviso da tela não seria visto
    if (document.hidden) showBrowserNotification({ title, body, tag: `reminder-${id}` });
    const notice: number = notify(`${title}\n${body}`, 'info', {
      ms: REMINDER_ON_SCREEN_MS,
      action: {
        label: 'Concluir',
        run: () => {
          dismissNotice(notice);
          void taskStore.concludeTask(id);
        },
      },
      secondAction: {
        label: 'Adiar 1 h',
        run: () => {
          dismissNotice(notice);
          taskStore.snoozeReminder(id).then(
            (saved) => notify(`Lembro de novo ${whenText(saved.reminder!.at)}.`, 'success'),
            () => notify('Não foi possível adiar o lembrete. Abra a tarefa e tente de novo.', 'error'),
          );
        },
      },
    });
    return notice;
  }

  /** No dia de cobrar, lembra uma vez de quem ou do que a missão espera. */
  function checkFollowUps(now: Date = new Date()): number {
    const s = effective.value;
    if (s.silenceNotifications || !s.notifyDeadline) return 0;
    const day = localDayKey(now);
    const log = createDailyLog(DEADLINE_LOG_KEY, () => now);
    const fresh = followUpReminders(
      taskStore.tasks as any[],
      day,
      now.getHours(),
      s.deadlineReminderHour,
    ).filter((task) => !log.has(`follow-up:${task._id}:${day}`));
    if (!fresh.length) return 0;
    const [only] = fresh;
    const plain = `${fresh.length === 1 ? 'Uma missão espera' : `${fresh.length} missões esperam`} resposta.`;
    notifyUser({
      title: 'Dia de cobrar',
      body:
        hidesNames() || fresh.length > 1
          ? `${plain} Veja no mural, no filtro "Aguardando".`
          : `“${only.name}” espera por ${only.waiting.for}.`,
      tag: 'follow-up',
      fallbackType: 'info',
    });
    for (const task of fresh) log.add(`follow-up:${task._id}:${day}`);
    return 1;
  }

  /**
   * Vencimentos, com o app aberto num aparelho que não recebe os avisos do servidor: um com a antecedência escolhida e
   * outro no dia. Vale na ausência, porque uma conta não para nas férias.
   */
  function checkDueItems(now: Date = new Date()): number {
    const s = effective.value;
    if (s.silenceNotifications || now.getHours() < DUE_FROM_HOUR) return 0;
    if (push.subscribed.value && s.pushNotificationsEnabled) return 0;
    const today = localDayKey(now);
    const seen = remembered(DUE_LOG_KEY);
    const fresh = dueItems.value.flatMap((item) => {
      const key = dueNoticeKey(item, today);
      return key && !seen.includes(key) ? [{ item, key }] : [];
    });
    if (!fresh.length) return 0;
    const lines = fresh.map(({ item }) => `${item.name} ${dueText(item.dueOn, today)}.`);
    const title = fresh.length === 1 ? 'Vencimento' : `${fresh.length} vencimentos`;
    const body = hidesNames() ? 'Você tem vencimentos chegando.' : lines.slice(0, 3).join('\n');
    if (document.hidden) showBrowserNotification({ title, body, tag: 'due-items' });
    notify(`${title}\n${body}`, 'info', {
      ms: DUE_ON_SCREEN_MS,
      action: { label: 'Ver', run: () => openDueItems(fresh[0]!.item.id) },
    });
    remember(DUE_LOG_KEY, [...seen, ...fresh.map(({ key }) => key)]);
    return 1;
  }

  /** Sugere voltar ao foco quando a pessoa está parada, há missão em andamento e nenhum pomodoro rodando. */
  function checkIdle(nowMs: number = Date.now()): boolean {
    const s = effective.value;
    if (!s.notifyIdle || s.silenceNotifications || !pomodoro.isIdle.value) return false;
    if (!idleDue(lastActivity, nowMs, s.idleMinutes, nudged)) return false;
    const doing = (taskStore.tasks as any[]).find(
      (t) => t?._id && !t.isConcluded && !isWaiting(t) && getEffectiveStatus(t) === 'doing',
    );
    if (!doing) return false;
    nudged = true;
    notifyUser({
      title: 'Voltar ao foco?',
      body: `Retomar ${hidesNames() ? 'a missão em andamento' : `“${doing.name}”`} quando estiver pronto.`,
      tag: 'idle-nudge',
      fallbackType: 'info',
    });
    return true;
  }

  /** Qualquer atividade da pessoa zera a contagem de inatividade (com um pequeno intervalo entre as leituras). */
  function markActivity(nowMs: number = Date.now()) {
    if (nowMs - lastActivity < ACTIVITY_THROTTLE_MS) return;
    lastActivity = nowMs;
    nudged = false;
  }

  /** Passados 7 dias da última revisão semanal, lembra uma vez por dia de fazê-la (tecla R). */
  function checkWeeklyReview(now: Date = new Date()): boolean {
    const s = effective.value;
    if (s.silenceNotifications || !isSuggestionOn(s, 'weekly-review')) return false;
    if (!reviewDue(s.lastWeeklyReviewAt, now)) return false;
    const log = createDailyLog(REVIEW_LOG_KEY, () => now);
    if (log.has('due')) return false;
    notifyUser({
      title: 'Revisão semanal',
      body: isPhoneLayout()
        ? 'Já faz mais de uma semana. Toque em Mais e depois em Revisão.'
        : 'Já faz mais de uma semana. Abra a Revisão da semana na Sala de Campanhas (tecla R).',
      tag: 'weekly-review',
      fallbackType: 'info',
    });
    log.add('due');
    return true;
  }

  /** À hora de encerrar o dia (padrão 22h), lembra uma vez por dia, com o app aberto. Fechar o dia ou ignorar não pune. */
  function checkShutdown(now: Date = new Date()): boolean {
    const s = effective.value;
    if (!s.notifyShutdown || s.silenceNotifications || !shutdownDue(now, s.shutdownHour)) return false;
    const day = localDayKey(now);
    if (wasClosedHere(day)) return false;
    const log = createDailyLog(CLOSING_NOTICE_LOG_KEY, () => now);
    if (log.has(day)) return false;
    notifyUser({
      title: 'Hora de encerrar o dia',
      body: `${CLOSING_PROMPT} Abra o Gabinete do Dia (tecla H).`,
      tag: 'day-shutdown',
      fallbackType: 'info',
    });
    log.add(day);
    return true;
  }

  function tick() {
    checkDueItems();
    // na ausência só tocam os lembretes com a hora que a pessoa marcou
    if (absenceOn(todayKey())) return;
    checkDeadlines();
    checkFollowUps();
    checkShutdown();
    checkIdle();
    checkWeeklyReview();
  }

  const onActivity = () => markActivity();

  function start() {
    if (typeof window === 'undefined' || timer !== null) return;
    lastActivity = Date.now();
    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, onActivity, { passive: true });
    timer = setInterval(tick, CHECK_EVERY_MS);
    timedTimer = setInterval(checkTimed, CHECK_TIMED_EVERY_MS);
    tick();
    // antes de saber se o aparelho recebe Web Push, o mesmo aviso poderia sair duas vezes
    void push
      .checkThisDevice()
      .catch(() => undefined)
      .then(() => timedTimer !== null && checkTimed());
  }

  function stop() {
    stopTimers();
    if (typeof window === 'undefined') return;
    for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, onActivity);
  }

  return {
    checkDeadlines,
    checkTimed,
    checkDueItems,
    checkFollowUps,
    checkIdle,
    checkWeeklyReview,
    checkShutdown,
    markActivity,
    tick,
    start,
    stop,
  };
}
