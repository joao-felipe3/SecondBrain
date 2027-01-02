import { AcademyPlannerService } from '@src/academy/academy-planner.service';
import {
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  materializeStudyPlan,
  summarizeStudyTrack,
  type RoadmapSource,
  type StudyPlanDraft,
} from '@src/academy/academy.rules';
import type { AcademyService, StudyTrackResponse } from '@src/academy/academy.service';
import type { GeminiService } from '@src/ai/services/core/gemini.service';

function makeTrack(overrides: Partial<StudyTrackResponse> = {}): StudyTrackResponse {
  const modules = overrides.modules ?? [];
  const prerequisites = overrides.prerequisites ?? [];
  return {
    id: '507f1f77bcf86cd799439011',
    title: 'Rust na Prática',
    topic: 'Ownership e Borrow Checker',
    goal: 'Construir um CLI seguro',
    currentBackground: 'Segredo pessoal que não deve sair sem permissão',
    weeklyHours: 5,
    projectId: null,
    projectSkips: [],
    status: 'active',
    tutor: { ...DEFAULT_TUTOR_CONFIG },
    privacy: { ...DEFAULT_STUDY_PRIVACY },
    prerequisites,
    modules,
    roadmapSource: 'manual',
    lastPlannedAt: null,
    deepResearch: null,
    summary: summarizeStudyTrack(modules, prerequisites),
    ...overrides,
  };
}

describe('AcademyPlannerService', () => {
  it('usa o planejador local sem chamar a IA quando privacy.allowAi está desligado', async () => {
    const track = makeTrack({
      privacy: { ...DEFAULT_STUDY_PRIVACY, allowAi: false },
    });
    const applyGeneratedPlan = jest.fn(
      async (
        _u: string,
        _id: string,
        draft: StudyPlanDraft,
        source: RoadmapSource,
      ): Promise<StudyTrackResponse> => {
        const { prerequisites, modules } = materializeStudyPlan(draft);
        return makeTrack({ prerequisites, modules, roadmapSource: source });
      },
    );
    const academy = {
      getById: jest.fn().mockResolvedValue(track),
      applyGeneratedPlan,
    } as unknown as AcademyService;
    const gemini = { generateContent: jest.fn() } as unknown as GeminiService;

    const planner = new AcademyPlannerService(academy, gemini);
    const result = await planner.planTrack('user-1', track.id);

    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect(result.usedAi).toBe(false);
    expect(result.track.roadmapSource).toBe('rule');
    expect(result.track.modules.length).toBeGreaterThanOrEqual(4);
    expect(result.fallbackReason).toContain('privacidade');
  });

  it('usa generateValidated via PROMPT_CATALOG e filtra contexto privado antes do prompt', async () => {
    const track = makeTrack({
      privacy: {
        allowAi: true,
        shareBackground: false,
        shareStudyHistory: false,
        allowWebResearch: false,
        useMyNotes: false,
      },
      modules: [
        {
          id: 'mod-old',
          order: 0,
          title: 'Histórico privado concluído',
          summary: '',
          kind: 'core',
          estimatedMinutes: 30,
          status: 'completed',
          objectives: [],
          resources: [],
          summaries: [],
          completedAt: new Date(),
        },
      ],
    });

    const applyGeneratedPlan = jest.fn(
      async (
        _u: string,
        _id: string,
        draft: StudyPlanDraft,
        source: RoadmapSource,
      ): Promise<StudyTrackResponse> => {
        const { prerequisites, modules } = materializeStudyPlan(draft, track.modules);
        return makeTrack({ prerequisites, modules, roadmapSource: source });
      },
    );
    const academy = {
      getById: jest.fn().mockResolvedValue(track),
      applyGeneratedPlan,
    } as unknown as AcademyService;
    const gemini = {
      generateContent: jest.fn().mockResolvedValue(
        JSON.stringify({
          prerequisites: [
            {
              topic: 'Ponteiros e stack vs heap',
              reason: 'Facilita entender ownership sem bloqueios.',
              needsWarmup: true,
              warmupTitle: 'Aquecimento: memória stack e heap',
              warmupMinutes: 25,
            },
          ],
          modules: [
            {
              title: 'Regras de Ownership em Rust',
              summary: 'Entender posse única, move semantics e drop.',
              kind: 'core',
              estimatedMinutes: 45,
              objectives: ['Explicar move vs copy', 'Corrigir 2 erros de ownership'],
            },
          ],
        }),
      ),
    } as unknown as GeminiService;

    const planner = new AcademyPlannerService(academy, gemini);
    const result = await planner.planTrack('user-1', track.id);

    expect(result.usedAi).toBe(true);
    expect(result.track.roadmapSource).toBe('ai');
    expect(gemini.generateContent).toHaveBeenCalledTimes(1);

    const [sentPrompt, options] = (gemini.generateContent as jest.Mock).mock.calls[0];
    expect(options.promptId).toBe('academy.roadmap');
    expect(sentPrompt).not.toContain('Segredo pessoal');
    expect(sentPrompt).not.toContain('Histórico privado concluído');
    expect(result.track.modules.some((m) => m.kind === 'warmup')).toBe(true);
  });

  it('cai para o plano local quando a IA falha ou estoura o orçamento', async () => {
    const track = makeTrack();
    const applyGeneratedPlan = jest.fn(
      async (
        _u: string,
        _id: string,
        draft: StudyPlanDraft,
        source: RoadmapSource,
      ): Promise<StudyTrackResponse> => {
        const { prerequisites, modules } = materializeStudyPlan(draft);
        return makeTrack({ prerequisites, modules, roadmapSource: source });
      },
    );
    const academy = {
      getById: jest.fn().mockResolvedValue(track),
      applyGeneratedPlan,
    } as unknown as AcademyService;
    const gemini = {
      generateContent: jest.fn().mockRejectedValue(new Error('Teto diário de IA atingido')),
    } as unknown as GeminiService;

    const planner = new AcademyPlannerService(academy, gemini);
    const result = await planner.planTrack('user-1', track.id);

    expect(result.usedAi).toBe(false);
    expect(result.track.roadmapSource).toBe('rule');
    expect(result.track.modules.length).toBeGreaterThanOrEqual(4);
  });
});
