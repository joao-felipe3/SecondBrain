import { Types } from 'mongoose';
import {
  TaskCompletedEvent,
  TaskProgressUpdatedEvent,
  TaskPostponedEvent,
  TaskRecurringSkippedEvent,
} from '@src/shared/events';
import { DeviationAlertListener } from '@src/tasks/listeners/deviation-alert.listener';
import { RecurringHabitListener } from '@src/tasks/listeners/recurring-habit.listener';

describe('ouvintes das tarefas (Fase 7, item 3)', () => {
  const taskId = new Types.ObjectId().toString();
  let completion: {
    handleTaskCompletion: jest.Mock;
    scheduleNextOccurrenceOf: jest.Mock;
    createDeviationAlertForTask: jest.Mock;
  };

  beforeEach(() => {
    completion = {
      handleTaskCompletion: jest.fn().mockResolvedValue(null),
      scheduleNextOccurrenceOf: jest.fn().mockResolvedValue(undefined),
      createDeviationAlertForTask: jest.fn().mockResolvedValue({ alertCreated: false }),
    };
  });

  describe('RecurringHabitListener', () => {
    const habit = { _id: taskId, recurringRule: { frequency: 'daily', interval: 1 } };

    it('hábito concluído: marca e agenda a próxima', async () => {
      const listener = new RecurringHabitListener(completion as never);
      await listener.onTaskCompleted(new TaskCompletedEvent(habit));
      expect(completion.handleTaskCompletion).toHaveBeenCalledWith(taskId);
    });

    it('hábito pulado: agenda a próxima', async () => {
      const listener = new RecurringHabitListener(completion as never);
      await listener.onTaskSkipped(new TaskRecurringSkippedEvent(habit));
      expect(completion.scheduleNextOccurrenceOf).toHaveBeenCalledWith(taskId);
    });

    it('ocorrência adiada: já agenda a próxima; tarefa comum adiada, não', async () => {
      const listener = new RecurringHabitListener(completion as never);
      const now = new Date();
      await listener.onTaskPostponed(new TaskPostponedEvent({ _id: taskId }, 1, now, now));
      expect(completion.scheduleNextOccurrenceOf).not.toHaveBeenCalled();
      const occurrence = { ...habit, parentRecurringId: 'serie' };
      await listener.onTaskPostponed(new TaskPostponedEvent(occurrence, 1, now, now));
      expect(completion.scheduleNextOccurrenceOf).toHaveBeenCalledWith(taskId);
    });

    it('tarefa comum não é com ele', async () => {
      const listener = new RecurringHabitListener(completion as never);
      await listener.onTaskCompleted(new TaskCompletedEvent({ _id: taskId }));
      await listener.onTaskSkipped(new TaskRecurringSkippedEvent({ _id: taskId }));
      expect(completion.handleTaskCompletion).not.toHaveBeenCalled();
      expect(completion.scheduleNextOccurrenceOf).not.toHaveBeenCalled();
    });
  });

  describe('DeviationAlertListener', () => {
    const settingsOf = (settings: object) => ({ getSettings: async () => settings }) as never;

    it('confere o desvio ao concluir e a cada pomodoro', async () => {
      const settings = { mutedSuggestions: [] as string[] };
      const listener = new DeviationAlertListener(completion as never, settingsOf(settings));
      await listener.onTaskCompleted(new TaskCompletedEvent({ _id: taskId }));
      await listener.onTaskProgress(new TaskProgressUpdatedEvent(taskId, 'p1', 2, 0.5));
      expect(completion.createDeviationAlertForTask).toHaveBeenCalledTimes(2);
      expect(completion.createDeviationAlertForTask).toHaveBeenCalledWith(taskId);

      settings.mutedSuggestions = ['time-deviation'];
      await listener.onTaskProgress(new TaskProgressUpdatedEvent(taskId, 'p1', 3, 0.5));
      expect(completion.createDeviationAlertForTask).toHaveBeenCalledTimes(2);
    });

    it('pedido só de recalcular o projeto (sem tarefa) não confere nada', async () => {
      const listener = new DeviationAlertListener(completion as never, settingsOf({}));
      await listener.onTaskProgress(new TaskProgressUpdatedEvent('', 'p1'));
      await listener.onTaskCompleted(new TaskCompletedEvent({}));
      expect(completion.createDeviationAlertForTask).not.toHaveBeenCalled();
    });
  });
});
