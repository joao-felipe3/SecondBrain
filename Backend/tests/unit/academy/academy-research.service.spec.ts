import { BadRequestException } from '@nestjs/common';
import { AcademyResearchService } from '@src/academy/academy-research.service';
import {
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  summarizeStudyTrack,
} from '@src/academy/academy.rules';
import type { AcademyService, StudyTrackResponse } from '@src/academy/academy.service';
import type { DeepResearchService } from '@src/ai/services/core/deep-research.service';
import type { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';

function makeTrack(overrides: Partial<StudyTrackResponse> = {}): StudyTrackResponse {
  const modules = overrides.modules ?? [
    {
      id: 'mod-1',
      order: 0,
      title: 'Ownership e Borrow Checker',
      summary: 'Posse única e referências.',
      kind: 'core',
      estimatedMinutes: 45,
      status: 'pending',
      objectives: ['Entender move vs borrow'],
      resources: [],
      summaries: [],
      completedAt: null,
    },
  ];
  const prerequisites = overrides.prerequisites ?? [];
  return {
    id: '507f1f77bcf86cd799439011',
    title: 'Rust na Prática',
    topic: 'Rust',
    goal: 'Criar um CLI',
    currentBackground: 'Dado privado do estudante',
    weeklyHours: 5,
    projectId: null,
    projectSkips: [],
    status: 'active',
    tutor: { ...DEFAULT_TUTOR_CONFIG },
    privacy: { ...DEFAULT_STUDY_PRIVACY, allowWebResearch: true },
    prerequisites,
    modules,
    roadmapSource: 'ai',
    lastPlannedAt: null,
    deepResearch: null,
    summary: summarizeStudyTrack(modules, prerequisites),
    ...overrides,
  };
}

describe('AcademyResearchService (Fase 18, Fatia 2)', () => {
  it('bloqueia curadoria web e deep research quando privacy.allowWebResearch está desligado', async () => {
    const track = makeTrack({
      privacy: { ...DEFAULT_STUDY_PRIVACY, allowAi: true, allowWebResearch: false },
    });
    const academy = { getById: jest.fn().mockResolvedValue(track) } as unknown as AcademyService;
    const executor = { searchGrounded: jest.fn() } as unknown as GeminiExecutorService;
    const deepResearch = { start: jest.fn(), wait: jest.fn() } as unknown as DeepResearchService;

    const service = new AcademyResearchService(academy, executor, deepResearch);

    await expect(service.curateModuleResources('user-1', track.id, 'mod-1')).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.startDeepResearch('user-1', track.id)).rejects.toThrow(BadRequestException);
    expect(executor.searchGrounded).not.toHaveBeenCalled();
    expect(deepResearch.start).not.toHaveBeenCalled();
  });

  it('rejeita URL insegura ao adicionar link manual e classifica URL válida automaticamente', async () => {
    const track = makeTrack();
    const addResourcesToModule = jest.fn().mockResolvedValue({ track, addedCount: 1 });
    const academy = { addResourcesToModule } as unknown as AcademyService;
    const service = new AcademyResearchService(
      academy,
      {} as GeminiExecutorService,
      {} as DeepResearchService,
    );

    await expect(
      service.addManualResource('user-1', track.id, 'mod-1', {
        title: 'XSS',
        url: 'javascript:alert(1)',
      }),
    ).rejects.toThrow(BadRequestException);

    await service.addManualResource('user-1', track.id, 'mod-1', {
      title: 'Aula curta de Ownership',
      url: 'https://www.youtube.com/watch?v=12345',
    });

    expect(addResourcesToModule).toHaveBeenCalledWith('user-1', track.id, 'mod-1', [
      expect.objectContaining({
        title: 'Aula curta de Ownership',
        url: 'https://www.youtube.com/watch?v=12345',
        kind: 'video',
        source: 'manual',
      }),
    ]);
  });

  it('cura links gratuitos via searchGrounded com promptId, sanitiza texto e filtra URLs inseguras', async () => {
    const track = makeTrack();
    const addResourcesToModule = jest.fn().mockResolvedValue({ track, addedCount: 2 });
    const academy = {
      getById: jest.fn().mockResolvedValue(track),
      addResourcesToModule,
    } as unknown as AcademyService;
    const executor = {
      searchGrounded: jest.fn().mockResolvedValue({
        text: 'Comece pela documentação oficial do Rust Book e depois veja o vídeo.',
        model: 'gemini-2.5-flash',
        sources: [
          { title: 'The Rust Book — Ownership', url: 'https://doc.rust-lang.org/book/ch04-00.html' },
          { title: 'Link inválido', url: 'javascript:alert(1)' },
          { title: 'Vídeo prático', url: 'https://youtu.be/rust-ownership' },
        ],
      }),
    } as unknown as GeminiExecutorService;

    const service = new AcademyResearchService(academy, executor, {} as DeepResearchService);
    const result = await service.curateModuleResources('user-1', track.id, 'mod-1');

    expect(executor.searchGrounded).toHaveBeenCalledWith(
      expect.stringContaining('Ownership e Borrow Checker'),
      expect.objectContaining({ promptId: 'academy.curate' }),
    );
    expect(addResourcesToModule).toHaveBeenCalledWith('user-1', track.id, 'mod-1', [
      expect.objectContaining({
        url: 'https://doc.rust-lang.org/book/ch04-00.html',
        kind: 'article',
        source: 'curation',
      }),
      expect.objectContaining({
        url: 'https://youtu.be/rust-ownership',
        kind: 'video',
        source: 'curation',
      }),
    ]);
    expect(result.addedCount).toBe(2);
    expect(result.guideNote).toContain('Rust Book');
  });

  it('inicia Pesquisa Profunda em segundo plano respeitando shareBackground e persiste o dossiê ao finalizar', async () => {
    const track = makeTrack({
      privacy: {
        allowAi: true,
        shareBackground: false,
        shareStudyHistory: false,
        allowWebResearch: true,
        useMyNotes: false,
      },
    });
    const startedAt = new Date('2026-12-29T18:00:00Z');
    const saveDeepResearchState = jest
      .fn()
      .mockImplementation((_u, _id, state) => Promise.resolve(makeTrack({ deepResearch: state })));
    const academy = {
      getById: jest.fn().mockResolvedValue(track),
      saveDeepResearchState,
    } as unknown as AcademyService;
    const deepResearch = {
      start: jest.fn().mockResolvedValue({
        id: 'interaction-42',
        model: 'deep-research-pro',
        startedAt,
      }),
      wait: jest.fn().mockResolvedValue({
        text: '# Dossiê Rust\nConteúdo verificado.',
        model: 'deep-research-pro',
        sources: [
          { title: 'Rust Reference', url: 'https://doc.rust-lang.org/reference/', mentions: 3 },
          { title: 'Bad URL', url: 'data:text/plain,nope', mentions: 1 },
        ],
      }),
    } as unknown as DeepResearchService;

    const service = new AcademyResearchService(academy, {} as GeminiExecutorService, deepResearch);
    const running = await service.startDeepResearch('user-1', track.id);

    expect(running.deepResearch?.status).toBe('running');
    const [sentPrompt] = (deepResearch.start as jest.Mock).mock.calls[0];
    expect(sentPrompt).not.toContain('Dado privado do estudante');

    // Aguarda a promise em segundo plano concluir
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));

    expect(saveDeepResearchState).toHaveBeenCalledWith(
      'user-1',
      track.id,
      expect.objectContaining({
        status: 'completed',
        report: expect.stringContaining('Dossiê Rust'),
        sources: [
          {
            title: 'Rust Reference',
            url: 'https://doc.rust-lang.org/reference/',
            mentions: 3,
          },
        ],
      }),
    );
  });
});
