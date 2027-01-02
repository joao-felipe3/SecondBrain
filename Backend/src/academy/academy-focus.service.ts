import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { sanitizeAiText } from '../ai/guardrails/sanitize-output';
import { generateValidated } from '../ai/guardrails/validated-generation';
import { buildPrompt } from '../ai/registry/prompt-registry';
import { GeminiService } from '../ai/services/core/gemini.service';
import { DomainEventBus, DomainEvents, StudySessionLoggedEvent } from '../shared/events';
import type { LogStudySessionDto, RequestCopingDto } from './academy-focus.dto';
import {
  averageRpe,
  buildFallbackCoping,
  detectStudyBlock,
  type CopingIntervention,
  type CopingKind,
  type CopingUsed,
  type StudyBlockDiagnostics,
} from './academy-focus.rules';
import { sanitizeContextForAi } from './academy.rules';
import { AcademyService, type StudyTrackResponse } from './academy.service';
import { StudySession, type StudySessionDocument } from './study-session.schema';

export interface StudySessionResponse {
  id: string;
  trackId: string;
  moduleId: string;
  moduleTitle: string;
  startedAt: Date;
  endedAt: Date;
  durationMinutes: number;
  pomodorosCompleted: number;
  rpe: number | null;
  stuckSignal: boolean;
  notes: string;
  copingUsed: CopingUsed;
  createdAt?: Date;
}

export interface ModuleStudyStateResponse {
  trackId: string;
  moduleId: string;
  quickNotes: string;
  sessions: StudySessionResponse[];
  totalLoggedMinutes: number;
  averageRpe: number | null;
  diagnostics: StudyBlockDiagnostics;
}

export interface LogStudySessionResult {
  session: StudySessionResponse;
  state: ModuleStudyStateResponse;
}

export interface RequestCopingResult {
  intervention: CopingIntervention;
  usedAi: boolean;
  fallbackReason?: string;
}

function resolveSessionBounds(
  dto: LogStudySessionDto,
  now: Date,
): { startedAt: Date; endedAt: Date; durationMinutes: number } {
  const durationMinutes = Math.max(1, Math.min(360, Math.round(dto.durationMinutes)));
  const parsedEnd = dto.endedAt ? new Date(dto.endedAt) : now;
  const endedAt = Number.isNaN(parsedEnd.getTime()) ? now : parsedEnd;
  const parsedStart = dto.startedAt ? new Date(dto.startedAt) : null;
  const startedAt =
    parsedStart && !Number.isNaN(parsedStart.getTime()) && parsedStart.getTime() < endedAt.getTime()
      ? parsedStart
      : new Date(endedAt.getTime() - durationMinutes * 60 * 1000);
  return { startedAt, endedAt, durationMinutes };
}

/** O tempo cronometrado nunca passa do que foi registrado nem do intervalo entre o começo e o fim. */
function resolveTimedSeconds(
  dto: LogStudySessionDto,
  bounds: { startedAt: Date; endedAt: Date; durationMinutes: number },
): number {
  if (!dto.startedAt) return 0;
  const elapsed = Math.round((bounds.endedAt.getTime() - bounds.startedAt.getTime()) / 1000);
  return Math.max(0, Math.min(dto.timedSeconds ?? 0, bounds.durationMinutes * 60, elapsed));
}

@Injectable()
export class AcademyFocusService {
  private readonly logger = new Logger(AcademyFocusService.name);

  constructor(
    @InjectModel(StudySession.name)
    private readonly sessions: Model<StudySessionDocument>,
    private readonly academy: AcademyService,
    private readonly gemini: GeminiService,
    private readonly events: DomainEventBus,
  ) {}

