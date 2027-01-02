import { Schema, Document } from 'mongoose';
import { WORK_TYPES, type WorkType } from '../../shared/domain/work-type';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { trackChanges } from '../../shared/live/change-feed';

export interface SmartObjective {
  specific: string;
  measurable: string;
  achievable: string;
  relevant: string;
  temporal: string;
  weeklyHours?: number;
  summary: string;
  risks: string[];
  effort?: { minHours: number; likelyHours: number; maxHours: number; basis: string };
  capacityHours?: number;
  requestedDeadline?: Date;
  deadline?: Date;
  deadlineAdjusted?: boolean;
}

export interface ProjectDocument extends Document {
  /** Dono do projeto (P-03 da Fase 7). Opcional: projeto antigo sem o campo é do usuário padrão. */
  userId?: string;
  name: string;
  description: string;
  color: string;
  startDate: Date;
  deadline: Date;
  totalHoursWorked: number;
  plannedHours: number;
  shortTermGoal: string;
  midTermGoal: string;
  longTermGoal: string;
  smartObjective?: SmartObjective;
  status: string;
  /** `routine`: o projeto padrão das tarefas do dia a dia, sem prazo, ondas nem WBS. */
  kind?: 'goal' | 'routine';
  progressPercentage: number;
  experience: number;
  reward: number;
  tasks?: Array<Schema.Types.ObjectId>;
  backlogIdeas?: Array<{ text: string; createdAt: Date }>;
  /** "Metas por Ano": a meta mensurável de cada ano do projeto */
  yearlyGoals?: Array<{ year: number; goal: string }>;
  /** Arquivado ao encerrar um ciclo do jogo (P-05): qual ciclo e a situação de antes, para reabrir devolver. */
  archivedByCycle?: { cycleId: string; previousStatus: string } | null;
  /** Repositório GitHub opcional (`owner/repo`) para conector de webhook push (Fase 10, Fatia 3). */
  githubRepo?: string;
  /** Modo narrativo do projeto: Jornada em 4 Atos ou Arco de Treino em 3 Atos (Fase 10, Fatia 6). */
  narrativeMode?: 'journey' | 'training-arc';
  /** Tipo de trabalho das tarefas do projeto (ADR-026). */
  workType?: WorkType;
  /** A pessoa disse que este não é um projeto de estudo: o app não pergunta de novo (Fase 18, item 26). */
  studyDeclined?: boolean;
  /** Área da vida (`life_areas`). */
  areaId?: string;
}

export const ProjectSchema = new Schema<ProjectDocument>({
  userId: { type: String, default: DEFAULT_USER_ID },
  name: { type: String, required: true },
  // só o nome é obrigatório na tela: `required` recusaria estes textos em branco
  description: { type: String, default: '' },
  color: { type: String, required: true },
  startDate: { type: Date, required: true },
  deadline: { type: Date, required: true },
  totalHoursWorked: { type: Number, required: true, default: 0 },
  plannedHours: { type: Number, required: true },
  shortTermGoal: { type: String, default: '' },
  midTermGoal: { type: String, default: '' },
  longTermGoal: { type: String, default: '' },
  smartObjective: {
    type: {
      specific: { type: String },
      measurable: { type: String },
      achievable: { type: String },
      relevant: { type: String },
      temporal: { type: String },
      weeklyHours: { type: Number },
      summary: { type: String },
      risks: [{ type: String }],
      // Realidade do esforço: o que a meta exige × o que cabe no prazo pedido
      effort: {
        type: {
          minHours: { type: Number },
          likelyHours: { type: Number },
          maxHours: { type: Number },
          basis: { type: String },
        },
        required: false,
      },
      capacityHours: { type: Number },
      requestedDeadline: { type: Date },
      deadline: { type: Date },
      deadlineAdjusted: { type: Boolean },
    },
    required: false,
  },
  status: { type: String, required: true },
  kind: { type: String, enum: ['goal', 'routine'], default: 'goal' },
  progressPercentage: { type: Number, required: true, default: 0 },
  // legado (P-06 da Fase 7): a recompensa sai só do jogo; o repositório não lê nem grava estes campos
  experience: { type: Number, default: 0 },
  reward: { type: Number, default: 0 },
  tasks: [{ type: Schema.Types.ObjectId, ref: 'Task' }],
  backlogIdeas: [
    {
      text: { type: String, required: true },
      createdAt: { type: Date, required: true, default: Date.now },
    },
  ],
  yearlyGoals: [
    {
      _id: false,
      year: { type: Number, required: true },
      goal: { type: String, required: true },
    },
  ],
  archivedByCycle: {
    type: new Schema(
      {
        cycleId: { type: String, required: true },
        previousStatus: { type: String, required: true },
      },
      { _id: false },
    ),
    required: false,
    default: undefined,
  },
  githubRepo: { type: String, required: false, default: undefined },
  narrativeMode: { type: String, enum: ['journey', 'training-arc'], default: 'journey' },
  workType: { type: String, enum: WORK_TYPES },
  studyDeclined: { type: Boolean },
  areaId: { type: String },
});

// avisa as visões ao vivo e o cache das leituras a cada gravação (Fase 7, Onda C)
ProjectSchema.plugin(trackChanges('project'));
