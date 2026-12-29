import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { sanitizeAiText } from '../ai/guardrails/sanitize-output';
import { generateValidated } from '../ai/guardrails/validated-generation';
import { buildPrompt } from '../ai/registry/prompt-registry';
import { GeminiExecutorService } from '../ai/services/core/gemini-executor.service';
import { GeminiService } from '../ai/services/core/gemini.service';
import type { AskTutorDto } from './academy.dto';
import { sanitizeContextForAi } from './academy.rules';
import { AcademyService, type StudyTrackResponse } from './academy.service';
import {
  buildFallbackSummary,
  buildFallbackTutorReply,
  normalizeSafeUrl,
  type StudySummaryData,
  type StudySummaryDepth,
} from './academy-study.rules';
import { StudyTutorMessage, type StudyTutorMessageDocument } from './study-tutor-message.schema';

export interface TutorMessageResponse {
  id: string;
  trackId: string;
  moduleId: string | null;
  role: 'user' | 'tutor';
  content: string;
  basis: string[];
  followUpSuggestions: string[];
  links: { title: string; url: string }[];
  usedWeb: boolean;
  usedAi: boolean;
  createdAt?: Date;
}

export interface GenerateSummaryResult {
  track: StudyTrackResponse;
  summary: StudySummaryData;
  usedAi: boolean;
  fallbackReason?: string;
}

export interface AskTutorResult {
  userMessage: TutorMessageResponse;
  tutorMessage: TutorMessageResponse;
}

const MAX_HISTORY_TURNS = 10;

@Injectable()
export class AcademyTutorService {
  private readonly logger = new Logger(AcademyTutorService.name);

  constructor(
    @InjectModel(StudyTutorMessage.name)
    private readonly messages: Model<StudyTutorMessageDocument>,
    private readonly academy: AcademyService,
    private readonly gemini: GeminiService,
    private readonly executor: GeminiExecutorService,
  ) {}

  private toMessageResponse(doc: StudyTutorMessageDocument): TutorMessageResponse {
    const plain = doc.toObject<StudyTutorMessage & { _id: Types.ObjectId }>();
    return {
      id: String(plain._id),
      trackId: plain.trackId,
      moduleId: plain.moduleId ?? null,
      role: plain.role,
      content: plain.content,
      basis: plain.basis ?? [],
      followUpSuggestions: plain.followUpSuggestions ?? [],
      links: plain.links ?? [],
      usedWeb: Boolean(plain.usedWeb),
      usedAi: Boolean(plain.usedAi),
      createdAt: plain.createdAt,
    };
  }