  private toResponse(doc: StudySessionDocument): StudySessionResponse {
    const plain = doc.toObject<StudySession & { _id: Types.ObjectId }>();
    return {
      id: String(plain._id),
      trackId: plain.trackId,
      moduleId: plain.moduleId,
      moduleTitle: plain.moduleTitle,
      startedAt: new Date(plain.startedAt),
      endedAt: new Date(plain.endedAt),
      durationMinutes: plain.durationMinutes,
      pomodorosCompleted: plain.pomodorosCompleted ?? 0,
      rpe: plain.rpe ?? null,
      stuckSignal: Boolean(plain.stuckSignal),
      notes: plain.notes ?? '',
      copingUsed: plain.copingUsed ?? 'none',
      createdAt: plain.createdAt,
    };
  }

  private findModule(
    track: StudyTrackResponse,
    moduleId: string,
  ): StudyTrackResponse['modules'][number] {
    const mod = track.modules.find((item) => item.id === moduleId);
    if (!mod) throw new NotFoundException('Módulo não encontrado na trilha.');
    return mod;
  }

  private buildState(
    track: StudyTrackResponse,
    mod: StudyTrackResponse['modules'][number],
    recentDocs: StudySessionDocument[],
  ): ModuleStudyStateResponse {
    const list = recentDocs.map((doc) => this.toResponse(doc));
    const totalLoggedMinutes = list.reduce((sum, s) => sum + s.durationMinutes, 0);
    const rpes = list
      .map((s) => s.rpe)
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const recentStuckCount = list.slice(0, 3).filter((s) => s.stuckSignal).length;
    const latestDurationMinutes = list[0]?.durationMinutes ?? 0;

    const diagnostics = detectStudyBlock({
      estimatedMinutes: mod.estimatedMinutes,
      totalLoggedMinutes,
      moduleCompleted: mod.status === 'completed',
      sessionCount: list.length,
      latestDurationMinutes,
      recentRpes: rpes,
      recentStuckCount,
    });

    return {
      trackId: track.id,
      moduleId: mod.id,
      quickNotes: mod.quickNotes ?? '',
      sessions: list.slice(0, 10),
      totalLoggedMinutes,
      averageRpe: averageRpe(rpes),
      diagnostics,
    };
  }

  async getModuleStudyState(
    userId: string,
    trackId: string,
    moduleId: string,
  ): Promise<ModuleStudyStateResponse> {
    const track = await this.academy.getById(userId, trackId);
    const mod = this.findModule(track, moduleId);
    const docs = await this.sessions
      .find({ userId, trackId: { $eq: track.id }, moduleId: { $eq: mod.id } })
      .sort({ endedAt: -1 })
      .limit(50);
    return this.buildState(track, mod, docs);
  }

  async saveQuickNotes(
    userId: string,
    trackId: string,
    moduleId: string,
    notes: string,
  ): Promise<{ quickNotes: string }> {
    const clean = notes.slice(0, 8000);
    await this.academy.saveModuleNotes(userId, trackId, moduleId, clean);
    return { quickNotes: clean };
  }

  async logSession(
    userId: string,
    trackId: string,
    moduleId: string,
    dto: LogStudySessionDto,
    now = new Date(),
  ): Promise<LogStudySessionResult> {
    let track = await this.academy.getById(userId, trackId);
    let mod = this.findModule(track, moduleId);
    const bounds = resolveSessionBounds(dto, now);
    const notes = (dto.notes ?? '').slice(0, 8000);

    if (dto.notes !== undefined) {
      track = await this.academy.saveModuleNotes(userId, track.id, mod.id, notes);
      mod = this.findModule(track, mod.id);
    }

    const created = await this.sessions.create({
      userId,
      trackId: track.id,
      moduleId: mod.id,
      moduleTitle: mod.title.slice(0, 160),
      startedAt: bounds.startedAt,
      endedAt: bounds.endedAt,
      durationMinutes: bounds.durationMinutes,
      pomodorosCompleted: Math.max(0, Math.min(20, Math.round(dto.pomodorosCompleted ?? 0))),
      rpe: typeof dto.rpe === 'number' ? Math.max(1, Math.min(10, Math.round(dto.rpe))) : null,
      stuckSignal: Boolean(dto.stuckSignal),
      notes,
      copingUsed: dto.copingUsed ?? 'none',
    });

    const session = this.toResponse(created);
    this.events.publish(
      DomainEvents.StudySessionLogged,
      new StudySessionLoggedEvent(userId, {
        sessionId: session.id,
        trackId: track.id,
        trackTitle: track.title,
        projectId: track.projectId,
        inProject: Boolean(track.projectId) && track.modules.some((item) => item.link),
        moduleId: mod.id,
        moduleTitle: mod.title,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        durationMinutes: session.durationMinutes,
        timedSeconds: resolveTimedSeconds(dto, bounds),
      }),
    );

    const docs = await this.sessions
      .find({ userId, trackId: { $eq: track.id }, moduleId: { $eq: mod.id } })
      .sort({ endedAt: -1 })
      .limit(50);

    return {
      session,
      state: this.buildState(track, mod, docs),
    };
  }

