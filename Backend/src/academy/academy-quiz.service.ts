import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type Model, type Types } from 'mongoose';
import { sanitizeAiText } from '../ai/guardrails/sanitize-output';
import { generateValidated } from '../ai/guardrails/validated-generation';
import { buildPrompt } from '../ai/registry/prompt-registry';
import { GeminiService } from '../ai/services/core/gemini.service';
import type { GenerateQuizDto, SubmitQuizDto } from './academy-practice.dto';
import {
  buildFallbackQuiz,
  computeQuizScore,
  gradeObjective,
  normalizeQuizQuestions,
  toClientQuestion,
  type ClientQuizQuestion,
  type QuizQuestion,
  type QuizResultItem,
  type QuizStatus,
} from './academy-practice.rules';
import { sanitizeContextForAi } from './academy.rules';
import { AcademyService, type StudyTrackResponse } from './academy.service';
import { StudyQuiz, type StudyQuizDocument } from './study-quiz.schema';

export interface QuizAnswerResponse {
  questionId: string;
  choiceIndex: number | null;
  text: string;
}

export interface StudyQuizResponse {
  id: string;
  trackId: string;
  moduleId: string;
  moduleTitle: string;
  source: 'ai' | 'rule';
  status: QuizStatus;
  includeCode: boolean;
  questions: ClientQuizQuestion[];
  answers: QuizAnswerResponse[];
  results: QuizResultItem[];
  scorePercent: number | null;
  gradedAt: Date | null;
  createdAt?: Date;
}

export interface GenerateQuizResult {
  quiz: StudyQuizResponse;
  usedAi: boolean;
  fallbackReason?: string;
}

export interface SubmitQuizResult {
  quiz: StudyQuizResponse;
  usedAi: boolean;
}

const SELF_CHECK_COMMENT = 'Compare com a resposta-modelo abaixo.';

function collectKeyPoints(mod: StudyTrackResponse['modules'][number]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const summary of mod.summaries) {
    for (const kp of summary.keyPoints) {
      const clean = kp.trim();
      if (!clean || seen.has(clean.toLowerCase())) continue;
      seen.add(clean.toLowerCase());
      out.push(clean);
      if (out.length >= 10) return out;
    }
  }
  return out;
}

function objectiveComment(question: QuizQuestion, verdict: 'correct' | 'incorrect'): string {
  const explanation = question.explanation.trim();
  if (verdict === 'correct') {
    return explanation ? `Correto! ${explanation}` : 'Resposta correta.';
  }
  return explanation ? `Incorreto. ${explanation}` : 'Resposta incorreta. Revise a explicação.';
}

@Injectable()
export class AcademyQuizService {
  private readonly logger = new Logger(AcademyQuizService.name);

  constructor(
    @InjectModel(StudyQuiz.name)
    private readonly quizzes: Model<StudyQuizDocument>,
    private readonly academy: AcademyService,
    private readonly gemini: GeminiService,
  ) {}

  private toClient(doc: StudyQuizDocument): StudyQuizResponse {
    const plain = doc.toObject<StudyQuiz & { _id: Types.ObjectId }>();
    const reveal = plain.status === 'graded';
    return {
      id: String(plain._id),
      trackId: plain.trackId,
      moduleId: plain.moduleId,
      moduleTitle: plain.moduleTitle,
      source: plain.source,
      status: plain.status,
      includeCode: Boolean(plain.includeCode),
      questions: (plain.questions ?? []).map((q) => toClientQuestion(q, reveal)),
      answers: reveal ? (plain.answers ?? []) : [],
      results: reveal ? (plain.results ?? []) : [],
      scorePercent: plain.scorePercent ?? null,
      gradedAt: plain.gradedAt ? new Date(plain.gradedAt) : null,
      createdAt: plain.createdAt,
    };
  }

  private async findOwnedQuiz(
    userId: string,
    trackId: string,
    quizId: string,
  ): Promise<StudyQuizDocument> {
    if (!isValidObjectId(quizId)) {
      throw new NotFoundException('Quiz não encontrado.');
    }
    const track = await this.academy.getById(userId, trackId);
    const doc = await this.quizzes.findOne({
      _id: { $eq: quizId },
      userId,
      trackId: { $eq: track.id },
    });
    if (!doc) throw new NotFoundException('Quiz não encontrado.');
    return doc;
  }

