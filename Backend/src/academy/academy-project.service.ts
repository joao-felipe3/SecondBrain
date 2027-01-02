import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { PomodoroService } from '../pomodoro/pomodoro.service';
import type { ProjectRecord } from '../projects/domain/project.types';
import { ProjectRepository } from '../projects/repositories/project.repository';
import {
  ProjectProgress,
  type ProjectProgressDocument,
} from '../projects/schemas/project-progress.schema';
import type { WBSNodeDocument } from '../projects/schemas/wbs-node.schema';
import { ProjectMaterialsService } from '../projects/services/materials/project-materials.service';
import {
  PaceService,
  estimateTaskHours,
  type StudyLoad,
} from '../projects/services/strategy/pace.service';
import type { PaceForecast } from '../projects/services/strategy/utils/pace.util';
import { asText, wbsPackages } from '../projects/utils/wbs-packages.util';
import type { TaskRecord } from '../tasks/domain/task.types';
import { TaskRepository } from '../tasks/repositories/task.repository';
import type { StartStudyProjectDto } from './academy.dto';
import {
  applySync,
  planSync,
  projectUnits,
  studyState,
  syncCount,
  syncFingerprint,
  weeklyReviewHours,
  type ProjectUnit,
  type StudyProjectState,
  type SyncPlan,
} from './academy-project.rules';
import {
  DEFAULT_STUDY_PRIVACY,
  hasStudyWork,
  type StudyModuleData,
  type StudyPrivacy,
} from './academy.rules';
import { AcademyService, type StudyTrackResponse } from './academy.service';
import { StudyFlashcard, type StudyFlashcardDocument } from './study-flashcard.schema';
import { StudyQuiz, type StudyQuizDocument } from './study-quiz.schema';
import { StudyTrack, type StudyTrackDocument } from './study-track.schema';

export interface StudyProjectView {
  state: StudyProjectState;
  /** A pessoa já disse que não quer a trilha: a oferta fica discreta. */
  declined: boolean;
  project: { id: string; name: string; weeklyHours: number | null };
  track: {
    id: string;
    title: string;
    /** Algum módulo acompanha o projeto. Sem isto, a trilha só aponta para ele. */
    connected: boolean;
    completedModules: number;
    totalModules: number;
    next: { id: string; title: string } | null;
    /** Flashcards vencidos. */
    dueCards: number;
    quizzes: { total: number; open: number; lastScore: number | null };
    /** As anotações dos módulos, só o começo de cada uma. */
    notes: { moduleId: string; title: string; excerpt: string }[];
  } | null;
  /** O que mudaria na trilha; sem trilha, o que ela teria. */
  sync: SyncPlan & { count: number; fingerprint: string };
  /** As chaves com que a trilha nasce. */
  privacy: StudyPrivacy;
}

/** Onde estudar uma tarefa: o módulo dela, ou o do pacote em que ela está. */
export interface StudyTaskLink {
  trackId: string;
  moduleId: string;
  taskId: string | null;
  packageId: string | null;
}

