import { Schema, Document } from 'mongoose';
import { WORK_TYPES, type WorkType } from '../../shared/domain/work-type';
import {
  TaskChecklistItem,
  TaskRecurringRule,
  TaskOperationalInfo,
  TaskPertMetrics,
  TaskEvmMetrics,
  TaskTraceability,
  TaskClassification,
  TaskGamification,
  TaskRecurrence,
  TaskChecklistContext,
} from '../interfaces/task-contexts.interface';
import { REPEAT_MODES } from '../domain/task.types';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { trackChanges } from '../../shared/live/change-feed';

export { TaskChecklistItem, TaskRecurringRule };

export type TaskContexts = TaskOperationalInfo &
  TaskPertMetrics &
  TaskEvmMetrics &
  TaskTraceability &
  TaskGamification &
  TaskClassification &
  TaskRecurrence &
  TaskChecklistContext;

export interface TaskDocument extends Document, TaskContexts {
  /** Dono da tarefa (P-03 da Fase 7). Opcional: tarefa antiga sem o campo é do usuário padrão. */
  userId?: string;
  postponeCount?: number;
  pomodoroOperations?: string[];
  successCriteria?: string;
  workType?: WorkType;
  areaId?: string;
}

export const TaskSchema = new Schema<TaskDocument>({
  userId: { type: String, default: DEFAULT_USER_ID },
  name: { type: String, required: true },
  description: { type: String },
  definitionOfDone: { type: String },
  checklist: { type: [Schema.Types.Mixed] },
  // ausente = sem prazo; quem cria sem dizer nada recebe a data de hoje no mapeador (`toTaskInsert`)
  deadline: { type: Date },
  pomodorosPlanned: { type: Number, required: true },
  pomodorosDid: { type: Number, default: 0 },
  // as últimas contagens pedidas pelas telas: a reenviada não soma outra vez (Fase 17, item 21)
  pomodoroOperations: { type: [String], default: undefined, select: false },
  pertOptimisticMinutes: { type: Number },
  pertMostLikelyMinutes: { type: Number },
  pertPessimisticMinutes: { type: Number },
  pertExpectedMinutes: { type: Number },
  pertVariance: { type: Number },
  priority: { type: Number },
  difficult: { type: Number },
  project: { type: Schema.Types.ObjectId, ref: 'Project' },
  parentTaskId: { type: Schema.Types.ObjectId, ref: 'Task' },
  parentWbsNodeId: { type: String },
  wbsPath: { type: String },
  // Rolling Wave: onda e fatia de pacote WBS que originaram a tarefa
  waveId: { type: String },
  waveSliceId: { type: String },
  generationBatchId: { type: String },
  milestoneId: { type: String },
  // ação de mitigação de um risco: concluí-la rende o butim de prevenção (só o servidor marca)
  prevention: { type: Boolean },
  experience: { type: Number, default: 0 }, // Calculado automaticamente
  isConcluded: { type: Boolean, required: true, default: false },
  late: { type: Boolean, required: true, default: false },
  postponeCount: { type: Number, default: 0 },
  prize: { type: Number, default: 0 }, // Calculado automaticamente
  recurrency: { type: String, required: true, default: 'no-recurrence' },
  // Fase 9: Quest (progresso) ou Upkeep (manutenção); tarefa antiga, sem o campo, vale Quest
  kind: { type: String, enum: ['quest', 'upkeep'], default: 'quest' },
  pillar: { type: String, enum: ['sleep', 'food', 'order'] },
  // tipo de trabalho escolhido só para esta tarefa; sem ele, vale o do projeto (ADR-026)
  workType: { type: String, enum: WORK_TYPES },
  areaId: { type: String },
  // Fase 9: âncora da rotina a que a tarefa está presa (bloco da rotina ou `manual:...`) e o dia dela
  anchorBlockId: { type: String },
  anchorDay: { type: String },
  // Fase 9 (Encerrar o dia): estante das pendências — guardada sem aviso ou arquivada — e o dia em que foi guardada
  shelf: { type: String, enum: ['parked', 'archived', 'paused', 'waiting'] },
  shelvedDay: { type: String },
  // Fase 17B: de quem ou do quê a tarefa depende, com o dia de cobrar (só com `shelf: 'waiting'`)
  waiting: {
    type: {
      for: { type: String, required: true },
      since: { type: String, required: true },
      followUpOn: { type: String },
    },
    default: undefined,
    _id: false,
  },
  // Fase 9 (Bloco Maker): kit opcional de equipamento para Quests profundas
  kit: {
    type: [
      {
        label: { type: String, required: true },
        ready: { type: Boolean, default: false },
      },
    ],
    default: undefined,
  },
  notification: { type: Date },
  // Fase 17B: aviso com data e hora (`TaskReminder`)
  reminder: {
    type: {
      at: { type: Date, required: true },
      chosenAt: { type: Date },
      firedAt: { type: Date },
      sent: { type: Boolean },
    },
    default: undefined,
    _id: false,
  },
  microTaskType: { type: String },
  parentRecurringId: { type: Schema.Types.ObjectId, ref: 'Task' },
  isRecurringInstance: { type: Boolean, default: false },
  recurringState: {
    type: String,
    enum: ['pending', 'completed', 'skipped'],
    default: 'pending',
  },
  recurringRule: {
    type: {
      frequency: { type: String },
      interval: { type: Number },
      daysOfWeek: { type: [Number] },
      dayOfMonth: { type: Number },
      timesPerWeek: { type: Number },
      goalSince: { type: Date },
      endDate: { type: Date },
      exceptions: {
        type: [
          {
            date: { type: Date, required: true },
            reason: { type: String },
          },
        ],
      },
    },
    _id: false,
  },
  // repetição comum, que não é hábito (`domain/task.types.ts`)
  repeat: {
    type: {
      mode: { type: String, enum: REPEAT_MODES },
      days: { type: Number },
      date: { type: Date },
      leapDay: { type: Boolean },
      previousId: { type: Schema.Types.ObjectId, ref: 'Task' },
    },
    _id: false,
    default: undefined,
  },
  // data que a regra deu à ocorrência (o prazo pode ser adiado) e quantas datas ficaram em branco antes dela
  recurringDate: { type: Date },
  recurringMissedBefore: { type: Number },
  goalLeft: { type: Number },
  // só no modelo da série: ativa (ou sem o campo), pausada ou encerrada
  seriesStatus: { type: String, enum: ['active', 'paused', 'ended'] },
  habitReminder: {
    type: { enabled: { type: Boolean }, hour: { type: Number }, minute: { type: Number } },
    _id: false,
    default: undefined,
  },
  cognitiveMode: { type: String },
  contextTag: { type: String },
  themeTag: { type: [String] },
  requirementIds: { type: [String] },
  journeyItemIds: { type: [String] },
  rtmRisk: { type: Boolean },
  rtmRiskReason: { type: String },
  evmProgress: { type: Number },
  evmPlannedValueMinutes: { type: Number },
  evmEarnedValueMinutes: { type: Number },
  evmSchedulePerformanceIndex: { type: Number },
  evmAlert: { type: String },
  status: {
    type: String,
    enum: ['todo', 'doing', 'review', 'done'],
    default: 'todo',
  },
  statusUpdatedAt: { type: Date, default: Date.now },
  kanbanOrder: { type: Number, default: 0 },
  successCriteria: { type: String, maxlength: 200 },
  createdAt: { type: Date, default: Date.now },
});

// Indexes
TaskSchema.index({ project: 1, generationBatchId: 1 });
TaskSchema.index({ project: 1, parentWbsNodeId: 1 });
TaskSchema.index({ waveId: 1, waveSliceId: 1 });
TaskSchema.index({ project: 1, themeTag: 1 });
TaskSchema.index({ project: 1, microTaskType: 1 });
TaskSchema.index({ parentTaskId: 1 });
TaskSchema.index({ parentRecurringId: 1 });
TaskSchema.index({ project: 1, status: 1, kanbanOrder: 1 });
TaskSchema.index({ 'reminder.at': 1 }, { sparse: true });

// avisa as visões ao vivo e o cache das leituras a cada gravação (Fase 7, Onda C)
TaskSchema.plugin(trackChanges('task'));