  /** Item 6: gera resumo executivo + analogia sob demanda (ELI10, Prático ou Aprofundado). */
  async generateModuleSummary(
    userId: string,
    trackId: string,
    moduleId: string,
    depth: StudySummaryDepth,
  ): Promise<GenerateSummaryResult> {
    const track = await this.academy.getById(userId, trackId);
    const mod = track.modules.find((item) => item.id === moduleId);
    if (!mod) throw new NotFoundException('Módulo não encontrado na trilha.');

    if (!track.privacy.allowAi) {
      return this.saveFallbackSummary(
        userId,
        trackId,
        moduleId,
        track,
        mod,
        depth,
        'IA desligada nas configurações de privacidade desta trilha.',
      );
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
      const prompt = buildPrompt('academy.summary', {
        topic: safeCtx.topic,
        goal: safeCtx.goal,
        background: safeCtx.background,
        moduleTitle: mod.title,
        moduleSummary: mod.summary,
        objectives: mod.objectives,
        tone: safeCtx.tone,
        complexity: safeCtx.complexity,
        depth,
      });

      const generated = await generateValidated(this.gemini, 'academy.summary', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 1600,
        temperature: 0.45,
      });

      const { track: updated, summary } = await this.academy.upsertModuleSummary(
        userId,
        trackId,
        moduleId,
        {
          depth,
          summary: generated.summary,
          analogy: generated.analogy,
          keyPoints: generated.keyPoints,
          checkQuestion: generated.checkQuestion,
          source: 'ai',
        },
      );
      return { track: updated, summary, usedAi: true };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'IA indisponível';
      this.logger.warn(`[academy] Fallback local no resumo (${depth}) de ${moduleId}: ${reason}`);
      return this.saveFallbackSummary(
        userId,
        trackId,
        moduleId,
        track,
        mod,
        depth,
        'Resumo gerado no modo local (IA indisponível ou fora do teto diário).',
      );
    }
  }

  private async saveFallbackSummary(
    userId: string,
    trackId: string,
    moduleId: string,
    track: StudyTrackResponse,
    mod: StudyTrackResponse['modules'][number],
    depth: StudySummaryDepth,
    fallbackReason: string,
  ): Promise<GenerateSummaryResult> {
    const fallback = buildFallbackSummary({
      topic: track.topic,
      moduleTitle: mod.title,
      moduleSummary: mod.summary,
      objectives: mod.objectives,
      depth,
    });
    const { track: updated, summary } = await this.academy.upsertModuleSummary(
      userId,
      trackId,
      moduleId,
      fallback,
    );
    return { track: updated, summary, usedAi: false, fallbackReason };
  }

  /** Item 10: lista o histórico contínuo de conversa com o tutor da trilha. */
  async listMessages(
    userId: string,
    trackId: string,
    moduleId?: string,
  ): Promise<TutorMessageResponse[]> {
    const track = await this.academy.getById(userId, trackId);
    const trimmedModuleId = typeof moduleId === 'string' ? moduleId.trim() : '';
    const matchedModule = trimmedModuleId
      ? track.modules.find((mod) => mod.id === trimmedModuleId)
      : undefined;
    if (trimmedModuleId && !matchedModule) return [];
    const filter = matchedModule
      ? { userId, trackId: { $eq: track.id }, moduleId: { $eq: matchedModule.id } }
      : { userId, trackId: { $eq: track.id } };
    const docs = await this.messages.find(filter).sort({ createdAt: 1 }).limit(80);
    return docs.map((doc) => this.toMessageResponse(doc));
  }

  async clearMessages(userId: string, trackId: string): Promise<{ cleared: true }> {
    const track = await this.academy.getById(userId, trackId);
    await this.messages.deleteMany({ userId, trackId: { $eq: track.id } });
    return { cleared: true };
  }

  /** Item 10: envia pergunta ao tutor da trilha (com opção de busca na web se autorizada). */
  async askTutor(userId: string, trackId: string, dto: AskTutorDto): Promise<AskTutorResult> {
    const track = await this.academy.getById(userId, trackId);
    const activeModule = dto.moduleId
      ? (track.modules.find((mod) => mod.id === dto.moduleId) ?? null)
      : null;

    if (dto.moduleId && !activeModule) {
      throw new NotFoundException('Módulo selecionado para a conversa não encontrado.');
    }

    if (dto.useWeb && (!track.privacy.allowAi || !track.privacy.allowWebResearch)) {
      throw new BadRequestException(
        'Para pesquisar na web no chat, ative "Usar IA" e "Permitir pesquisa na web" em Tutor e privacidade.',
      );
    }

    const recentDocs = await this.messages
      .find({ userId, trackId: { $eq: track.id } })
      .sort({ createdAt: -1 })
      .limit(MAX_HISTORY_TURNS);
    const historyLines = recentDocs
      .reverse()
      .map((msg) => `${msg.role === 'user' ? 'Estudante' : track.tutor.name}: ${msg.content}`);

    const userDoc = await this.messages.create({
      userId,
      trackId,
      moduleId: activeModule?.id ?? null,
      role: 'user',
      content: dto.question.trim(),
      basis: [],
      followUpSuggestions: [],
      links: [],
      usedWeb: Boolean(dto.useWeb),
      usedAi: false,
    });

    const reply = await this.buildTutorReply(track, activeModule, historyLines, dto);
    const tutorDoc = await this.messages.create({
      userId,
      trackId,
      moduleId: activeModule?.id ?? null,
      role: 'tutor',
      content: reply.content,
      basis: reply.basis,
      followUpSuggestions: reply.followUpSuggestions,
      links: reply.links,
      usedWeb: reply.usedWeb,
      usedAi: reply.usedAi,
    });

    return {
      userMessage: this.toMessageResponse(userDoc),
      tutorMessage: this.toMessageResponse(tutorDoc),
    };
  }

  private async buildTutorReply(
    track: StudyTrackResponse,
    activeModule: StudyTrackResponse['modules'][number] | null,
    historyLines: string[],
    dto: AskTutorDto,
  ): Promise<{
    content: string;
    basis: string[];
    followUpSuggestions: string[];
    links: { title: string; url: string }[];
    usedWeb: boolean;
    usedAi: boolean;
  }> {
    if (!track.privacy.allowAi) {
      const local = buildFallbackTutorReply({
        tutorName: track.tutor.name,
        tone: track.tutor.tone,
        topic: track.topic,
        moduleTitle: activeModule?.title,
        question: dto.question,
      });
      return {
        content: local.answer,
        basis: ['trilha'],
        followUpSuggestions: local.followUpSuggestions,
        links: [],
        usedWeb: false,
        usedAi: false,
      };
    }

    const completedTitles = track.modules
      .filter((mod) => mod.status === 'completed')
      .map((mod) => mod.title);
    const safeCtx = sanitizeContextForAi({
      topic: track.topic,
      goal: track.goal,
      currentBackground: track.currentBackground,
      weeklyHours: track.weeklyHours,
      tutor: track.tutor,
      privacy: track.privacy,
      completedModuleTitles: completedTitles,
    });

    const promptInput = {
      tutorName: track.tutor.name,
      tone: safeCtx.tone,
      complexity: safeCtx.complexity,
      topic: safeCtx.topic,
      goal: safeCtx.goal,
      background: safeCtx.background,
      completedHistory: safeCtx.completedHistory,
      activeModule: activeModule
        ? {
            title: activeModule.title,
            summary: activeModule.summary,
            objectives: activeModule.objectives,
          }
        : null,
      researchExcerpt: track.deepResearch?.report || undefined,
      history: historyLines,
      question: dto.question.trim(),
    };

    try {
      if (dto.useWeb) {
        const webPrompt = buildPrompt('academy.tutor-chat-web', promptInput);
        const found = await this.executor.searchGrounded(webPrompt, {
          promptId: 'academy.tutor-chat-web',
          maxOutputTokens: 2400,
        });
        const cleanText = sanitizeAiText(found.text).trim();
        if (!cleanText) throw new Error('Resposta web vazia');
        const links = found.sources
          .map((src) => {
            const safeUrl = normalizeSafeUrl(src.url);
            return safeUrl
              ? {
                  title: (sanitizeAiText(src.title || safeUrl).trim() || safeUrl).slice(0, 180),
                  url: safeUrl,
                }
              : null;
          })
          .filter((item): item is { title: string; url: string } => item !== null)
          .slice(0, 8);
        return {
          content: cleanText,
          basis: ['web', 'trilha'],
          followUpSuggestions: [],
          links,
          usedWeb: true,
          usedAi: true,
        };
      }

      const chatPrompt = buildPrompt('academy.tutor-chat', promptInput);
      const output = await generateValidated(this.gemini, 'academy.tutor-chat', chatPrompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 1800,
        temperature: 0.5,
      });
      return {
        content: output.answer.trim(),
        basis: output.basis,
        followUpSuggestions: output.followUpSuggestions,
        links: [],
        usedWeb: false,
        usedAi: true,
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'IA indisponível';
      this.logger.warn(`[academy] Fallback local no chat da trilha ${track.id}: ${reason}`);
      const local = buildFallbackTutorReply({
        tutorName: track.tutor.name,
        tone: track.tutor.tone,
        topic: track.topic,
        moduleTitle: activeModule?.title,
        question: dto.question,
      });
      return {
        content: local.answer,
        basis: ['trilha'],
        followUpSuggestions: local.followUpSuggestions,
        links: [],
        usedWeb: false,
        usedAi: false,
      };
    }
  }
}
