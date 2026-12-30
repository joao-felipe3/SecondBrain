import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { sanitizeAiText } from '../ai/guardrails/sanitize-output';
import { generateValidated } from '../ai/guardrails/validated-generation';
import { buildPrompt } from '../ai/registry/prompt-registry';
import { GeminiService } from '../ai/services/core/gemini.service';
import { SkillTreeService, type SkillTreeSnapshot } from '../gamification/services/skill-tree.service';
import {
  buildFallbackProficiencyAssessment,
  computeTrackMastery,
  renderTrackMarkdown,
  slugifyFilename,
  type MasteryChatInput,
  type MasteryFlashcardInput,
  type MasteryQuizInput,
  type MasterySessionInput,
  type ProficiencyAssessment,
  type TrackMasterySummary,
} from './academy-mastery.rules';
import { AcademyService, type StudyTrackResponse } from './academy.service';
import { StudyFlashcard, type StudyFlashcardDocument } from './study-flashcard.schema';
import { StudyQuiz, type StudyQuizDocument } from './study-quiz.schema';
import { StudySession, type StudySessionDocument } from './study-session.schema';
import { StudyTutorMessage, type StudyTutorMessageDocument } from './study-tutor-message.schema';

export interface TrackProgressResponse extends TrackMasterySummary {
  trackId: string;
  trackTitle: string;
  skillTree: {
    level: number;
    availablePoints: number;
    unlockedCount: number;
    totalCount: number;
    nodes: SkillTreeSnapshot['nodes'];
  };
}

export interface MarkdownExportResponse {
  filename: string;
  markdown: string;
  trackCount: number;
}

@Injectable()
export class AcademyMasteryService {
  private readonly logger = new Logger(AcademyMasteryService.name);

  constructor(
    @InjectModel(StudyFlashcard.name)
    private readonly flashcards: Model<StudyFlashcardDocument>,
    @InjectModel(StudyQuiz.name)
    private readonly quizzes: Model<StudyQuizDocument>,
    @InjectModel(StudySession.name)
    private readonly sessions: Model<StudySessionDocument>,
    @InjectModel(StudyTutorMessage.name)
    private readonly messages: Model<StudyTutorMessageDocument>,
    private readonly academy: AcademyService,
    private readonly skillTree: SkillTreeService,
    private readonly gemini: GeminiService,
  ) {}

  private async collectTrackData(
    userId: string,
    track: StudyTrackResponse,
  ): Promise<{
    flashcards: MasteryFlashcardInput[];
    quizzes: MasteryQuizInput[];
    sessions: MasterySessionInput[];
    messages: MasteryChatInput[];
  }> {
    const scope = { userId, trackId: { $eq: track.id } };
    const [cardDocs, quizDocs, sessionDocs, messageDocs] = await Promise.all([
      this.flashcards.find(scope).sort({ createdAt: 1 }).limit(300),
      this.quizzes.find(scope).sort({ createdAt: -1 }).limit(50),
      this.sessions.find(scope).sort({ endedAt: -1 }).limit(200),
      this.messages.find(scope).sort({ createdAt: 1 }).limit(200),
    ]);

    return {
      flashcards: cardDocs.map((c) => ({
        moduleId: c.moduleId ?? null,
        front: c.front,
        back: c.back,
        source: c.source,
        srs: {
          intervalDays: c.srs?.intervalDays ?? 0,
          repetitions: c.srs?.repetitions ?? 0,
          easeFactor: c.srs?.easeFactor ?? 2.5,
        },
      })),
      quizzes: quizDocs.map((q) => ({
        moduleId: q.moduleId,
        moduleTitle: q.moduleTitle,
        status: q.status,
        scorePercent: q.scorePercent ?? null,
        questionsCount: q.questions?.length ?? 0,
        gradedAt: q.gradedAt ? new Date(q.gradedAt) : null,
      })),
      sessions: sessionDocs.map((s) => ({
        moduleId: s.moduleId,
        moduleTitle: s.moduleTitle,
        durationMinutes: s.durationMinutes,
        pomodorosCompleted: s.pomodorosCompleted ?? 0,
        rpe: s.rpe ?? null,
        stuckSignal: Boolean(s.stuckSignal),
        copingUsed: s.copingUsed ?? 'none',
        endedAt: new Date(s.endedAt),
      })),
      messages: messageDocs.map((m) => ({
        role: m.role,
        content: m.content,
        links: m.links ?? [],
        createdAt: m.createdAt,
      })),
    };
  }