const EXCERPT = 90;
/** O começo da anotação, sem as marcas do markdown. */
const excerptOf = (text: string) => {
  const line = text
    .replace(/^[ \t]*(?:#{1,6}|>|[-*+]|\d+\.)[ \t]+(?:\[[ xX]\][ \t]+)?/gm, '')
    .replace(/\[([^\]\n]+)\]\([^)\s]*\)/g, '$1')
    .replace(/\*\*|__|~~|`|\|/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return line.length > EXCERPT ? `${line.slice(0, EXCERPT - 1).trimEnd()}…` : line;
};

export interface TrackProjectView {
  project: { id: string; name: string } | null;
  connected: boolean;
  forecast: PaceForecast | null;
  /** Minutos registrados em cada módulo ligado, na Academia e no projeto, cada minuto uma vez. */
  minutes: Record<string, number>;
  /** Minutos registrados no projeto sem dizer em quê. */
  looseMinutes: number;
  /** Quantas mudanças do projeto a trilha ainda não tem. */
  pending: number;
  materials: { id: string; name: string; url: string | null }[];
}

const isConnected = (track: Pick<StudyTrackResponse, 'modules'>) =>
  track.modules.some((mod) => mod.link);

/** Vira módulo o que é trabalho do projeto; hábito, manutenção e o que está guardado ficam de fora. */
const isStudyTask = (task: TaskRecord): boolean =>
  !task.parentRecurringId &&
  !task.recurringRule &&
  !task.repeat &&
  !task.parentTaskId &&
  !task.prevention &&
  task.kind !== 'upkeep' &&
  task.shelf !== 'archived' &&
  task.shelf !== 'parked';

/**
 * O projeto de estudo (Fase 18, itens 26 e 27; ADR-050): reconhecer, criar a trilha pelo plano e manter as duas iguais. A
 * ligação mora no módulo (`link`), e o projeto não sabe da Academia. Concluir e contar o tempo ficam em
 * `AcademyProjectProgressService`.
 */
@Injectable()
export class AcademyProjectService implements OnModuleInit {
  constructor(
    private readonly academy: AcademyService,
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    private readonly pace: PaceService,
    private readonly materials: ProjectMaterialsService,
    private readonly pomodoro: PomodoroService,
    @InjectModel(StudyTrack.name) private readonly tracks: Model<StudyTrackDocument>,
    @InjectModel(StudyFlashcard.name) private readonly cards: Model<StudyFlashcardDocument>,
    @InjectModel(StudyQuiz.name) private readonly quizzes: Model<StudyQuizDocument>,
    @InjectModel('WBSNode') private readonly nodes: Model<WBSNodeDocument>,
    @InjectModel(ProjectProgress.name) private readonly progress: Model<ProjectProgressDocument>,
  ) {}

  onModuleInit(): void {
    this.pace.useStudyLoads((ids, now) => this.loadsOf(ids, now));
  }

  /** O que a página do projeto mostra: a pergunta, a prévia da trilha ou o andamento dela. */
  async view(userId: string, projectId: string): Promise<StudyProjectView> {
    const project = await this.projectOf(projectId);
    const track = await this.trackOf(userId, project.id);
    const { plan } = await this.syncOf(userId, project, track);
    const goal = project.smartObjective;
    const next = track?.modules.find(({ status }) => status !== 'completed');
    return {
      state:
        project.kind === 'routine'
          ? 'none'
          : studyState({
              hasTrack: Boolean(track),
              workType: project.workType,
              declined: Boolean(project.studyDeclined),
              texts: [project.name, project.description, goal?.specific, goal?.summary],
            }),
      declined: Boolean(project.studyDeclined),
      project: { id: project.id, name: project.name, weeklyHours: goal?.weeklyHours || null },
      track: track && {
        id: track.id,
        title: track.title,
        connected: isConnected(track),
        completedModules: track.summary.completedModules,
        totalModules: track.summary.totalModules,
        next: next ? { id: next.id, title: next.title } : null,
        ...(await this.practiceOf(userId, track)),
      },
      sync: { ...plan, count: syncCount(plan), fingerprint: syncFingerprint(plan) },
      privacy: track?.privacy ?? DEFAULT_STUDY_PRIVACY,
    };
  }

  /** As tarefas e os pacotes que têm módulo na Academia: a tarefa abre o estudo dele. */
  async taskLinks(userId: string): Promise<StudyTaskLink[]> {
    const tracks = await this.tracks
      .find({
        userId: { $eq: userId },
        projectId: { $ne: null },
        status: { $ne: 'archived' },
        'modules.link': { $ne: null },
      })
      .select({ 'modules.id': 1, 'modules.link': 1 })
      .sort({ updatedAt: -1 })
      .lean();
    return tracks.flatMap((track) =>
      track.modules.flatMap(({ id, link }) =>
        link
          ? [
              {
                trackId: String(track._id),
                moduleId: id,
                taskId: link.taskId ?? null,
                packageId: link.packageId ?? null,
              },
            ]
          : [],
      ),
    );
  }

  private async practiceOf(userId: string, track: StudyTrackResponse, now = new Date()) {
    const scope = { userId: { $eq: userId }, trackId: { $eq: track.id } };
    const [dueCards, quizzes] = await Promise.all([
      this.cards.countDocuments({ ...scope, dueAt: { $lte: now } }),
      this.quizzes
        .find(scope)
        .select({ status: 1, scorePercent: 1 })
        .sort({ gradedAt: -1, createdAt: -1 })
        .lean(),
    ]);
    return {
      dueCards,
      quizzes: {
        total: quizzes.length,
        open: quizzes.filter(({ status }) => status === 'open').length,
        lastScore: quizzes.find(({ status }) => status !== 'open')?.scorePercent ?? null,
      },
      notes: track.modules
        .filter(({ quickNotes }) => quickNotes?.trim())
        .map(({ id, title, quickNotes }) => ({
          moduleId: id,
          title,
          excerpt: excerptOf(quickNotes ?? ''),
        })),
    };
  }

  /**
   * Cria a trilha com um módulo para cada pacote ou tarefa. A trilha que já aponta para o projeto é aproveitada. Com
   * `onlyTasks`, só essas tarefas viram módulo: o resto fica fora, como o que a pessoa tira da trilha, e pode voltar.
   */
  async start(
    userId: string,
    projectId: string,
    dto: StartStudyProjectDto,
    onlyTasks?: readonly string[],
  ): Promise<StudyProjectView> {
    const project = await this.projectOf(projectId);
    if (project.kind === 'routine') {
      throw new BadRequestException(
        'O Cotidiano guarda as tarefas avulsas e não vira projeto de estudo.',
      );
    }
    if (!(await this.trackOf(userId, project.id))) {
      const goal = project.smartObjective;
      await this.academy.create(userId, {
        title: project.name.slice(0, 140),
        topic: project.name.slice(0, 180),
        goal: (goal?.summary || goal?.specific || project.description || '').slice(0, 400),
        currentBackground: dto.currentBackground,
        weeklyHours: dto.weeklyHours ?? this.trackHours(goal?.weeklyHours),
        projectId: project.id,
        privacy: dto.privacy,
      });
    }
    const track = onlyTasks && (await this.trackOf(userId, project.id));
    if (track) {
      const chosen = new Set(onlyTasks);
      const rest = (await this.unitsOf(project.id)).filter(
        ({ taskId }) => !taskId || !chosen.has(taskId),
      );
      const skips = rest.map(({ key }) => key);
      await this.academy.saveModules(userId, track.id, track.modules, skips);
    }
    await this.applyNow(userId, project);
    await this.projects.update(project.id, { workType: 'study', studyDeclined: null });
    return this.view(userId, project.id);
  }

  /** Traz para a trilha o que mudou no projeto, só se ainda é o que a pessoa viu. */
  async sync(userId: string, projectId: string, fingerprint: string): Promise<StudyProjectView> {
    const project = await this.projectOf(projectId);
    await this.applyNow(userId, project, fingerprint);
    return this.view(userId, project.id);
  }

  /** O que a pessoa tirou da trilha volta a aparecer na prévia. */
  async bringBack(userId: string, projectId: string): Promise<StudyProjectView> {
    const track = await this.trackOf(userId, projectId);
    if (!track) throw new NotFoundException('Este projeto não tem trilha na Academia.');
    await this.academy.saveModules(userId, track.id, track.modules, []);
    return this.view(userId, projectId);
  }

  /** Solta a trilha: ela fica na Academia com tudo o que tem, e o projeto segue como antes. */
  async release(userId: string, projectId: string): Promise<StudyProjectView> {
    const track = await this.trackOf(userId, projectId);
    if (!track) return this.view(userId, projectId);
    await this.academy.update(userId, track.id, { projectId: null });
    return this.decline(userId, projectId);
  }

  /** Não pergunta mais. O tipo de trabalho fica como está, e a trilha ainda pode ser criada depois. */
  async decline(userId: string, projectId: string): Promise<StudyProjectView> {
    const project = await this.projectOf(projectId);
    await this.projects.update(project.id, { studyDeclined: true });
    return this.view(userId, project.id);
  }

  /** O lado da Academia: prazo, ritmo, tempo por módulo e materiais do projeto ligado. */
  async trackView(userId: string, trackId: string, now = new Date()): Promise<TrackProjectView> {
    const track = await this.academy.getById(userId, trackId);
    const project = track.projectId ? await this.projects.findById(track.projectId) : null;
    if (!project) {
      return {
        project: null,
        connected: false,
        forecast: null,
        minutes: {},
        looseMinutes: 0,
        pending: 0,
        materials: [],
      };
    }
    const connected = isConnected(track);
    const [{ forecast }, time, materials, { plan }] = await Promise.all([
      this.pace.getOverview(project.id, now),
      this.timeOf(userId, project.id, track.modules),
      this.materials.list(project.id),
      this.syncOf(userId, project, track),
    ]);
    return {
      project: { id: project.id, name: project.name },
      connected,
      forecast,
      ...time,
      pending: syncCount(plan),
      materials: materials.map(({ _id, name, sourceUrl }) => ({
        id: String(_id),
        name,
        url: sourceUrl ?? null,
      })),
    };
  }

  /** O tempo das tarefas vem das sessões delas; o dos pacotes soma ainda o que foi registrado direto no projeto. */
  private async timeOf(
    userId: string,
    projectId: string,
    modules: readonly StudyModuleData[],
  ): Promise<Pick<TrackProjectView, 'minutes' | 'looseMinutes'>> {
    const [tasks, entries] = await Promise.all([
      this.tasks.find({ projectId }),
      this.progress
        .find({
          projectId: new Types.ObjectId(projectId),
          source: { $in: ['manual', 'academy'] },
        })
        .lean(),
    ]);
    const worked = await this.pomodoro.minutesByTask(
      userId,
      tasks.map(({ id }) => id),
    );
    const sum = (values: number[]) => Math.round(values.reduce((total, value) => total + value, 0));
    const registered = (packageId: string | null) =>
      entries
        .filter((entry) => (entry.wbsNodeId ?? null) === packageId)
        .map((entry) => (Number(entry.completedHours) || 0) * 60);
    const minutes: Record<string, number> = {};
    for (const { id, link } of modules) {
      if (link?.taskId) minutes[id] = worked.get(link.taskId) ?? 0;
      else if (link?.packageId) {
        const own = tasks.filter((task) => task.parentWbsNodeId === link.packageId);
        minutes[id] = sum([
          ...own.map((task) => worked.get(task.id) ?? 0),
          ...registered(link.packageId),
        ]);
      }
    }
    return { minutes, looseMinutes: sum(registered(null)) };
  }

  /** Só as trilhas ligadas de verdade mudam a previsão: a que apenas aponta para o projeto fica como era. */
  private async loadsOf(
    projectIds: readonly string[],
    now: Date,
  ): Promise<ReadonlyMap<string, StudyLoad>> {
    const tracks = await this.tracks
      .find({
        projectId: { $in: [...projectIds] },
        status: { $ne: 'archived' },
        'modules.link': { $ne: null },
      })
      .select({ projectId: 1, weeklyHours: 1 })
      .lean();
    if (!tracks.length) return new Map();
    const cards = await this.cards
      .find({ trackId: { $in: tracks.map(({ _id }) => String(_id)) } })
      .select({ trackId: 1, dueAt: 1, 'srs.intervalDays': 1 })
      .lean();
    return new Map(
      tracks.map((track) => [
        String(track.projectId),
        {
          weeklyHours: track.weeklyHours ?? 0,
          reviewWeekly: weeklyReviewHours(
            cards
              .filter(({ trackId }) => trackId === String(track._id))
              .map(({ dueAt, srs }) => ({
                dueAt: new Date(dueAt),
                intervalDays: srs?.intervalDays ?? 0,
              })),
            now,
          ),
        },
      ]),
    );
  }

  private async applyNow(userId: string, project: ProjectRecord, seen?: string): Promise<void> {
    const track = await this.trackOf(userId, project.id);
    if (!track) throw new NotFoundException('Este projeto não tem trilha na Academia.');
    const { plan, units } = await this.syncOf(userId, project, track);
    if (seen !== undefined && seen !== syncFingerprint(plan)) {
      throw new ConflictException('O projeto mudou enquanto você olhava. Confira de novo o que muda.');
    }
    if (!syncCount(plan)) return;
    await this.academy.saveModules(userId, track.id, applySync(track.modules, units, plan, new Date()));
  }

  private async syncOf(
    userId: string,
    project: ProjectRecord,
    track: StudyTrackResponse | null,
  ): Promise<{ plan: SyncPlan; units: ProjectUnit[] }> {
    const [units, studied] = await Promise.all([
      this.unitsOf(project.id),
      track ? this.academy.studiedModuleIds(userId, track.id) : new Set<string>(),
    ]);
    const plan = planSync(track?.modules ?? [], units, {
      skips: track?.projectSkips,
      // estar concluído não conta: o projeto já guarda isso
      hasWork: (mod) => hasStudyWork({ ...mod, status: 'pending' }, studied),
    });
    return { plan, units };
  }

  private async unitsOf(projectId: string): Promise<ProjectUnit[]> {
    const [nodes, tasks] = await Promise.all([
      this.nodes
        .find({ projectId: { $eq: projectId } })
        .sort({ order: 1 })
        .lean(),
      this.tasks.find({ projectId }),
    ]);
    const packages = wbsPackages(
      (nodes as unknown as Record<string, unknown>[]).map((node) => ({
        id: asText(node._id),
        name: asText(node.name),
        parentId: asText(node.parentId) || null,
        estimatedHours: Number(node.estimatedHours) || 0,
      })),
    );
    return projectUnits(
      packages.map(({ id, name, estimatedHours }) => ({ id, name, hours: estimatedHours })),
      tasks.filter(isStudyTask).map((task) => ({
        id: task.id,
        name: task.name,
        hours: estimateTaskHours(task),
        concluded: task.isConcluded,
        packageId: task.parentWbsNodeId,
        deadline: task.deadline,
        createdAt: task.createdAt,
      })),
    );
  }

  /** Com mais de uma trilha no mesmo projeto, vale a que já acompanha as tarefas. */
  private async trackOf(userId: string, projectId: string): Promise<StudyTrackResponse | null> {
    const tracks = await this.academy.listByProject(userId, projectId);
    return tracks.find(isConnected) ?? tracks[0] ?? null;
  }

  private async projectOf(projectId: string): Promise<ProjectRecord> {
    const project = Types.ObjectId.isValid(projectId) ? await this.projects.findById(projectId) : null;
    if (!project) throw new NotFoundException('Projeto não encontrado.');
    return project;
  }

  private trackHours(hours?: number): number | undefined {
    return hours ? Math.max(1, Math.min(60, Math.round(hours))) : undefined;
  }
}
