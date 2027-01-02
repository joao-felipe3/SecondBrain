import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import {
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  MODULE_KINDS,
  MODULE_MINUTES,
  MODULE_STATUSES,
  PREREQUISITE_STATUSES,
  ROADMAP_SOURCES,
  STUDY_COMPLEXITIES,
  TRACK_STATUSES,
  TUTOR_TONES,
  type PrerequisiteStatus,
  type RoadmapSource,
  type StudyComplexity,
  type StudyModuleKind,
  type StudyModuleStatus,
  type TrackStatus,
  type TutorTone,
} from './academy.rules';

@Schema({ _id: false })
export class TutorConfigSubdoc {
  @Prop({ type: String, default: DEFAULT_TUTOR_CONFIG.name, trim: true, maxlength: 80 })
  name!: string;

  @Prop({ type: String, enum: TUTOR_TONES, default: DEFAULT_TUTOR_CONFIG.tone })
  tone!: TutorTone;

  @Prop({ type: String, enum: STUDY_COMPLEXITIES, default: DEFAULT_TUTOR_CONFIG.complexity })
  complexity!: StudyComplexity;
}

@Schema({ _id: false })
export class StudyPrivacySubdoc {
  @Prop({ type: Boolean, default: DEFAULT_STUDY_PRIVACY.allowAi })
  allowAi!: boolean;

  @Prop({ type: Boolean, default: DEFAULT_STUDY_PRIVACY.shareBackground })
  shareBackground!: boolean;

  @Prop({ type: Boolean, default: DEFAULT_STUDY_PRIVACY.shareStudyHistory })
  shareStudyHistory!: boolean;

  @Prop({ type: Boolean, default: DEFAULT_STUDY_PRIVACY.allowWebResearch })
  allowWebResearch!: boolean;

  @Prop({ type: Boolean, default: DEFAULT_STUDY_PRIVACY.useMyNotes })
  useMyNotes!: boolean;
}

@Schema({ _id: false })
export class StudyPrerequisiteSubdoc {
  @Prop({ type: String, required: true })
  id!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 140 })
  topic!: string;

  @Prop({ type: String, default: '', trim: true, maxlength: 280 })
  reason!: string;

  @Prop({ type: String, enum: PREREQUISITE_STATUSES, default: 'needs-warmup' })
  status!: PrerequisiteStatus;

  @Prop({ type: String, default: null })
  warmupModuleId!: string | null;
}

import {
  DEEP_RESEARCH_STATES,
  RESOURCE_KINDS,
  RESOURCE_SOURCES,
  SUMMARY_DEPTHS,
  type DeepResearchState,
  type StudyResourceKind,
  type StudyResourceSource,
  type StudySummaryDepth,
} from './academy-study.rules';

@Schema({ _id: false })
export class StudyResourceSubdoc {
  @Prop({ type: String, required: true })
  id!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  title!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 1000 })
  url!: string;

  @Prop({ type: String, enum: RESOURCE_KINDS, default: 'article' })
  kind!: StudyResourceKind;

  @Prop({ type: String, default: '', trim: true, maxlength: 280 })
  note!: string;

  @Prop({ type: String, enum: RESOURCE_SOURCES, default: 'manual' })
  source!: StudyResourceSource;

  @Prop({ type: Date, default: () => new Date() })
  addedAt!: Date;
}

@Schema({ _id: false })
export class StudySummarySubdoc {
  @Prop({ type: String, required: true })
  id!: string;

  @Prop({ type: String, enum: SUMMARY_DEPTHS, required: true })
  depth!: StudySummaryDepth;

  @Prop({ type: String, required: true, maxlength: 2000 })
  summary!: string;

  @Prop({ type: String, default: '', maxlength: 700 })
  analogy!: string;

  @Prop({ type: [String], default: [] })
  keyPoints!: string[];

  @Prop({ type: String, default: '', maxlength: 300 })
  checkQuestion!: string;

  @Prop({ type: String, enum: ['ai', 'rule'], default: 'rule' })
  source!: 'ai' | 'rule';

  @Prop({ type: Date, default: () => new Date() })
  generatedAt!: Date;
}

@Schema({ _id: false })
export class StudyDeepResearchSourceSubdoc {
  @Prop({ type: String, required: true, maxlength: 180 })
  title!: string;

  @Prop({ type: String, required: true, maxlength: 1000 })
  url!: string;

  @Prop({ type: Number, default: 1 })
  mentions!: number;
}