  async getTrackProgress(userId: string, trackId: string): Promise<TrackProgressResponse> {
    const track = await this.academy.getById(userId, trackId);
    const [data, tree] = await Promise.all([
      this.collectTrackData(userId, track),
      this.skillTree.getSkillTree(userId),
    ]);
    const mastery = computeTrackMastery({
      track,
      flashcards: data.flashcards,
      quizzes: data.quizzes,
      sessions: data.sessions,
    });

    return {
      trackId: track.id,
      trackTitle: track.title,
      ...mastery,
      skillTree: {
        level: tree.level,
        availablePoints: tree.availablePoints,
        unlockedCount: tree.unlockedSkillIds.length,
        totalCount: tree.nodes.length,
        nodes: tree.nodes,
      },
    };
  }

  async assessProficiency(userId: string, trackId: string): Promise<ProficiencyAssessment> {
    const track = await this.academy.getById(userId, trackId);
    const data = await this.collectTrackData(userId, track);
    const mastery = computeTrackMastery({
      track,
      flashcards: data.flashcards,
      quizzes: data.quizzes,
      sessions: data.sessions,
    });

    if (!track.privacy.allowAi) {
      return buildFallbackProficiencyAssessment(
        track,
        mastery,
        'IA desligada nesta trilha: diagnóstico calculado localmente.',
      );
    }

    if (!track.privacy.shareStudyHistory) {
      return buildFallbackProficiencyAssessment(
        track,
        mastery,
        'Compartilhamento de histórico de estudo está desligado nas configurações de privacidade: exibindo diagnóstico local.',
      );
    }

    try {
      const prompt = buildPrompt('academy.proficiency', {
        topic: track.topic,
        goal: track.goal,
        complexity: track.tutor.complexity,
        overallScore: mastery.overallProficiency,
        modulesCompleted: mastery.totals.modulesCompleted,
        totalModules: mastery.totals.totalModules,
        studyMinutes: mastery.totals.studyMinutes,
        flashcardsMature: mastery.totals.flashcardsMature,
        flashcardsTotal: mastery.totals.flashcardsTotal,
        averageQuizScore: mastery.totals.averageQuizScore,
        moduleBreakdown: mastery.modules.map((m) => ({
          title: m.title,
          status: m.status,
          proficiency: m.proficiency,
          quizScore: m.quizScore,
        })),
      });

      const out = await generateValidated(this.gemini, 'academy.proficiency', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 1200,
        temperature: 0.35,
      });

      return {
        overallScore: out.overallScore,
        levelLabel: sanitizeAiText(out.levelLabel).trim(),
        strengths: out.strengths.map((s) => sanitizeAiText(s).trim()).filter(Boolean),
        gaps: out.gaps.map((g) => sanitizeAiText(g).trim()).filter(Boolean),
        nextStep: sanitizeAiText(out.nextStep).trim(),
        usedAi: true,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'IA indisponível';
      this.logger.warn(`[academy] Fallback local na avaliação de proficiência de ${track.id}: ${msg}`);
      return buildFallbackProficiencyAssessment(
        track,
        mastery,
        'Diagnóstico calculado localmente (IA indisponível ou fora do teto diário).',
      );
    }
  }

  async exportTrackMarkdown(
    userId: string,
    trackId: string,
    now = new Date(),
  ): Promise<MarkdownExportResponse> {
    const track = await this.academy.getById(userId, trackId);
    const data = await this.collectTrackData(userId, track);
    const mastery = computeTrackMastery({
      track,
      flashcards: data.flashcards,
      quizzes: data.quizzes,
      sessions: data.sessions,
    });

    return {
      filename: `${slugifyFilename(track.title)}.md`,
      markdown: renderTrackMarkdown({
        track,
        mastery,
        flashcards: data.flashcards,
        quizzes: data.quizzes,
        sessions: data.sessions,
        messages: data.messages,
        exportedAt: now,
      }),
      trackCount: 1,
    };
  }

  async exportAllMarkdown(userId: string, now = new Date()): Promise<MarkdownExportResponse> {
    const tracks = await this.academy.list(userId, true);
    const sections: string[] = [
      '# Academia dos Sábios — Exportação Completa',
      '',
      `- **Trilhas exportadas:** ${tracks.length}`,
      `- **Data:** ${now.toISOString().slice(0, 10)}`,
    ];

    for (const track of tracks) {
      const data = await this.collectTrackData(userId, track);
      const mastery = computeTrackMastery({
        track,
        flashcards: data.flashcards,
        quizzes: data.quizzes,
        sessions: data.sessions,
      });
      sections.push(
        '',
        '---',
        '',
        renderTrackMarkdown({
          track,
          mastery,
          flashcards: data.flashcards,
          quizzes: data.quizzes,
          sessions: data.sessions,
          messages: data.messages,
          exportedAt: now,
        }),
      );
    }

    return {
      filename: 'academia-dos-sabios-export.md',
      markdown: `${sections.join('\n')}\n`,
      trackCount: tracks.length,
    };
  }
}
