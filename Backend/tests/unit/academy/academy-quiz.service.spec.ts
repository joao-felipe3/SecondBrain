import { BadRequestException } from '@nestjs/common';
import type { Model } from 'mongoose';
import { AcademyQuizService } from '@src/academy/academy-quiz.service';
import {
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  summarizeStudyTrack,
} from '@src/academy/academy.rules';
import type { AcademyService, StudyTrackResponse } from '@src/academy/academy.service';
import type { StudyQuizDocument } from '@src/academy/study-quiz.schema';
import type { GeminiService } from '@src/ai/services/core/gemini.service';

const QUIZ_ID = '507f1f77bcf86cd799439041';

function makeTrack(overrides: Partial<StudyTrackResponse> = {}): StudyTrackResponse {
  const modules = overrides.modules ?? [
    {
      id: 'mod-1',
      order: 0,
      title: 'Closures',
      summary: 'Escopo léxico.',
      kind: 'core',
      estimatedMinutes: 30,
      status: 'in_progress',
      objectives: ['Explicar captura de variáveis'],
      resources: [],
      summaries: [],
      completedAt: null,
    },
  ];
  const prerequisites = overrides.prerequisites ?? [];
  return {
    id: '507f1f77bcf86cd799439011',
    title: 'JS',
    topic: 'JavaScript',
    goal: 'Dominar funções',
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

function wrapQuiz(data: Record<string, unknown>) {
  const doc = {
    ...data,
    markModified: jest.fn(),
    save: jest.fn().mockImplementation(async () => doc),
    deleteOne: jest.fn().mockResolvedValue({ deletedCount: 1 }),
    toObject() {
      return { ...doc };
    },
  };
  return doc;
}

describe('AcademyQuizService (Fase 18, Fatia 3)', () => {
  const now = new Date('2026-12-29T12:00:00Z');

  it('gera quiz escondendo gabarito enquanto estiver aberto', async () => {
    const track = makeTrack();
    const academy = { getById: jest.fn().mockResolvedValue(track) } as unknown as AcademyService;
    const model = {
      create: jest.fn().mockImplementation(async (row) => wrapQuiz({ ...row, _id: QUIZ_ID })),
    } as unknown as Model<StudyQuizDocument>;
    const gemini = {
      generateContent: jest.fn().mockResolvedValue(
        JSON.stringify({
          questions: [
            {
              kind: 'multiple-choice',
              prompt: 'Closure depende de?',
              options: ['Escopo léxico', 'CSS', 'HTML'],
              correctIndex: 0,
              modelAnswer: 'Escopo léxico',
              explanation: 'Captura o ambiente onde foi criada.',
            },
            {
              kind: 'short-answer',
              prompt: 'Dê um exemplo de uso de closure.',
              options: [],
              modelAnswer: 'Função fábrica de contador.',
              explanation: 'Mantém estado privado.',
            },
          ],
        }),
      ),
    } as unknown as GeminiService;

    const service = new AcademyQuizService(model, academy, gemini);
    const res = await service.generateQuiz('user-1', track.id, {
      moduleId: 'mod-1',
      count: 4,
      includeCode: false,
    });

    expect(res.usedAi).toBe(true);
    expect(res.quiz.status).toBe('open');
    expect(res.quiz.questions[0]?.correctIndex).toBeUndefined();
    expect(res.quiz.questions[0]?.modelAnswer).toBeUndefined();
    expect(res.quiz.questions[0]?.explanation).toBeUndefined();
  });

  it('corrige objetivas localmente e respostas abertas via academy.quiz-grade', async () => {
    const track = makeTrack();
    const openDoc = wrapQuiz({
      _id: QUIZ_ID,
      userId: 'user-1',
      trackId: track.id,
      moduleId: 'mod-1',
      moduleTitle: 'Closures',
      source: 'ai',
      status: 'open',
      includeCode: false,
      questions: [
        {
          id: 'q-1',
          kind: 'multiple-choice',
          prompt: 'Pergunta MC',
          options: ['A', 'B'],
          correctIndex: 1,
          modelAnswer: 'B',
          explanation: 'B está correta',
          codeLanguage: null,
        },
        {
          id: 'q-2',
          kind: 'short-answer',
          prompt: 'Explique closure',
          options: [],
          correctIndex: null,
          modelAnswer: 'Função + ambiente léxico',
          explanation: 'Guarda escopo',
          codeLanguage: null,
        },
      ],
      answers: [],
      results: [],
      scorePercent: null,
      gradedAt: null,
    });

    const academy = { getById: jest.fn().mockResolvedValue(track) } as unknown as AcademyService;
    const model = {
      findOne: jest.fn().mockResolvedValue(openDoc),
    } as unknown as Model<StudyQuizDocument>;
    const gemini = {
      generateContent: jest.fn().mockResolvedValue(
        JSON.stringify({
          results: [
            {
              questionId: 'q-2',
              verdict: 'partial',
              scorePercent: 60,
              comment: 'Faltou citar escopo léxico.',
            },
          ],
        }),
      ),
    } as unknown as GeminiService;

    const service = new AcademyQuizService(model, academy, gemini);
    const res = await service.submitQuiz(
      'user-1',
      track.id,
      QUIZ_ID,
      {
        answers: [
          { questionId: 'q-1', choiceIndex: 1 },
          { questionId: 'q-2', text: 'Função que lembra variáveis' },
        ],
      },
      now,
    );

    expect(res.usedAi).toBe(true);
    expect(res.quiz.status).toBe('graded');
    expect(res.quiz.scorePercent).toBe(80);
    expect(res.quiz.questions[0]?.correctIndex).toBe(1);
    expect(res.quiz.results.find((r) => r.questionId === 'q-2')?.comment).toContain('escopo léxico');
  });

  it('entra em autoavaliação sem IA e impede reenvio de quiz já corrigido', async () => {
    const track = makeTrack({
      privacy: { ...DEFAULT_STUDY_PRIVACY, allowAi: false },
    });
    const openDoc = wrapQuiz({
      _id: QUIZ_ID,
      userId: 'user-1',
      trackId: track.id,
      moduleId: 'mod-1',
      moduleTitle: 'Closures',
      source: 'rule',
      status: 'open',
      includeCode: false,
      questions: [
        {
          id: 'q-1',
          kind: 'short-answer',
          prompt: 'Pergunta aberta',
          options: [],
          correctIndex: null,
          modelAnswer: 'Modelo',
          explanation: 'Exp',
          codeLanguage: null,
        },
      ],
      answers: [],
      results: [],
      scorePercent: null,
      gradedAt: null,
    });

    const academy = { getById: jest.fn().mockResolvedValue(track) } as unknown as AcademyService;
    const model = {
      findOne: jest.fn().mockResolvedValue(openDoc),
    } as unknown as Model<StudyQuizDocument>;
    const gemini = { generateContent: jest.fn() } as unknown as GeminiService;

    const service = new AcademyQuizService(model, academy, gemini);
    const res = await service.submitQuiz(
      'user-1',
      track.id,
      QUIZ_ID,
      { answers: [{ questionId: 'q-1', text: 'Minha resposta' }] },
      now,
    );

    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect(res.quiz.results[0]?.verdict).toBe('self-check');
    expect(res.quiz.scorePercent).toBeNull();

    await expect(service.submitQuiz('user-1', track.id, QUIZ_ID, { answers: [] }, now)).rejects.toThrow(
      BadRequestException,
    );
  });
});