  async requestCoping(
    userId: string,
    trackId: string,
    moduleId: string,
    dto: RequestCopingDto,
  ): Promise<RequestCopingResult> {
    const track = await this.academy.getById(userId, trackId);
    const mod = this.findModule(track, moduleId);
    const state = await this.getModuleStudyState(userId, track.id, mod.id);

    const kind: CopingKind =
      dto.kind ??
      (dto.currentRpe && dto.currentRpe >= 8 ? 'active-break' : state.diagnostics.recommendedKind);

    const fallback = (reason: string): RequestCopingResult => ({
      intervention: buildFallbackCoping({
        topic: track.topic,
        moduleTitle: mod.title,
        moduleSummary: mod.summary,
        objectives: mod.objectives,
        kind,
      }),
      usedAi: false,
      fallbackReason: reason,
    });

    if (!track.privacy.allowAi) {
      return fallback('IA desligada nesta trilha: intervenção pronta do modo local.');
    }

    const safeCtx = sanitizeContextForAi({
      topic: track.topic,
      goal: track.goal,
      currentBackground: track.currentBackground,
      weeklyHours: track.weeklyHours,
      tutor: track.tutor,
      privacy: track.privacy,
      completedModuleTitles: [],
    });

    try {
      const prompt = buildPrompt('academy.coping', {
        topic: safeCtx.topic,
        goal: safeCtx.goal,
        background: safeCtx.background,
        tone: safeCtx.tone,
        complexity: safeCtx.complexity,
        moduleTitle: mod.title,
        moduleSummary: mod.summary,
        objectives: mod.objectives,
        kind,
        // os sinais saem das sessões anteriores: só vão com o histórico autorizado
        signals: track.privacy.shareStudyHistory ? state.diagnostics.signals.map((s) => s.label) : [],
        symptom: dto.symptom?.trim() || undefined,
      });

      const generated = await generateValidated(this.gemini, 'academy.coping', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 1600,
        temperature: 0.45,
      });

      return {
        intervention: {
          kind,
          title: sanitizeAiText(generated.title).trim(),
          durationMinutes: generated.durationMinutes,
          intro: sanitizeAiText(generated.intro).trim(),
          steps: generated.steps.map((step) => sanitizeAiText(step).trim()).filter(Boolean),
          workedExample: sanitizeAiText(generated.workedExample ?? '').trim(),
          checkPrompt: sanitizeAiText(generated.checkPrompt).trim(),
          source: 'ai',
        },
        usedAi: true,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'IA indisponível';
      this.logger.warn(`[academy] Fallback local no coping (${kind}) de ${mod.id}: ${msg}`);
      return fallback('Intervenção gerada no modo local (IA indisponível ou fora do teto diário).');
    }
  }

  async clearTrack(userId: string, trackId: string): Promise<{ cleared: true }> {
    const track = await this.academy.getById(userId, trackId);
    await this.sessions.deleteMany({ userId, trackId: { $eq: track.id } });
    return { cleared: true };
  }
}
