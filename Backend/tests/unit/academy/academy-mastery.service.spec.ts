import type { Model } from 'mongoose';
import { AcademyMasteryService } from '@src/academy/academy-mastery.service';
import {
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  summarizeStudyTrack,
} from '@src/academy/academy.rules';
import type { AcademyService, StudyTrackResponse } from '@src/academy/academy.service';
import type { StudyFlashcardDocument } from '@src/academy/study-flashcard.schema';
import type { StudyQuizDocument } from '@src/academy/study-quiz.schema';
import type { StudySessionDocument } from '@src/academy/study-session.schema';
import type { StudyTutorMessageDocument } from '@src/academy/study-tutor-message.schema';
import type { GeminiService } from '@src/ai/services/core/gemini.service';
import type { SkillTreeService } from '@src/gamification/services/skill-tree.service';

function makeTrack(overrides: Partial<StudyTrackResponse> = {}): StudyTrackResponse {
  const modules = overrides.modules ?? [
    {
      id: 'mod-1',
      order: 0,
      title: 'Fundamentos',
      summary: 'Conceitos iniciais.',
      kind: 'core',
      estimatedMinutes: 30,
      status: 'completed',
      objectives: ['Explicar base'],
      resources: [],
      summaries: [],
      quickNotes: 'Resumo próprio',
      completedAt: new Date(),
    },
  ];
  const prerequisites = overrides.prerequisites ?? [];
  return {
    id: '507f1f77bcf86cd799439011',
    title: 'Trilha Teste',
    topic: 'Arquitetura',
    goal: 'Dominar o tema',
    currentBackground: '',
    weeklyHours: 4,
    projectId: null,
    projectSkips: [],
    status: 'active',
    tutor: { ...DEFAULT_TUTOR_CONFIG },
    privacy: { ...DEFAULT_STUDY_PRIVACY },
    prerequisites,
    modules,
    roadmapSource: 'ai',
    lastPlannedAt: null,
    deepResearch: null,
    summary: summarizeStudyTrack(modules, prerequisites),
    ...overrides,
  };
}

function emptyModel<T>() {
  return {
    find: jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
    }),
  } as unknown as Model<T>;
}

describe('AcademyMasteryService (Fase 18, Fatia 5)', () => {
  const skillTreeMock = {
    getSkillTree: jest.fn().mockResolvedValue({
      version: 2,
      level: 4,
      totalPoints: 4,
      availablePoints: 2,
      unlockedSkillIds: ['focus_quick_flow', 'exec_anchor_extend'],
      evidence: { deepQuests: 5, makerBlocks: 2, activeDays: 10 },
      nodes: [
        {
          id: 'focus_quick_flow',
          branch: 'focus',
          branchLabel: 'Foco',
          name: 'Fluxo Acelerado',
          description: 'Fluxo mais rápido.',
          evidence: { minDeepQuests: 3 },
          unlocked: true,
          prereqMet: true,
          evidenceMet: true,
          canUnlock: false,
        },
      ],
    }),
  } as unknown as SkillTreeService;

  it('retorna progresso da trilha integrado à Árvore de Habilidades da Fase 10', async () => {
    const track = makeTrack();
    const academy = {
      getById: jest.fn().mockResolvedValue(track),
      list: jest.fn().mockResolvedValue([track]),
    } as unknown as AcademyService;

    const service = new AcademyMasteryService(
      emptyModel<StudyFlashcardDocument>(),
      emptyModel<StudyQuizDocument>(),
      emptyModel<StudySessionDocument>(),
      emptyModel<StudyTutorMessageDocument>(),
      academy,
      skillTreeMock,
      {} as GeminiService,
    );

    const progress = await service.getTrackProgress('user-1', track.id);
    expect(progress.trackTitle).toBe('Trilha Teste');
    expect(progress.skillTree.level).toBe(4);
    expect(progress.skillTree.unlockedCount).toBe(2);
    expect(progress.totals.modulesCompleted).toBe(1);

    const exported = await service.exportAllMarkdown('user-1');
    expect(exported.filename).toBe('academia-dos-sabios-export.md');
    expect(exported.trackCount).toBe(1);
    expect(exported.markdown).toContain('# Trilha Teste');
  });

  it('respeita privacy.shareStudyHistory=false sem chamar a IA e chama academy.proficiency quando autorizado', async () => {
    const restrictedTrack = makeTrack({
      privacy: {
        allowAi: true,
        shareBackground: true,
        shareStudyHistory: false,
        allowWebResearch: false,
        useMyNotes: false,
      },
    });
    const academy = {
      getById: jest.fn().mockResolvedValue(restrictedTrack),
    } as unknown as AcademyService;
    const gemini = {
      generateContent: jest.fn().mockResolvedValue(
        JSON.stringify({
          overallScore: 72,
          levelLabel: 'Praticante',
          strengths: ['Boa base teórica'],
          gaps: ['Falta praticar com quizzes'],
          nextStep: 'Faça um quiz de 5 questões no módulo 1.',
        }),
      ),
    } as unknown as GeminiService;

    const service = new AcademyMasteryService(
      emptyModel<StudyFlashcardDocument>(),
      emptyModel<StudyQuizDocument>(),
      emptyModel<StudySessionDocument>(),
      emptyModel<StudyTutorMessageDocument>(),
      academy,
      skillTreeMock,
      gemini,
    );

    const local = await service.assessProficiency('user-1', restrictedTrack.id);
    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect(local.usedAi).toBe(false);
    expect(local.fallbackReason).toContain('histórico');

    const allowedTrack = makeTrack({
      privacy: { ...restrictedTrack.privacy, shareStudyHistory: true },
    });
    (academy.getById as jest.Mock).mockResolvedValue(allowedTrack);

    const ai = await service.assessProficiency('user-1', allowedTrack.id);
    expect(ai.usedAi).toBe(true);
    expect(ai.overallScore).toBe(72);
    expect((gemini.generateContent as jest.Mock).mock.calls[0][1].promptId).toBe('academy.proficiency');
  });
});