  async listQuizzes(userId: string, trackId: string): Promise<StudyQuizResponse[]> {
    const track = await this.academy.getById(userId, trackId);
    const docs = await this.quizzes
      .find({ userId, trackId: { $eq: track.id } })
      .sort({ createdAt: -1 })
      .limit(20);
    return docs.map((doc) => this.toClient(doc));
  }

  async getQuiz(userId: string, trackId: string, quizId: string): Promise<StudyQuizResponse> {
    const doc = await this.findOwnedQuiz(userId, trackId, quizId);
    return this.toClient(doc);
  }

  async removeQuiz(
    userId: string,
    trackId: string,
    quizId: string,
  ): Promise<{ deleted: true; id: string }> {
    const doc = await this.findOwnedQuiz(userId, trackId, quizId);
    await doc.deleteOne();
    return { deleted: true, id: quizId };
  }

  async clearTrack(userId: string, trackId: string): Promise<{ cleared: true }> {
    const track = await this.academy.getById(userId, trackId);
    await this.quizzes.deleteMany({ userId, trackId: { $eq: track.id } });
    return { cleared: true };
  }

  private async buildQuestions(
    track: StudyTrackResponse,
    mod: StudyTrackResponse['modules'][number],
    count: number,
    includeCode: boolean,
  ): Promise<{ questions: QuizQuestion[]; source: 'ai' | 'rule'; usedAi: boolean; reason?: string }> {
    const fallback = (reason: string) => ({
      questions: buildFallbackQuiz({
        moduleTitle: mod.title,
        moduleSummary: mod.summary,
        objectives: mod.objectives,
        summaries: mod.summaries,
        count,
      }),
      source: 'rule' as const,
      usedAi: false,
      reason,
    });

    if (!track.privacy.allowAi) {
      return fallback('IA desligada: quiz gerado no modo local (autoavaliação).');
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
      const prompt = buildPrompt('academy.quiz', {
        topic: safeCtx.topic,
        complexity: safeCtx.complexity,
        moduleTitle: mod.title,
        moduleSummary: mod.summary,
        objectives: mod.objectives,
        keyPoints: collectKeyPoints(mod),
        count,
        includeCode,
      });
      const generated = await generateValidated(this.gemini, 'academy.quiz', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 3000,
        temperature: 0.5,
      });
      const normalized = normalizeQuizQuestions(generated.questions, includeCode);
      if (!normalized.length) {
        return fallback('A IA não devolveu questões válidas; criamos um quiz local.');
      }
      return { questions: normalized, source: 'ai', usedAi: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'IA indisponível';
      this.logger.warn(`[academy] Fallback local no quiz de ${mod.id}: ${msg}`);
      return fallback('Quiz gerado no modo local (IA indisponível ou fora do teto diário).');
    }
  }

  async generateQuiz(
    userId: string,
    trackId: string,
    dto: GenerateQuizDto,
  ): Promise<GenerateQuizResult> {
    const track = await this.academy.getById(userId, trackId);
    const mod = track.modules.find((item) => item.id === dto.moduleId);
    if (!mod) throw new NotFoundException('Módulo não encontrado na trilha.');

    const count = Math.max(3, Math.min(8, Math.round(dto.count ?? 5)));
    const includeCode = Boolean(dto.includeCode);
    const built = await this.buildQuestions(track, mod, count, includeCode);

    const doc = await this.quizzes.create({
      userId,
      trackId: track.id,
      moduleId: mod.id,
      moduleTitle: mod.title.slice(0, 160),
      source: built.source,
      status: 'open',
      includeCode,
      questions: built.questions,
      answers: [],
      results: [],
      scorePercent: null,
      gradedAt: null,
    });

    return {
      quiz: this.toClient(doc),
      usedAi: built.usedAi,
      ...(built.reason ? { fallbackReason: built.reason } : {}),
    };
  }

