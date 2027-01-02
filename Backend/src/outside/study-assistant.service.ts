import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AcademyFlashcardsService } from '../academy/academy-flashcards.service';
import type { StudySummaryDepth } from '../academy/academy-study.rules';
import { MAX_TRACK_MODULES } from '../academy/academy.rules';
import { AcademyService, type StudyTrackResponse } from '../academy/academy.service';
import { ProjectRepository } from '../projects/repositories/project.repository';
import { pick, plain } from './names.util';

export const STUDY_LIMITS = {
  trackName: 140,
  topic: 180,
  goal: 400,
  /** Por vez. */
  modules: 50,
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
export interface NewSummary {
  depth: DepthName;
  text: string;
  analogy: string;
  keyPoints: string[];
  checkQuestion: string;
}

type Module = StudyTrackResponse['modules'][number];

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
  constructor(
    private readonly academy: AcademyService,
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
      ...(track.privacy.shareStudyHistory ? { situacao: MODULE_STATE[mod.status] } : {}),
    });
    if (!moduleId) {
      return {
        ...this.trackView(track, names),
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
