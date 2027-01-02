import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AcademyFlashcardsService } from '../academy/academy-flashcards.service';
import { AcademyProjectService } from '../academy/academy-project.service';
import type { StudySummaryDepth } from '../academy/academy-study.rules';
import { MAX_TRACK_MODULES } from '../academy/academy.rules';
import { AcademyService, type StudyTrackResponse } from '../academy/academy.service';
import { ProjectRepository } from '../projects/repositories/project.repository';
import type { PaceForecast } from '../projects/services/strategy/utils/pace.util';
import { AssistantService, type NewProject } from './assistant.service';
import { pick, plain } from './names.util';

export const STUDY_LIMITS = {
  trackName: 140,
  topic: 180,
  goal: 400,
  background: 600,
  /** Por vez. */
  modules: 50,
  chapterName: 140,
  moduleTitle: 160,
  moduleSummary: 400,
  minMinutes: 15,
  maxMinutes: 360,
  objectives: 6,
  objective: 160,
  summary: 2000,
  analogy: 700,
  keyPoints: 8,
  keyPoint: 300,
  checkQuestion: 300,
  cards: 20,
  front: 300,
  back: 800,
} as const;

const DEPTHS = {
  simples: 'eli10',
  pratico: 'practical',
  aprofundado: 'deep',
} as const satisfies Record<string, StudySummaryDepth>;
export type DepthName = keyof typeof DEPTHS;
export const DEPTH_NAMES = Object.keys(DEPTHS) as [DepthName, ...DepthName[]];
const depthName = (depth: StudySummaryDepth) => DEPTH_NAMES.find((name) => DEPTHS[name] === depth);

const PACE_STATE: Record<PaceForecast['status'], string> = {
  on_track: 'no prazo',
  tight: 'apertado',
  late: 'atrasado',
  no_plan: 'sem previsão',
};
const dayOf = (iso: string | null) => iso?.slice(0, 10) ?? null;

const MODULE_STATE = {
  pending: 'por fazer',
  in_progress: 'em andamento',
  completed: 'concluído',
} as const;

export interface NewModule {
  title: string;
  summary?: string;
  minutes?: number;
  objectives?: string[];
}
export interface NewTrack {
  name: string;
  topic: string;
  goal?: string;
  weeklyHours?: number;
  project?: string;
  modules: NewModule[];
}
/** Cada capítulo vira uma tarefa do projeto e o módulo ligado a ela. */
export interface NewChapter {
  name: string;
  minutes?: number;
  /** AAAA-MM-DD. */
  day?: string;
  checklist?: string[];
}
export interface NewStudy {
  weeklyHours?: number;
  background?: string;
  chapters: NewChapter[];
}
export interface NewSummary {
  depth: DepthName;
  text: string;
  analogy: string;
  keyPoints: string[];
  checkQuestion: string;
}

type Module = StudyTrackResponse['modules'][number];

const privacyView = (privacy: StudyTrackResponse['privacy']) => ({
  usarIA: privacy.allowAi,
  mostrarBaseAtual: privacy.shareBackground,
  mostrarHistorico: privacy.shareStudyHistory,
  pesquisarNaWeb: privacy.allowWebResearch,
});

const moduleDto = ({ title, summary, minutes, objectives }: NewModule) => ({
  title,
  summary,
  estimatedMinutes: minutes,
  objectives,
});

/**
 * O estudo pelo Claude (Fase 18, item 25, ADR-040): ele escreve os módulos, os resumos e os cartões, e a revisão é na
 * Academia. A trilha com a IA desligada não existe para ele, e a base e o histórico só saem se a trilha deixar.
 */
@Injectable()
export class StudyAssistantService {
  private readonly logger = new Logger(StudyAssistantService.name);

  constructor(
    private readonly academy: AcademyService,
    private readonly studyProjects: AcademyProjectService,
    private readonly assistant: AssistantService,
    private readonly flashcards: AcademyFlashcardsService,
    private readonly projects: ProjectRepository,
  ) {}

  async list(userId: string) {
    const [tracks, names] = await Promise.all([this.open(userId), this.projectNames()]);
    return tracks.map((track) => ({
      ...this.trackView(track, names),
      modulos: track.modules.length,
    }));
  }