@Schema({ _id: false })
export class StudyDeepResearchSubdoc {
  @Prop({ type: String, enum: DEEP_RESEARCH_STATES, default: 'idle' })
  status!: DeepResearchState;

  @Prop({ type: String, default: null })
  taskId!: string | null;

  @Prop({ type: String, default: null })
  model!: string | null;

  @Prop({ type: Date, default: null })
  startedAt!: Date | null;

  @Prop({ type: Date, default: null })
  completedAt!: Date | null;

  @Prop({ type: String, default: '' })
  report!: string;

  @Prop({ type: [StudyDeepResearchSourceSubdoc], default: [] })
  sources!: StudyDeepResearchSourceSubdoc[];

  @Prop({ type: String, default: null })
  error!: string | null;
}

@Schema({ _id: false })
export class ModuleLinkSubdoc {
  @Prop({ type: String, default: null })
  taskId!: string | null;

  @Prop({ type: String, default: null })
  packageId!: string | null;

  @Prop({ type: String, default: '', maxlength: 160 })
  title!: string;

  @Prop({ type: Number, default: 0 })
  minutes!: number;
}

@Schema({ _id: false })
export class StudyModuleSubdoc {
  @Prop({ type: String, required: true })
  id!: string;

  @Prop({ type: Number, required: true, min: 0 })
  order!: number;

  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  title!: string;

  @Prop({ type: String, default: '', trim: true, maxlength: 400 })
  summary!: string;

  @Prop({ type: String, enum: MODULE_KINDS, default: 'core' })
  kind!: StudyModuleKind;

  @Prop({ type: Number, default: 45, ...MODULE_MINUTES })
  estimatedMinutes!: number;

  @Prop({ type: String, enum: MODULE_STATUSES, default: 'pending' })
  status!: StudyModuleStatus;

  @Prop({ type: [String], default: [] })
  objectives!: string[];

  @Prop({ type: [StudyResourceSubdoc], default: [] })
  resources!: StudyResourceSubdoc[];

  @Prop({ type: [StudySummarySubdoc], default: [] })
  summaries!: StudySummarySubdoc[];

  @Prop({ type: String, default: '', maxlength: 8000 })
  quickNotes?: string;

  @Prop({ type: Date, default: null })
  completedAt!: Date | null;

  @Prop({ type: ModuleLinkSubdoc, default: null })
  link?: ModuleLinkSubdoc | null;
}

@Schema({ collection: 'study_tracks', timestamps: true })
export class StudyTrack {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 140 })
  title!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 180 })
  topic!: string;

  @Prop({ type: String, default: '', trim: true, maxlength: 400 })
  goal!: string;

  @Prop({ type: String, default: '', trim: true, maxlength: 600 })
  currentBackground!: string;

  @Prop({ type: Number, default: 4, min: 1, max: 60 })
  weeklyHours!: number;

  @Prop({ type: String, default: null, index: true })
  projectId!: string | null;

  /** O que a pessoa tirou da trilha e continua no projeto: não volta sozinho. */
  @Prop({ type: [String], default: [] })
  projectSkips!: string[];

  @Prop({ type: String, enum: TRACK_STATUSES, default: 'active', index: true })
  status!: TrackStatus;

  @Prop({ type: TutorConfigSubdoc, default: () => ({ ...DEFAULT_TUTOR_CONFIG }) })
  tutor!: TutorConfigSubdoc;

  @Prop({ type: StudyPrivacySubdoc, default: () => ({ ...DEFAULT_STUDY_PRIVACY }) })
  privacy!: StudyPrivacySubdoc;

  @Prop({ type: [StudyPrerequisiteSubdoc], default: [] })
  prerequisites!: StudyPrerequisiteSubdoc[];

  @Prop({ type: [StudyModuleSubdoc], default: [] })
  modules!: StudyModuleSubdoc[];

  @Prop({ type: StudyDeepResearchSubdoc, default: null })
  deepResearch!: StudyDeepResearchSubdoc | null;

  @Prop({ type: String, enum: ROADMAP_SOURCES, default: 'manual' })
  roadmapSource!: RoadmapSource;

  @Prop({ type: Date, default: null })
  lastPlannedAt!: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export type StudyTrackDocument = HydratedDocument<StudyTrack>;
export const StudyTrackSchema = SchemaFactory.createForClass(StudyTrack);
StudyTrackSchema.index({ userId: 1, status: 1, updatedAt: -1 });
