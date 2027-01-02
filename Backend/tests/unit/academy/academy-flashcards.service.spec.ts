import type { Model } from 'mongoose';
import { AcademyFlashcardsService } from '@src/academy/academy-flashcards.service';
import { initialSrsState } from '@src/academy/academy-srs.rules';
import {
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  summarizeStudyTrack,
} from '@src/academy/academy.rules';
import type { AcademyService, StudyTrackResponse } from '@src/academy/academy.service';
import type { StudyFlashcardDocument } from '@src/academy/study-flashcard.schema';
import type { GeminiService } from '@src/ai/services/core/gemini.service';
import type { NotesService } from '@src/notes/notes.service';

const CARD_ID_1 = '507f1f77bcf86cd799439021';
const CARD_ID_2 = '507f1f77bcf86cd799439022';

function makeTrack(overrides: Partial<StudyTrackResponse> = {}): StudyTrackResponse {
  const modules = overrides.modules ?? [
    {
      id: 'mod-1',
      order: 0,
      title: 'Ownership em Rust',
      summary: 'Posse única e move semantics.',
      kind: 'core',
      estimatedMinutes: 45,
      status: 'in_progress',
      objectives: ['Explicar move vs copy'],
      resources: [],
      summaries: [],
      completedAt: null,
    },
  ];
  const prerequisites = overrides.prerequisites ?? [];
  return {
    id: '507f1f77bcf86cd799439011',
    title: 'Rust',
    topic: 'Rust',
    goal: 'Escrever CLI seguro',
    currentBackground: 'Segredo privado do estudante',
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

function wrapDoc(data: Record<string, unknown>) {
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

function makeModelMock(seed: { dueDocs?: unknown[]; newDocs?: unknown[]; owned?: unknown } = {}) {
  const insertMany = jest
    .fn()
    .mockImplementation(async (rows: Record<string, unknown>[]) =>
      rows.map((row, idx) =>
        wrapDoc({ ...row, _id: `507f1f77bcf86cd79943903${idx}`, createdAt: new Date() }),
      ),
    );
  const countDocuments = jest.fn().mockResolvedValue(2);
  let findCall = 0;
  const find = jest.fn().mockImplementation(() => {
    const pick = findCall === 0 ? (seed.dueDocs ?? []) : (seed.newDocs ?? []);
    findCall++;
    return {
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockResolvedValue(pick),
      }),
    };
  });
  const findOne = jest.fn().mockResolvedValue(seed.owned ?? null);
  const aggregate = jest.fn().mockResolvedValue([{ _id: '507f1f77bcf86cd799439011', count: 3 }]);
  const deleteMany = jest.fn().mockResolvedValue({ deletedCount: 1 });
  return {
    insertMany,
    countDocuments,
    find,
    findOne,
    aggregate,
    deleteMany,
    create: jest.fn().mockImplementation(async (row) => wrapDoc({ ...row, _id: CARD_ID_1 })),
  } as unknown as Model<StudyFlashcardDocument>;
}

describe('AcademyFlashcardsService (Fase 18, Fatia 3)', () => {
  const now = new Date('2026-12-29T12:00:00Z');

  it('gera flashcards via IA com promptId e sem vazar base quando shareBackground=false', async () => {
    const track = makeTrack({
      privacy: {
        allowAi: true,
        shareBackground: false,
        shareStudyHistory: false,
        allowWebResearch: false,
        useMyNotes: false,
      },
    });
    const academy = { getById: jest.fn().mockResolvedValue(track) } as unknown as AcademyService;
    const model = makeModelMock();
    const gemini = {
      generateContent: jest.fn().mockResolvedValue(
        JSON.stringify({
          cards: [
            { front: 'O que acontece após um move?', back: 'A variável antiga fica inválida.' },
            { front: 'Quando ocorre Copy?', back: 'Em tipos leves armazenados na stack.' },
          ],
        }),
      ),
    } as unknown as GeminiService;

    const service = new AcademyFlashcardsService(model, academy, gemini, {} as NotesService);
    const res = await service.generateForModule('user-1', track.id, 'mod-1', 6, now);

    expect(res.usedAi).toBe(true);
    expect(res.addedCount).toBe(2);
    const [prompt, opts] = (gemini.generateContent as jest.Mock).mock.calls[0];
    expect(opts.promptId).toBe('academy.flashcards');
    expect(prompt).not.toContain('Segredo privado do estudante');
  });

  it('usa fallback local sem chamar a IA quando privacy.allowAi está desligado', async () => {
    const track = makeTrack({
      privacy: { ...DEFAULT_STUDY_PRIVACY, allowAi: false },
    });
    const academy = { getById: jest.fn().mockResolvedValue(track) } as unknown as AcademyService;
    const model = makeModelMock();
    const gemini = { generateContent: jest.fn() } as unknown as GeminiService;

    const service = new AcademyFlashcardsService(model, academy, gemini, {} as NotesService);
    const res = await service.generateForModule('user-1', track.id, 'mod-1', 4, now);

    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect(res.usedAi).toBe(false);
    expect(res.cards[0]?.source).toBe('rule');
  });

  it('monta fila combinando vencidos + novos com preview e aplica SM-2 em reviewCard', async () => {
    const track = makeTrack();
    const init = initialSrsState(now);
    const dueCard = wrapDoc({
      _id: CARD_ID_1,
      userId: 'user-1',
      trackId: track.id,
      moduleId: 'mod-1',
      front: 'Pergunta vencida',
      back: 'Resposta',
      source: 'ai',
      dueAt: now,
      srs: { ...init, repetitions: 1, intervalDays: 1 },
    });
    const newCard = wrapDoc({
      _id: CARD_ID_2,
      userId: 'user-1',
      trackId: track.id,
      moduleId: 'mod-1',
      front: 'Pergunta nova',
      back: 'Resposta nova',
      source: 'manual',
      dueAt: now,
      srs: { ...init },
    });

    const academy = { getById: jest.fn().mockResolvedValue(track) } as unknown as AcademyService;
    const model = makeModelMock({ dueDocs: [dueCard], newDocs: [newCard], owned: dueCard });
    const service = new AcademyFlashcardsService(
      model,
      academy,
      {} as GeminiService,
      {} as NotesService,
    );

    const queue = await service.getQueue('user-1', track.id, 40, now);
    expect(queue.cards).toHaveLength(2);
    expect(queue.cards[0]?.preview.good).toBe(6);
    expect(queue.cards[1]?.preview.good).toBe(1);

    const reviewed = await service.reviewCard('user-1', track.id, CARD_ID_1, 'good', now);
    expect(reviewed.card.srs.intervalDays).toBe(6);
    expect(reviewed.card.srs.repetitions).toBe(2);
    expect(dueCard.save).toHaveBeenCalledTimes(1);
  });
});