  /** A trilha de cada projeto, para a lista de projetos. Com mais de uma, vale a que acompanha as tarefas. */
  async byProject(userId: string): Promise<Map<string, object>> {
    const found = new Map<string, StudyTrackResponse>();
    for (const track of await this.open(userId)) {
      if (!track.projectId) continue;
      const known = found.get(track.projectId);
      if (!known || (!this.follows(known) && this.follows(track))) found.set(track.projectId, track);
    }
    return new Map(
      [...found].map(([id, track]) => [
        id,
        { id: track.id, nome: track.title, modulos: track.modules.length },
      ]),
    );
  }

  /** As anotações do módulo são notas: só vão se a chave puder ler notas. */
  async read(userId: string, trackId: string, moduleId: string | undefined, readNotes: boolean) {
    const track = await this.trackById(userId, trackId);
    const [cards, names] = await Promise.all([
      this.flashcards.listCards(userId, track.id),
      this.projectNames(),
    ]);
    const cardsOf = (mod: Module) => cards.filter((card) => card.moduleId === mod.id);
    const view = (mod: Module) => ({
      id: mod.id,
      titulo: mod.title,
      resumo: mod.summary,
      objetivos: mod.objectives,
      minutos: mod.estimatedMinutes,
      ...(mod.link?.taskId ? { tarefa: mod.link.taskId } : {}),
      ...(track.privacy.shareStudyHistory ? { situacao: MODULE_STATE[mod.status] } : {}),
    });
    if (!moduleId) {
      return {
        ...this.trackView(track, names),
        ...(await this.projectView(userId, track)),
        modulos: track.modules.map((mod) => ({
          ...view(mod),
          resumos: mod.summaries.length,
          flashcards: cardsOf(mod).length,
          ...(readNotes ? { temAnotacoes: Boolean(mod.quickNotes?.trim()) } : {}),
        })),
      };
    }
    const mod = this.moduleOf(track, moduleId);
    const own = cardsOf(mod);
    const shown = await this.flashcards.sharedCards(userId, own, readNotes);
    return {
      trilha: track.title,
      ...view(mod),
      resumos: mod.summaries.map(({ depth, summary, analogy, keyPoints, checkQuestion }) => ({
        nivel: depthName(depth),
        texto: summary,
        analogia: analogy,
        pontos: keyPoints,
        pergunta: checkQuestion,
      })),
      flashcards: shown.map(({ id, front, back }) => ({ id, frente: front, verso: back })),
      ...(shown.length < own.length ? { flashcardsDeNotasNaoMostrados: own.length - shown.length } : {}),
      ...(readNotes ? { anotacoes: mod.quickNotes ?? '' } : {}),
    };
  }

  async createTrack(userId: string, { name, topic, goal, weeklyHours, project, modules }: NewTrack) {
    const same = (await this.open(userId)).find((track) => plain(track.title) === plain(name));
    if (same) throw new BadRequestException(`Já existe uma trilha chamada "${same.title}".`);
    const home = project ? pick(await this.projects.find(), project, 'projeto') : null;
    const created = await this.academy.create(userId, {
      title: name,
      topic,
      goal,
      weeklyHours,
      projectId: home?.id ?? null,
    });
    if (modules.length) await this.academy.addModules(userId, created.id, modules.map(moduleDto));
    return { criada: await this.read(userId, created.id, undefined, false) };
  }

