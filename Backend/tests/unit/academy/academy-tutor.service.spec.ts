import { BadRequestException } from '@nestjs/common';
import type { Model } from 'mongoose';
import { AcademyTutorService } from '@src/academy/academy-tutor.service';
import {
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  summarizeStudyTrack,
} from '@src/academy/academy.rules';
import type { AcademyService, StudyTrackResponse } from '@src/academy/academy.service';
import type { StudyTutorMessageDocument } from '@src/academy/study-tutor-message.schema';
import type { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import type { GeminiService } from '@src/ai/services/core/gemini.service';

function makeTrack(overrides: Partial<StudyTrackResponse> = {}): StudyTrackResponse {
  const modules = overrides.modules ?? [
    {
      id: 'mod-1',
      order: 0,
      title: 'Closures em JavaScript',
      summary: 'Escopo léxico e captura de variáveis.',
      kind: 'core',
      estimatedMinutes: 40,
      status: 'in_progress',
      objectives: ['Criar uma função fábrica com estado privado'],
      resources: [],
      summaries: [],
      completedAt: null,
    },
  ];
  const prerequisites = overrides.prerequisites ?? [];
  return {
    id: '507f1f77bcf86cd799439011',
    title: 'JavaScript Profundo',
    topic: 'JavaScript',
    goal: 'Dominar funções e assincronia',
    currentBackground: 'Informação pessoal privada',
    weeklyHours: 4,
    projectId: null,
    projectSkips: [],
    status: 'active',
    tutor: { ...DEFAULT_TUTOR_CONFIG, name: 'Sábio Sócrates' },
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

function makeMessageModelMock() {
  let seq = 1;
  const sortLimit = jest.fn().mockResolvedValue([]);
  const sortFn = jest.fn().mockReturnValue({ limit: sortLimit });
  const find = jest.fn().mockReturnValue({ sort: sortFn });
  const create = jest.fn().mockImplementation((payload) => {
    const doc = {
      ...payload,
      _id: `msg-${seq++}`,
      createdAt: new Date(),
      toObject() {
        return { ...payload, _id: doc._id, createdAt: doc.createdAt };
      },
    };
    return Promise.resolve(doc);
  });
  const deleteMany = jest.fn().mockResolvedValue({ deletedCount: 2 });
  return { find, create, deleteMany } as unknown as Model<StudyTutorMessageDocument>;
}

describe('AcademyTutorService (Fase 18, Fatia 2)', () => {
  it('gera resumo ELI10 via generateValidated filtrando base privada quando shareBackground=false', async () => {
    const track = makeTrack({
      privacy: {
        allowAi: true,
        shareBackground: false,
        shareStudyHistory: false,
        allowWebResearch: false,
        useMyNotes: false,
      },
    });
    const upsertModuleSummary = jest.fn().mockImplementation((_u, _id, _modId, input) =>
      Promise.resolve({
        track,
        summary: { ...input, id: 'sum-1', generatedAt: new Date() },
      }),
    );
    const academy = {
      getById: jest.fn().mockResolvedValue(track),
      upsertModuleSummary,
    } as unknown as AcademyService;
    const gemini = {
      generateContent: jest.fn().mockResolvedValue(
        JSON.stringify({
          summary: 'Uma closure é uma função que carrega sua mochila de variáveis.',
          analogy: 'Como uma mochila com ferramentas que você leva mesmo ao sair da oficina.',
          keyPoints: ['Escopo léxico', 'Estado privado', 'Função interna'],
          checkQuestion: 'O que acontece com a variável local quando a função externa termina?',
        }),
      ),
    } as unknown as GeminiService;

    const service = new AcademyTutorService(
      makeMessageModelMock(),
      academy,
      gemini,
      {} as GeminiExecutorService,
    );
    const result = await service.generateModuleSummary('user-1', track.id, 'mod-1', 'eli10');

    expect(result.usedAi).toBe(true);
    expect(result.summary.depth).toBe('eli10');
    expect(result.summary.analogy).toContain('mochila');
    const [prompt, opts] = (gemini.generateContent as jest.Mock).mock.calls[0];
    expect(opts.promptId).toBe('academy.summary');
    expect(prompt).not.toContain('Informação pessoal privada');
  });

  it('usa resumo local sem chamar a IA quando privacy.allowAi está desligado', async () => {
    const track = makeTrack({
      privacy: { ...DEFAULT_STUDY_PRIVACY, allowAi: false },
    });
    const upsertModuleSummary = jest.fn().mockImplementation((_u, _id, _modId, input) =>
      Promise.resolve({
        track,
        summary: { ...input, id: 'sum-2', generatedAt: new Date() },
      }),
    );
    const academy = {
      getById: jest.fn().mockResolvedValue(track),
      upsertModuleSummary,
    } as unknown as AcademyService;
    const gemini = { generateContent: jest.fn() } as unknown as GeminiService;

    const service = new AcademyTutorService(
      makeMessageModelMock(),
      academy,
      gemini,
      {} as GeminiExecutorService,
    );
    const result = await service.generateModuleSummary('user-1', track.id, 'mod-1', 'practical');

    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect(result.usedAi).toBe(false);
    expect(result.summary.source).toBe('rule');
  });

  it('bloqueia chat com busca web quando privacy.allowWebResearch está desligado', async () => {
    const track = makeTrack({
      privacy: { ...DEFAULT_STUDY_PRIVACY, allowAi: true, allowWebResearch: false },
    });
    const academy = { getById: jest.fn().mockResolvedValue(track) } as unknown as AcademyService;
    const service = new AcademyTutorService(
      makeMessageModelMock(),
      academy,
      {} as GeminiService,
      {} as GeminiExecutorService,
    );

    await expect(
      service.askTutor('user-1', track.id, {
        question: 'Quais novidades do ECMAScript 2026?',
        useWeb: true,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('persiste pergunta e resposta do tutor via IA e suporta chat com busca web autorizada', async () => {
    const track = makeTrack({
      privacy: {
        allowAi: true,
        shareBackground: true,
        shareStudyHistory: false,
        allowWebResearch: true,
        useMyNotes: false,
      },
    });
    const messagesModel = makeMessageModelMock();
    const academy = { getById: jest.fn().mockResolvedValue(track) } as unknown as AcademyService;
    const gemini = {
      generateContent: jest.fn().mockResolvedValue(
        JSON.stringify({
          answer: 'Na closure, a função interna guarda referência ao ambiente léxico onde nasceu.',
          basis: ['trilha', 'modulo'],
          followUpSuggestions: ['Me dê um exercício curto com contador'],
        }),
      ),
    } as unknown as GeminiService;
    const executor = {
      searchGrounded: jest.fn().mockResolvedValue({
        text: 'Segundo a MDN, closures combinam função e ambiente léxico.',
        model: 'gemini-2.5-flash',
        sources: [
          {
            title: 'MDN Closures',
            url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Closures',
          },
        ],
      }),
    } as unknown as GeminiExecutorService;

    const service = new AcademyTutorService(messagesModel, academy, gemini, executor);

    const standard = await service.askTutor('user-1', track.id, {
      question: 'Como uma closure lembra variáveis locais?',
      moduleId: 'mod-1',
    });
    expect(standard.userMessage.role).toBe('user');
    expect(standard.tutorMessage.role).toBe('tutor');
    expect(standard.tutorMessage.usedAi).toBe(true);
    expect(standard.tutorMessage.usedWeb).toBe(false);
    expect(standard.tutorMessage.followUpSuggestions).toEqual(['Me dê um exercício curto com contador']);

    const grounded = await service.askTutor('user-1', track.id, {
      question: 'Qual a página oficial da MDN sobre closures?',
      moduleId: 'mod-1',
      useWeb: true,
    });
    expect(grounded.tutorMessage.usedWeb).toBe(true);
    expect(grounded.tutorMessage.links).toEqual([
      {
        title: 'MDN Closures',
        url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Closures',
      },
    ]);
  });
});
