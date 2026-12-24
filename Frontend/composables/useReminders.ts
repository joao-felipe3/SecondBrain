// Lembretes do app, com o app aberto: prazo (por dia, a partir da hora configurada) e inatividade. Usa a notificação do
// navegador com plano B no aviso em pergaminho (`notifyUser`) e respeita "Silenciar notificações". Cada prazo é avisado
// uma vez só no dia (registro no `localStorage`).
import { isPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useSettings } from '~/composables/useSettings';
import { usePomodoro } from '~/composables/usePomodoro';
import { useTaskStore } from '~/stores/task';
import { createDailyLog, localDayKey, notifyUser } from '~/composables/ui/browserNotify';
import { deadlineCount, dueReminders, followUpReminders, idleDue } from '~/composables/utils/reminders';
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
const CHECK_EVERY_MS = 60_000;
const ACTIVITY_THROTTLE_MS = 5_000;
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;

let lastActivity = Date.now();
let nudged = false;
let timer: ReturnType<typeof setInterval> | null = null;

/** Volta ao estado de antes de começar (usado nos testes). */
export function resetRemindersState(now: number = Date.now()) {
  if (timer !== null) clearInterval(timer);
  timer = null;
  lastActivity = now;
  nudged = false;
}

export function useReminders() {
  const { effective, settings } = useSettings();
  const taskStore = useTaskStore();
  const pomodoro = usePomodoro();

  /** Modo privado: sem o nome das missões. Se as configurações não chegaram, o nome também fica de fora. */
  const hidesNames = () => settings.value?.privateMode ?? settings.value === null;

  /** Avisa os prazos do dia que ainda não foram avisados. Devolve quantos avisos saíram. */
  function checkDeadlines(now: Date = new Date()): number {
    const s = effective.value;
    if (s.silenceNotifications) return 0;
    const log = createDailyLog(DEADLINE_LOG_KEY, () => now);
    const due = dueReminders(
      taskStore.tasks as any[],
      localDayKey(now),
      now.getHours(),
      s.deadlineReminderHour,
      s.deadlineReminderLeadDays,
      s.notifyDeadline,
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
    tick();
  }

  function stop() {
    if (timer !== null) clearInterval(timer);
    timer = null;
    if (typeof window === 'undefined') return;
    for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, onActivity);
  }

  return {
    checkDeadlines,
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