  /**
   * O projeto de estudo inteiro (item 31): o projeto, uma tarefa por capítulo e a trilha ligada a elas. O que dá para
   * recusar é recusado antes de criar; se algo falha depois, a resposta diz até onde foi, em vez de parecer que nada foi feito.
   */
  async createStudyProject(userId: string, project: NewProject, study: NewStudy) {
    const same = (await this.open(userId)).find((track) => plain(track.title) === plain(project.name));
    if (same) throw new BadRequestException(`Já existe uma trilha chamada "${same.title}".`);
    this.assistant.checkDays(study.chapters.map(({ day }) => day));
    const created = await this.assistant.createProject(userId, project);
    let tasks = 0;
    try {
      // uma por vez: a ordem de criação é a ordem dos capítulos
      for (const chapter of study.chapters) {
        await this.assistant.createTask(userId, { ...chapter, project: created.criado });
        tasks += 1;
      }
      const { track, privacy } = await this.studyProjects.start(userId, created.id, {
        weeklyHours: study.weeklyHours,
        currentBackground: study.background,
      });
      return {
        ...created,
        tarefas: tasks,
        trilha: track && (await this.read(userId, track.id, undefined, false)),
        privacidade: privacyView(privacy),
      };
    } catch (error) {
      if (!(error instanceof HttpException)) this.logger.error('Projeto de estudo incompleto', error);
      return {
        ...created,
        tarefas: tasks,
        trilha: null,
        aviso:
          `O projeto foi criado, com ${tasks} de ${study.chapters.length} tarefas, mas a trilha não. ` +
          'Não crie o projeto de novo: a pessoa pode criar a trilha na Visão Geral dele, no app.',
      };
    }
  }

  /**
   * O estudo num projeto que já existe: o capítulo com o nome de uma tarefa do projeto fica com ela, os outros viram
   * tarefa, e só os capítulos viram módulo. Se algo falha no meio, chamar de novo continua de onde parou, sem repetir.
   */
  async connectStudy(userId: string, projectName: string, study: NewStudy) {
    const { project, tasks } = await this.assistant.projectWithTasks(projectName);
    if (project.kind === 'routine') {
      throw new BadRequestException(
        'O Cotidiano guarda as tarefas avulsas e não vira projeto de estudo.',
      );
    }
    const names = study.chapters.map(({ name }) => plain(name));
    const twice = study.chapters.find(({ name }, index) => names.indexOf(plain(name)) !== index);
    if (twice) throw new BadRequestException(`O capítulo "${twice.name}" está repetido.`);
    this.assistant.checkDays(study.chapters.map(({ day }) => day));
    const before = await this.studyProjects.view(userId, project.id);
    if (before.track && (before.track.totalModules || !before.privacy.allowAi)) {
      throw new BadRequestException(
        'Este projeto já tem uma trilha. Crie as tarefas dos capítulos novos: a pessoa as leva para a trilha no app.',
      );
    }

    const known = new Set(tasks.map(({ name }) => plain(name)));
    const missing = study.chapters.filter(({ name }) => !known.has(plain(name)));
    let made = 0;
    try {
      // uma por vez: a ordem de criação é a ordem dos capítulos
      for (const chapter of missing) {
        await this.assistant.createTask(userId, { ...chapter, project: project.name });
        made += 1;
      }
      const now = await this.assistant.projectWithTasks(project.name);
      const isChapter = ({ name }: { name: string }) => names.includes(plain(name));
      const { track, privacy } = await this.studyProjects.start(
        userId,
        project.id,
        { weeklyHours: study.weeklyHours, currentBackground: study.background },
        now.tasks.filter(isChapter).map(({ id }) => id),
      );
      return {
        projeto: project.name,
        tarefasCriadas: made,
        tarefasAproveitadas: study.chapters.length - missing.length,
        tarefasForaDaTrilha: now.tasks.filter((task) => !isChapter(task)).map(({ name }) => name),
        trilha: track && (await this.read(userId, track.id, undefined, false)),
        privacidade: privacyView(privacy),
      };
    } catch (error) {
      if (!(error instanceof HttpException)) this.logger.error('Estudo ligado pela metade', error);
      return {
        projeto: project.name,
        tarefasCriadas: made,
        trilha: null,
        aviso:
          `Foram criadas ${made} de ${missing.length} tarefas, e a trilha não ficou pronta. ` +
          'Chame de novo com os mesmos capítulos: o que já foi criado é aproveitado.',
      };
    }
  }

  async addModules(userId: string, trackId: string, modules: NewModule[]) {
    const track = await this.trackById(userId, trackId);
    const free = MAX_TRACK_MODULES - track.modules.length;
    if (modules.length > free) {
      throw new BadRequestException(`Cabem mais ${Math.max(0, free)} módulos nesta trilha.`);
    }
    await this.academy.addModules(userId, track.id, modules.map(moduleDto));
    return this.read(userId, track.id, undefined, false);
  }

