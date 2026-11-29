import { Schema, Document } from 'mongoose';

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

export interface DashboardMetricPreferences {
  mode: 'auto' | 'manual';
  manualVisibility: {
    spi: boolean;
    plannedVsEarned: boolean;
    completedHours: boolean;
    consistency: boolean;
    planAdherence: boolean;
    trend: boolean;
    perceivedProgress: boolean;
    remainingHours: boolean;
  };
}

export interface ProjectDocument extends Document {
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
  progressPercentage: number;
  experience: number;
  reward: number;
  tasks?: Array<Schema.Types.ObjectId>;
  backlogIdeas?: Array<{ text: string; createdAt: Date }>;
  dashboardMetricPreferences?: DashboardMetricPreferences;
  /** "Metas por Ano": a meta mensurável de cada ano do projeto */
  yearlyGoals?: Array<{ year: number; goal: string }>;
}

export const ProjectSchema = new Schema<ProjectDocument>({
  name: { type: String, required: true },
  description: { type: String, required: true },
  color: { type: String, required: true },
  startDate: { type: Date, required: true },
  deadline: { type: Date, required: true },
  totalHoursWorked: { type: Number, required: true, default: 0 },
  plannedHours: { type: Number, required: true },
  shortTermGoal: { type: String, required: true },
  midTermGoal: { type: String, required: true },
  longTermGoal: { type: String, required: true },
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
  progressPercentage: { type: Number, required: true, default: 0 },
  experience: { type: Number, required: true },
  reward: { type: Number, required: true },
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
  dashboardMetricPreferences: {
    type: {
      mode: { type: String, enum: ['auto', 'manual'], default: 'auto' },
      manualVisibility: {
        spi: { type: Boolean, default: true },
        plannedVsEarned: { type: Boolean, default: true },
        completedHours: { type: Boolean, default: true },
        consistency: { type: Boolean, default: true },
        planAdherence: { type: Boolean, default: true },
        trend: { type: Boolean, default: true },
        perceivedProgress: { type: Boolean, default: true },
        remainingHours: { type: Boolean, default: true },
      },
    },
    required: false,
  },
});
