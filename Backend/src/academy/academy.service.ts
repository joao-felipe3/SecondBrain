import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import type {
  AddStudyModuleDto,
  CreateStudyTrackDto,
  UpdatePrerequisiteDto,
  UpdateStudyModuleDto,
  UpdateStudyTrackDto,
} from './academy.dto';
import {
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  clampLinkedMinutes,
  clampMinutes,
  cleanObjectives,
  hasStudyWork,
  makeAcademyId,
  materializeStudyPlan,
  reindexModules,
  summarizeStudyTrack,
  type ModuleLink,
  type RoadmapSource,
  type StudyModuleData,
  type StudyPlanDraft,
  type StudyTrackSummary,
} from './academy.rules';
import {
  makeStudyItemId,
  mergeModuleResources,
  type StudyDeepResearchData,
  type StudyResourceData,
  type StudySummaryData,
} from './academy-study.rules';
import { NotesService } from '../notes/notes.service';
import { unitKey } from './academy-project.rules';
import { StudyFlashcard, type StudyFlashcardDocument } from './study-flashcard.schema';
import { StudyQuiz, type StudyQuizDocument } from './study-quiz.schema';
import { StudySession, type StudySessionDocument } from './study-session.schema';
import { StudyTrack, type StudyTrackDocument } from './study-track.schema';

export interface StudyTrackResponse {
  id: string;
  title: string;
  topic: string;
  goal: string;
  currentBackground: string;
  weeklyHours: number;
  projectId: string | null;
  projectSkips: string[];
  status: StudyTrack['status'];
  tutor: StudyTrack['tutor'];
  privacy: StudyTrack['privacy'];
  prerequisites: StudyTrack['prerequisites'];
  modules: StudyTrack['modules'];
  deepResearch: StudyTrack['deepResearch'];
  roadmapSource: StudyTrack['roadmapSource'];
  lastPlannedAt: Date | null;
  summary: StudyTrackSummary;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface StudyTrackOutline {
  id: string;
  title: string;
  projectId: string | null;
  status: StudyTrack['status'];
  allowAi: boolean;
  useMyNotes: boolean;
  modules: Pick<StudyModuleData, 'id' | 'title' | 'status'>[];
}

@Injectable()
export class AcademyService {
  constructor(
    @InjectModel(StudyTrack.name) private readonly tracks: Model<StudyTrackDocument>,
    @InjectModel(StudyFlashcard.name) private readonly cards: Model<StudyFlashcardDocument>,
    @InjectModel(StudyQuiz.name) private readonly quizzes: Model<StudyQuizDocument>,
    @InjectModel(StudySession.name) private readonly sessions: Model<StudySessionDocument>,
    private readonly notes: NotesService,
  ) {}

  /** Módulos que têm cartão, quiz, sessão ou nota ligada, guardados fora da trilha. */
  async studiedModuleIds(userId: string, trackId: string): Promise<Set<string>> {
    const scope = { userId: { $eq: userId }, trackId: { $eq: trackId } };
    const found = await Promise.all([
      this.cards.distinct('moduleId', scope),
      this.quizzes.distinct('moduleId', scope),
      this.sessions.distinct('moduleId', scope),
      this.notes.linkedIds(userId, 'module'),
    ]);
    return new Set(found.flatMap((ids) => [...ids]).map(String));
  }

  private plainModules(doc: StudyTrackDocument): StudyModuleData[] {
    return doc.toObject<StudyTrack>().modules ?? [];
  }

  private assertObjectId(id: string): void {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Identificador de trilha inválido.');
    }
  }

  private toModuleSubdocs(modules: StudyModuleData[]) {
    return reindexModules(modules).map((mod) => ({
      ...mod,
      resources: mod.resources ?? [],
      summaries: mod.summaries ?? [],
    }));
  }

