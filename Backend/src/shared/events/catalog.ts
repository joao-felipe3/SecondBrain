import type {
  BulkTasksCreatedEvent,
  TaskCompletedEvent,
  TaskCreatedEvent,
  TaskDeletedEvent,
  TaskPostponedEvent,
  TaskProgressUpdatedEvent,
  TaskRecurringSkippedEvent,
  TaskReopenedEvent,
  TaskStatusMovedEvent,
  TaskUpdatedEvent,
} from './task.events';
import type {
  CharacterCheckedInEvent,
  CharacterEnergyReportedEvent,
  CycleClosedEvent,
  CycleReopenedEvent,
  GameLevelUpEvent,
  GameRewardGrantedEvent,
} from './game.events';
import type {
  PomodoroSessionLoggedEvent,
  PomodoroSessionTrackedEvent,
  PomodoroSessionUntrackedEvent,
} from './pomodoro.events';
import type { AdventureRegionFinishedEvent } from './adventure.events';
import type { SettingsUpdatedEvent } from './settings.events';
import type {
  AnchorCompletedEvent,
  AnchorSkippedEvent,
  AnchorUndoneEvent,
  DayClosedEvent,
} from './routine.events';
import type { VitalChangedEvent } from './vital.events';
import type { AiBudgetReachedEvent } from './ai.events';
import type { BackupFailedEvent } from './backup.events';
import type { GithubActivityEvent } from './github.events';
import type { BrainDumpChangedEvent } from './brain-dump.events';
import type { NoteChangedEvent } from './note.events';
import type { InterventionOpenedEvent } from './intervention.events';
import type { StudyRewardedEvent, StudySessionLoggedEvent } from './study.events';
import type { HealthMealCompletedEvent, HealthPlanActionEvent } from './health.events';
import type { ProjectDeletedEvent } from './project.events';

/**
 * Catálogo dos eventos de domínio (Fase 7, item 1): um nome só por evento, em `contexto.fato_no_passado`. Antes havia
 * `task.statusMoved` e `task.progressUpdated` ao lado das formas com sublinhado; ficaram só estas.
 */
export const DomainEvents = {
  TaskCreated: 'task.created',
  TaskCompleted: 'task.completed',
  TaskReopened: 'task.reopened',
  TaskStatusMoved: 'task.status_moved',
  TaskUpdated: 'task.updated',
  TaskDeleted: 'task.deleted',
  TaskPostponed: 'task.postponed',
  TaskProgressUpdated: 'task.progress_updated',
  TaskRecurringSkipped: 'task.recurring_skipped',
  TasksBulkCreated: 'task.bulk_created',
  PomodoroSessionLogged: 'pomodoro.session_logged',
  PomodoroSessionTracked: 'pomodoro.session_tracked',
  PomodoroSessionUntracked: 'pomodoro.session_untracked',
  SettingsUpdated: 'settings.updated',
  GameRewardGranted: 'game.reward_granted',
  GameLevelUp: 'game.level_up',
  CharacterCheckedIn: 'character.checked_in',
  CharacterEnergyReported: 'character.energy_reported',
  CycleClosed: 'cycle.closed',
  CycleReopened: 'cycle.reopened',
  AnchorCompleted: 'anchor.completed',
  AnchorSkipped: 'anchor.skipped',
  AnchorUndone: 'anchor.undone',
  DayClosed: 'day.closed',
  AdventureRegionFinished: 'adventure.region_finished',
  VitalChanged: 'vital.changed',
  AiBudgetReached: 'ai.budget_reached',
  BackupFailed: 'backup.failed',
  GithubActivity: 'github.activity',
  BrainDumpChanged: 'braindump.changed',
  NoteChanged: 'note.changed',
  InterventionOpened: 'intervention.opened',
  StudySessionLogged: 'study.session_logged',
  StudyRewarded: 'study.rewarded',
  HealthMealCompleted: 'health.meal_completed',
  HealthPlanAction: 'health.plan_action',
  ProjectDeleted: 'project.deleted',
} as const;

export type DomainEventName = (typeof DomainEvents)[keyof typeof DomainEvents];

/** Qual classe cada nome carrega: o barramento e `@OnDomainEvent` só aceitam o par certo. */
export interface DomainEventMap {
  'task.created': TaskCreatedEvent;
  'task.completed': TaskCompletedEvent;
  'task.reopened': TaskReopenedEvent;
  'task.status_moved': TaskStatusMovedEvent;
  'task.updated': TaskUpdatedEvent;
  'task.deleted': TaskDeletedEvent;
  'task.postponed': TaskPostponedEvent;
  'task.progress_updated': TaskProgressUpdatedEvent;
  'task.recurring_skipped': TaskRecurringSkippedEvent;
  'task.bulk_created': BulkTasksCreatedEvent;
  'pomodoro.session_logged': PomodoroSessionLoggedEvent;
  'pomodoro.session_tracked': PomodoroSessionTrackedEvent;
  'pomodoro.session_untracked': PomodoroSessionUntrackedEvent;
  'settings.updated': SettingsUpdatedEvent;
  'game.reward_granted': GameRewardGrantedEvent;
  'game.level_up': GameLevelUpEvent;
  'character.checked_in': CharacterCheckedInEvent;
  'character.energy_reported': CharacterEnergyReportedEvent;
  'cycle.closed': CycleClosedEvent;
  'cycle.reopened': CycleReopenedEvent;
  'anchor.completed': AnchorCompletedEvent;
  'anchor.skipped': AnchorSkippedEvent;
  'anchor.undone': AnchorUndoneEvent;
  'day.closed': DayClosedEvent;
  'adventure.region_finished': AdventureRegionFinishedEvent;
  'vital.changed': VitalChangedEvent;
  'ai.budget_reached': AiBudgetReachedEvent;
  'backup.failed': BackupFailedEvent;
  'github.activity': GithubActivityEvent;
  'braindump.changed': BrainDumpChangedEvent;
  'note.changed': NoteChangedEvent;
  'intervention.opened': InterventionOpenedEvent;
  'study.session_logged': StudySessionLoggedEvent;
  'study.rewarded': StudyRewardedEvent;
  'health.meal_completed': HealthMealCompletedEvent;
  'health.plan_action': HealthPlanActionEvent;
  'project.deleted': ProjectDeletedEvent;
}

/**
 * Eventos sem ouvinte de propósito: ficam para auditoria e para o WebSocket da Fase 10. Todo evento fora desta lista
 * precisa de ao menos um ouvinte (há teste para isso).
 */
export const AUDIT_ONLY_EVENTS: ReadonlySet<DomainEventName> = new Set<DomainEventName>([
  DomainEvents.CharacterCheckedIn,
  DomainEvents.DayClosed,
]);

export const ALL_DOMAIN_EVENTS: readonly DomainEventName[] = Object.values(DomainEvents);