  async updateModule(userId: string, trackId: string, moduleId: string, changes: Partial<NewModule>) {
    const track = await this.trackById(userId, trackId);
    const { title, summary, minutes, objectives } = changes;
    const patch = {
      ...(title !== undefined ? { title } : {}),
      ...(summary !== undefined ? { summary } : {}),
      ...(minutes !== undefined ? { estimatedMinutes: minutes } : {}),
      ...(objectives !== undefined ? { objectives } : {}),
    };
    if (!Object.keys(patch).length) throw new BadRequestException('Diga o que mudar.');
    await this.academy.updateModule(userId, track.id, moduleId, patch);
    return { mudado: await this.read(userId, track.id, moduleId, false) };
  }

  async saveSummary(userId: string, trackId: string, moduleId: string, summary: NewSummary) {
    const track = await this.trackById(userId, trackId);
    const { title } = this.moduleOf(track, moduleId);
    await this.academy.upsertModuleSummary(userId, track.id, moduleId, {
      depth: DEPTHS[summary.depth],
      summary: summary.text,
      analogy: summary.analogy,
      keyPoints: summary.keyPoints,
      checkQuestion: summary.checkQuestion,
      source: 'ai',
    });
    return { guardado: title, nivel: summary.depth };
  }

  async createCards(
    userId: string,
    trackId: string,
    moduleId: string | undefined,
    cards: { front: string; back: string }[],
  ) {
    const track = await this.trackById(userId, trackId);
    const added = await this.flashcards.addCards(userId, track.id, moduleId ?? null, cards);
    return {
      trilha: track.title,
      criados: added.cards.map(({ id, front }) => ({ id, frente: front })),
      repetidos: added.skipped,
    };
  }

  /** O andamento da revisão continua o mesmo: corrigir um cartão não o faz voltar ao começo. */
  async updateCard(
    userId: string,
    trackId: string,
    cardId: string,
    changes: { front?: string; back?: string },
  ) {
    const track = await this.trackById(userId, trackId);
    if (changes.front === undefined && changes.back === undefined) {
      throw new BadRequestException('Diga o que mudar.');
    }
    const { id, front, back } = await this.flashcards.updateCard(userId, track.id, cardId, changes);
    return { mudado: { id, frente: front, verso: back } };
  }

  private follows(track: StudyTrackResponse): boolean {
    return track.modules.some((mod) => mod.link);
  }

  /** Prazo e previsão do projeto ligado, e o que o plano dele tem e a trilha ainda não. */
  private async projectView(userId: string, track: StudyTrackResponse) {
    if (!track.projectId) return {};
    const { project, connected, forecast, pending } = await this.studyProjects.trackView(
      userId,
      track.id,
    );
    if (!project) return {};
    return {
      doProjeto: {
        prazo: dayOf(forecast?.deadline ?? null),
        terminaEm: dayOf(forecast?.finishAtActualPace ?? forecast?.finishAtPlannedPace ?? null),
        situacao: PACE_STATE[forecast?.status ?? 'no_plan'],
        modulosAcompanhamTarefas: connected,
        mudancasForaDaTrilha: pending,
      },
    };
  }

  private async open(userId: string): Promise<StudyTrackResponse[]> {
    return (await this.academy.list(userId)).filter(({ privacy }) => privacy.allowAi);
  }

  private async trackById(userId: string, trackId: string): Promise<StudyTrackResponse> {
    const track = (await this.open(userId)).find(({ id }) => id === trackId);
    if (!track) throw new NotFoundException('Trilha de estudo não encontrada.');
    return track;
  }

  private moduleOf(track: StudyTrackResponse, moduleId: string): Module {
    const mod = track.modules.find(({ id }) => id === moduleId);
    if (!mod) throw new NotFoundException('Módulo não encontrado na trilha.');
    return mod;
  }

  private trackView(track: StudyTrackResponse, names: Map<string, string>) {
    return {
      id: track.id,
      nome: track.title,
      tema: track.topic,
      objetivo: track.goal,
      projeto: names.get(track.projectId ?? '') ?? null,
      horasPorSemana: track.weeklyHours,
    };
  }

  private async projectNames(): Promise<Map<string, string>> {
    return new Map((await this.projects.find()).map(({ id, name }) => [id, name]));
  }
}