  private toResponse(doc: StudyTrackDocument): StudyTrackResponse {
    const plain = doc.toObject<StudyTrack & { _id: Types.ObjectId }>();
    const modules = (plain.modules ?? []).slice().sort((a, b) => a.order - b.order);
    const prerequisites = plain.prerequisites ?? [];
    return {
      id: String(plain._id),
      title: plain.title,
      topic: plain.topic,
      goal: plain.goal ?? '',
      currentBackground: plain.currentBackground ?? '',
      weeklyHours: plain.weeklyHours ?? 4,
      projectId: plain.projectId ?? null,
      projectSkips: plain.projectSkips ?? [],
      status: plain.status ?? 'active',
      tutor: { ...DEFAULT_TUTOR_CONFIG, ...plain.tutor },
      privacy: { ...DEFAULT_STUDY_PRIVACY, ...plain.privacy },
      prerequisites,
      modules: modules.map((mod) => ({
        ...mod,
        resources: mod.resources ?? [],
        summaries: mod.summaries ?? [],
      })),
      deepResearch: plain.deepResearch ?? null,
      roadmapSource: plain.roadmapSource ?? 'manual',
      lastPlannedAt: plain.lastPlannedAt ?? null,
      summary: summarizeStudyTrack(modules, prerequisites),
      createdAt: plain.createdAt,
      updatedAt: plain.updatedAt,
    };
  }

  private async findOwned(userId: string, trackId: string): Promise<StudyTrackDocument> {
    this.assertObjectId(trackId);
    const doc = await this.tracks.findOne({ _id: trackId, userId });
    if (!doc) throw new NotFoundException('Trilha de estudo não encontrada.');
    return doc;
  }

  async list(userId: string, includeArchived = false): Promise<StudyTrackResponse[]> {
    const filter = includeArchived ? { userId } : { userId, status: { $ne: 'archived' as const } };
    const docs = await this.tracks.find(filter).sort({ updatedAt: -1 });
    return docs.map((doc) => this.toResponse(doc));
  }

  /** Só os nomes, para ligar uma nota e guardar cartões: a trilha inteira traz resumos e pesquisa. */
  async outline(userId: string): Promise<StudyTrackOutline[]> {
    const docs = await this.tracks
      .find({ userId: { $eq: userId } })
      .select('title projectId status privacy modules.id modules.title modules.order modules.status')
      .sort({ updatedAt: -1 })
      .lean();
    return docs.map(({ _id, title, projectId, status, privacy, modules }) => ({
      id: String(_id),
      title,
      projectId: projectId ?? null,
      status,
      allowAi: privacy?.allowAi ?? DEFAULT_STUDY_PRIVACY.allowAi,
      useMyNotes: privacy?.useMyNotes ?? DEFAULT_STUDY_PRIVACY.useMyNotes,
      modules: [...(modules ?? [])]
        .sort((a, b) => a.order - b.order)
        .map((mod) => ({ id: mod.id, title: mod.title, status: mod.status })),
    }));
  }