  private async gradeOpenQuestions(
    track: StudyTrackResponse,
    openItems: { question: QuizQuestion; studentAnswer: string }[],
  ): Promise<{ byId: Map<string, QuizResultItem>; usedAi: boolean }> {
    const byId = new Map<string, QuizResultItem>();
    if (!openItems.length || !track.privacy.allowAi) {
      for (const item of openItems) {
        byId.set(item.question.id, {
          questionId: item.question.id,
          verdict: 'self-check',
          scorePercent: null,
          comment: SELF_CHECK_COMMENT,
        });
      }
      return { byId, usedAi: false };
    }

    try {
      const prompt = buildPrompt('academy.quiz-grade', {
        topic: track.topic,
        tone: track.tutor.tone,
        items: openItems.map((item) => ({
          questionId: item.question.id,
          prompt: item.question.prompt,
          modelAnswer: item.question.modelAnswer,
          studentAnswer: item.studentAnswer,
        })),
      });
      const graded = await generateValidated(this.gemini, 'academy.quiz-grade', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 2400,
        temperature: 0.2,
      });
      for (const res of graded.results) {
        byId.set(res.questionId, {
          questionId: res.questionId,
          verdict: res.verdict,
          scorePercent: Math.max(0, Math.min(100, Math.round(res.scorePercent))),
          comment: (sanitizeAiText(res.comment).trim() || SELF_CHECK_COMMENT).slice(0, 600),
        });
      }
      for (const item of openItems) {
        if (!byId.has(item.question.id)) {
          byId.set(item.question.id, {
            questionId: item.question.id,
            verdict: 'self-check',
            scorePercent: null,
            comment: SELF_CHECK_COMMENT,
          });
        }
      }
      return { byId, usedAi: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'IA indisponível';
      this.logger.warn(`[academy] Autoavaliação no quiz da trilha ${track.id}: ${msg}`);
      for (const item of openItems) {
        byId.set(item.question.id, {
          questionId: item.question.id,
          verdict: 'self-check',
          scorePercent: null,
          comment: SELF_CHECK_COMMENT,
        });
      }
      return { byId, usedAi: false };
    }
  }

  async submitQuiz(
    userId: string,
    trackId: string,
    quizId: string,
    dto: SubmitQuizDto,
    now = new Date(),
  ): Promise<SubmitQuizResult> {
    const doc = await this.findOwnedQuiz(userId, trackId, quizId);
    if (doc.status === 'graded') {
      throw new BadRequestException('Este quiz já foi corrigido.');
    }

    const track = await this.academy.getById(userId, trackId);
    const answerById = new Map(dto.answers.map((ans) => [ans.questionId, ans]));
    const normalizedAnswers: QuizAnswerResponse[] = [];
    const results: QuizResultItem[] = [];
    const openToGrade: { question: QuizQuestion; studentAnswer: string }[] = [];

    for (const question of doc.questions) {
      const raw = answerById.get(question.id);
      const choiceIndex = typeof raw?.choiceIndex === 'number' ? raw.choiceIndex : null;
      const text = (raw?.text ?? '').trim().slice(0, 4000);
      normalizedAnswers.push({ questionId: question.id, choiceIndex, text });

      if (question.kind === 'multiple-choice') {
        const graded = gradeObjective(question, choiceIndex);
        results.push({
          questionId: question.id,
          verdict: graded.verdict,
          scorePercent: graded.scorePercent,
          comment: objectiveComment(question, graded.verdict).slice(0, 600),
        });
      } else if (!text) {
        results.push({
          questionId: question.id,
          verdict: 'incorrect',
          scorePercent: 0,
          comment: 'Sem resposta enviada.',
        });
      } else {
        openToGrade.push({ question, studentAnswer: text });
      }
    }

    const openResult = await this.gradeOpenQuestions(track, openToGrade);
    for (const item of openToGrade) {
      const found = openResult.byId.get(item.question.id);
      if (found) results.push(found);
    }

    doc.answers = normalizedAnswers;
    doc.results = results;
    doc.scorePercent = computeQuizScore(results);
    doc.status = 'graded';
    doc.gradedAt = new Date(now.getTime());
    doc.markModified('answers');
    doc.markModified('results');
    await doc.save();

    return { quiz: this.toClient(doc), usedAi: openResult.usedAi };
  }
}