  async getById(userId: string, trackId: string): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    return this.toResponse(doc);
  }

  /** As trilhas que apontam para este projeto, da mexida por último para a mais antiga. */
  async listByProject(userId: string, projectId: string): Promise<StudyTrackResponse[]> {
    const docs = await this.tracks
      .find({ userId: { $eq: userId }, projectId: { $eq: projectId }, status: { $ne: 'archived' } })
      .sort({ updatedAt: -1 });
    return docs.map((doc) => this.toResponse(doc));
  }

  /** Troca o roteiro inteiro, com as ligações ao projeto. `skips`: o que a pessoa deixou fora da trilha. */
  async saveModules(
    userId: string,
    trackId: string,
    modules: StudyModuleData[],
    skips?: string[],
  ): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    doc.modules = this.toModuleSubdocs(modules);
    if (skips) doc.projectSkips = skips;
    await doc.save();
    return this.toResponse(doc);
  }

  /**
   * A tarefa (ou o pacote) do projeto foi concluída ou reaberta, e o módulo acompanha. Muda só estes campos, num passo no
   * banco: a pessoa pode estar com a trilha aberta.
   */
  async followProject(link: Pick<ModuleLink, 'taskId' | 'packageId'>, done: boolean): Promise<void> {
    const field = link.taskId ? 'taskId' : 'packageId';
    const match = {
      [`link.${field}`]: link[field],
      status: done ? { $ne: 'completed' } : 'completed',
    };
    await this.tracks.updateMany(
      { modules: { $elemMatch: match } },
      {
        $set: {
          'modules.$[mod].status': done ? 'completed' : 'in_progress',
          'modules.$[mod].completedAt': done ? new Date() : null,
        },
      },
      { arrayFilters: [{ [`mod.link.${field}`]: link[field], 'mod.status': match.status }] },
    );
  }

  /** O projeto foi apagado: a trilha fica, solta. */
  async releaseProject(projectId: string): Promise<void> {
    await this.tracks.updateMany(
      { projectId: { $eq: projectId } },
      { $set: { projectId: null, projectSkips: [], 'modules.$[].link': null } },
    );
  }

  private mergeTutor(
    current: Partial<StudyTrack['tutor']> | undefined,
    patch: UpdateStudyTrackDto['tutor'],
  ): StudyTrack['tutor'] {
    return {
      name: patch?.name?.trim() || current?.name || DEFAULT_TUTOR_CONFIG.name,
      tone: patch?.tone ?? current?.tone ?? DEFAULT_TUTOR_CONFIG.tone,
      complexity: patch?.complexity ?? current?.complexity ?? DEFAULT_TUTOR_CONFIG.complexity,
    };
  }

  private mergePrivacy(
    current: Partial<StudyTrack['privacy']> | undefined,
    patch: UpdateStudyTrackDto['privacy'],
  ): StudyTrack['privacy'] {
    return {
      allowAi: patch?.allowAi ?? current?.allowAi ?? DEFAULT_STUDY_PRIVACY.allowAi,
      shareBackground:
        patch?.shareBackground ?? current?.shareBackground ?? DEFAULT_STUDY_PRIVACY.shareBackground,
      shareStudyHistory:
        patch?.shareStudyHistory ??
        current?.shareStudyHistory ??
        DEFAULT_STUDY_PRIVACY.shareStudyHistory,
      allowWebResearch:
        patch?.allowWebResearch ?? current?.allowWebResearch ?? DEFAULT_STUDY_PRIVACY.allowWebResearch,
      useMyNotes: patch?.useMyNotes ?? current?.useMyNotes ?? DEFAULT_STUDY_PRIVACY.useMyNotes,
    };
  }

  async create(userId: string, dto: CreateStudyTrackDto): Promise<StudyTrackResponse> {
    const created = await this.tracks.create({
      userId,
      title: dto.title.trim(),
      topic: dto.topic.trim(),
      goal: dto.goal?.trim() ?? '',
      currentBackground: dto.currentBackground?.trim() ?? '',
      weeklyHours: dto.weeklyHours ?? 4,
      projectId: dto.projectId?.trim() || null,
      status: 'active',
      tutor: this.mergeTutor(undefined, dto.tutor),
      privacy: this.mergePrivacy(undefined, dto.privacy),
      prerequisites: [],
      modules: [],
      roadmapSource: 'manual',
      lastPlannedAt: null,
    });
    return this.toResponse(created);
  }

  async update(userId: string, trackId: string, dto: UpdateStudyTrackDto): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    if (dto.title !== undefined) doc.title = dto.title.trim();
    if (dto.topic !== undefined) doc.topic = dto.topic.trim();
    if (dto.goal !== undefined) doc.goal = dto.goal.trim();
    if (dto.currentBackground !== undefined) doc.currentBackground = dto.currentBackground.trim();
    if (dto.weeklyHours !== undefined) doc.weeklyHours = dto.weeklyHours;
    if (dto.projectId !== undefined) {
      const next = dto.projectId?.trim() || null;
      if (next !== doc.projectId) {
        // as tarefas ligadas são do projeto de antes
        doc.modules = this.toModuleSubdocs(
          this.plainModules(doc).map((mod) => ({ ...mod, link: null })),
        );
        doc.projectSkips = [];
      }
      doc.projectId = next;
    }
    if (dto.status !== undefined) doc.status = dto.status;
    if (dto.tutor) doc.tutor = this.mergeTutor(doc.tutor, dto.tutor);
    if (dto.privacy) doc.privacy = this.mergePrivacy(doc.privacy, dto.privacy);

    await doc.save();
    return this.toResponse(doc);
  }

  async remove(userId: string, trackId: string): Promise<{ deleted: true; id: string }> {
    const doc = await this.findOwned(userId, trackId);
    await doc.deleteOne();
    return { deleted: true, id: trackId };
  }

  addModule(userId: string, trackId: string, dto: AddStudyModuleDto): Promise<StudyTrackResponse> {
    return this.addModules(userId, trackId, [dto]);
  }

  /** Os capítulos de um livro entram juntos, na ordem dada, depois dos que já existem. */
  async addModules(
    userId: string,
    trackId: string,
    dtos: AddStudyModuleDto[],
  ): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    const added = dtos.map((dto, index): StudyModuleData => ({
      id: makeAcademyId('mod'),
      order: doc.modules.length + index,
      title: dto.title.trim(),
      summary: dto.summary?.trim() ?? '',
      kind: dto.kind ?? 'core',
      estimatedMinutes: clampMinutes(dto.estimatedMinutes ?? 45),
      status: 'pending',
      objectives: cleanObjectives(dto.objectives),
      resources: [],
      summaries: [],
      completedAt: null,
    }));
    doc.modules = this.toModuleSubdocs([...doc.modules, ...added]);
    await doc.save();
    return this.toResponse(doc);
  }

  async updateModule(
    userId: string,
    trackId: string,
    moduleId: string,
    dto: UpdateStudyModuleDto,
  ): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    const target = doc.modules.find((mod) => mod.id === moduleId);
    if (!target) throw new NotFoundException('Módulo não encontrado na trilha.');

    if (dto.title !== undefined) target.title = dto.title.trim();
    if (dto.summary !== undefined) target.summary = dto.summary.trim();
    if (dto.kind !== undefined) target.kind = dto.kind;
    if (dto.estimatedMinutes !== undefined) {
      // o ligado traz a estimativa do projeto, que pode passar do que se digita aqui
      target.estimatedMinutes = (target.link ? clampLinkedMinutes : clampMinutes)(dto.estimatedMinutes);
    }
    if (dto.objectives !== undefined) target.objectives = cleanObjectives(dto.objectives);
    if (dto.status !== undefined) {
      target.status = dto.status;
      target.completedAt = dto.status === 'completed' ? (target.completedAt ?? new Date()) : null;
    }

    doc.markModified('modules');
    await doc.save();
    return this.toResponse(doc);
  }

  async removeModule(userId: string, trackId: string, moduleId: string): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    const link = doc.modules.find((mod) => mod.id === moduleId)?.link;
    if (link) doc.projectSkips = [...new Set([...(doc.projectSkips ?? []), unitKey(link)])];
    const remaining = doc.modules.filter((mod) => mod.id !== moduleId);
    if (remaining.length === doc.modules.length) {
      throw new NotFoundException('Módulo não encontrado na trilha.');
    }
    doc.modules = this.toModuleSubdocs(remaining);
    for (const prereq of doc.prerequisites) {
      if (prereq.warmupModuleId === moduleId) prereq.warmupModuleId = null;
    }
    doc.markModified('prerequisites');
    await doc.save();
    return this.toResponse(doc);
  }

  async reorderModules(
    userId: string,
    trackId: string,
    moduleIds: string[],
  ): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    const byId = new Map(doc.modules.map((mod) => [mod.id, mod]));
    const ordered: StudyModuleData[] = [];
    const seen = new Set<string>();

    for (const id of moduleIds) {
      const mod = byId.get(id);
      if (mod && !seen.has(id)) {
        seen.add(id);
        ordered.push(mod);
      }
    }
    for (const mod of doc.modules) {
      if (!seen.has(mod.id)) ordered.push(mod);
    }

    doc.modules = this.toModuleSubdocs(ordered);
    await doc.save();
    return this.toResponse(doc);
  }

  async updatePrerequisite(
    userId: string,
    trackId: string,
    prerequisiteId: string,
    dto: UpdatePrerequisiteDto,
  ): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    const target = doc.prerequisites.find((p) => p.id === prerequisiteId);
    if (!target) throw new NotFoundException('Pré-requisito não encontrado na trilha.');

    target.status = dto.status;

    // quem marca "já domino" ou "pular" dispensa o aquecimento, se ainda não mexeu nele
    if (dto.status !== 'needs-warmup' && target.warmupModuleId) {
      const linked = await this.studiedModuleIds(userId, trackId);
      const modules = this.plainModules(doc);
      const warmup = modules.find((mod) => mod.id === target.warmupModuleId);
      if (!warmup || !hasStudyWork(warmup, linked)) {
        doc.modules = this.toModuleSubdocs(modules.filter((mod) => mod !== warmup));
        target.warmupModuleId = null;
      }
    }

    if (dto.status === 'needs-warmup' && !target.warmupModuleId) {
      const modId = makeAcademyId('mod');
      target.warmupModuleId = modId;
      const warmup: StudyModuleData = {
        id: modId,
        order: 0,
        title: `Aquecimento: ${target.topic}`.slice(0, 140),
        summary: target.reason || `Módulo curto para consolidar ${target.topic}.`,
        kind: 'warmup',
        estimatedMinutes: 30,
        status: 'pending',
        objectives: [`Cobrir a base necessária em: ${target.topic.slice(0, 110)}`],
        resources: [],
        summaries: [],
        completedAt: null,
      };
      doc.modules = this.toModuleSubdocs([warmup, ...doc.modules]);
    }

    doc.markModified('prerequisites');
    await doc.save();
    return this.toResponse(doc);
  }

  async applyGeneratedPlan(
    userId: string,
    trackId: string,
    draft: StudyPlanDraft,
    source: RoadmapSource,
    preserveCompleted = true,
  ): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    // replanejar não joga fora o que a pessoa já fez ou guardou
    let kept: StudyModuleData[] = [];
    if (preserveCompleted) {
      const linked = await this.studiedModuleIds(userId, trackId);
      // o que veio do projeto só sai pelo projeto
      kept = this.plainModules(doc).filter((mod) => mod.link || hasStudyWork(mod, linked));
    }
    const { prerequisites, modules } = materializeStudyPlan(draft, kept);

    doc.prerequisites = prerequisites;
    doc.modules = modules.map((mod) => ({
      ...mod,
      resources: mod.resources ?? [],
      summaries: mod.summaries ?? [],
    }));
    doc.roadmapSource = source;
    doc.lastPlannedAt = new Date();
    await doc.save();
    return this.toResponse(doc);
  }

  async addResourcesToModule(
    userId: string,
    trackId: string,
    moduleId: string,
    incoming: readonly Omit<StudyResourceData, 'id' | 'addedAt'>[],
  ): Promise<{ track: StudyTrackResponse; addedCount: number }> {
    const doc = await this.findOwned(userId, trackId);
    const target = doc.modules.find((mod) => mod.id === moduleId);
    if (!target) throw new NotFoundException('Módulo não encontrado na trilha.');

    const { merged, addedCount } = mergeModuleResources(target.resources ?? [], incoming);
    target.resources = merged;
    doc.markModified('modules');
    await doc.save();
    return { track: this.toResponse(doc), addedCount };
  }

  async removeResourceFromModule(
    userId: string,
    trackId: string,
    moduleId: string,
    resourceId: string,
  ): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    const target = doc.modules.find((mod) => mod.id === moduleId);
    if (!target) throw new NotFoundException('Módulo não encontrado na trilha.');

    const before = target.resources?.length ?? 0;
    target.resources = (target.resources ?? []).filter((item) => item.id !== resourceId);
    if (target.resources.length === before) {
      throw new NotFoundException('Material não encontrado neste módulo.');
    }
    doc.markModified('modules');
    await doc.save();
    return this.toResponse(doc);
  }

  async upsertModuleSummary(
    userId: string,
    trackId: string,
    moduleId: string,
    payload: Omit<StudySummaryData, 'id' | 'generatedAt'>,
  ): Promise<{ track: StudyTrackResponse; summary: StudySummaryData }> {
    const doc = await this.findOwned(userId, trackId);
    const target = doc.modules.find((mod) => mod.id === moduleId);
    if (!target) throw new NotFoundException('Módulo não encontrado na trilha.');

    const existing = (target.summaries ?? []).find((item) => item.depth === payload.depth);
    const nextSummary: StudySummaryData = {
      id: existing?.id ?? makeStudyItemId('sum'),
      ...payload,
      generatedAt: new Date(),
    };
    target.summaries = [
      ...(target.summaries ?? []).filter((item) => item.depth !== payload.depth),
      nextSummary,
    ];
    doc.markModified('modules');
    await doc.save();
    return { track: this.toResponse(doc), summary: nextSummary };
  }

  async saveDeepResearchState(
    userId: string,
    trackId: string,
    state: StudyDeepResearchData,
  ): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    doc.deepResearch = state;
    doc.markModified('deepResearch');
    await doc.save();
    return this.toResponse(doc);
  }

  async saveModuleNotes(
    userId: string,
    trackId: string,
    moduleId: string,
    quickNotes: string,
  ): Promise<StudyTrackResponse> {
    const doc = await this.findOwned(userId, trackId);
    const target = doc.modules.find((mod) => mod.id === moduleId);
    if (!target) throw new NotFoundException('Módulo não encontrado na trilha.');
    target.quickNotes = quickNotes.slice(0, 8000);
    doc.markModified('modules');
    await doc.save();
    return this.toResponse(doc);
  }
}
