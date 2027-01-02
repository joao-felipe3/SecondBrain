import type { Model } from 'mongoose';
import { AcademyFocusService } from '@src/academy/academy-focus.service';
import {
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  summarizeStudyTrack,
} from '@src/academy/academy.rules';
import type { AcademyService, StudyTrackResponse } from '@src/academy/academy.service';
import type { StudySessionDocument } from '@src/academy/study-session.schema';
import type { GeminiService } from '@src/ai/services/core/gemini.service';
import { DomainEvents, StudySessionLoggedEvent, type DomainEventBus } from '@src/shared/events';

function makeTrack(overrides: Partial<StudyTrackResponse> = {}): StudyTrackResponse {
  const modules = overrides.modules ?? [
    {
      id: 'mod-1',
      order: 0,
      title: 'Recursão e Backtracking',
      summary: 'Quebra em subproblemas.',
      kind: 'core',
      estimatedMinutes: 30,
      status: 'in_progress',
      objectives: ['Identificar caso base'],
      resources: [],
      summaries: [],
      quickNotes: 'Anotação anterior',
      completedAt: null,
    },
  ];
  const prerequisites = overrides.prerequisites ?? [];
  return {
    id: '507f1f77bcf86cd799439011',
    title: 'Algoritmos',
    topic: 'Algoritmos',
    goal: 'Resolver problemas clássicos',
    currentBackground: 'Segredo pessoal privado',
    weeklyHours: 5,
    projectId: 'proj-99',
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

function wrapSession(row: Record<string, unknown>) {
  const doc = {
    ...row,
    toObject() {
      return { ...doc };
    },
  };
  return doc;
}

describe('AcademyFocusService (Fase 18, Fatia 4)', () => {
  const now = new Date('2026-12-29T22:00:00Z');

  it('registra sessão, salva notas, publica StudySessionLoggedEvent e detecta fadiga/desvio', async () => {
    const track = makeTrack();
    const stored: ReturnType<typeof wrapSession>[] = [];

    const academy = {
      getById: jest.fn().mockResolvedValue(track),
      saveModuleNotes: jest.fn().mockResolvedValue(track),
    } as unknown as AcademyService;

    const model = {
      create: jest.fn().mockImplementation(async (row) => {
        const created = wrapSession({ ...row, _id: '507f1f77bcf86cd799439051', createdAt: now });
        stored.unshift(created);
        return created;
      }),
      find: jest.fn().mockImplementation(() => ({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(stored),
        }),
      })),
    } as unknown as Model<StudySessionDocument>;

    const events = { publish: jest.fn() } as unknown as DomainEventBus;
    const service = new AcademyFocusService(model, academy, {} as GeminiService, events);

    const res = await service.logSession(
      'user-1',
      track.id,
      'mod-1',
      {
        durationMinutes: 40,
        pomodorosCompleted: 1,
        rpe: 9,
        stuckSignal: true,
        notes: 'Travei no caso base',
      },
      now,
    );

    expect(academy.saveModuleNotes).toHaveBeenCalledWith(
      'user-1',
      track.id,
      'mod-1',
      'Travei no caso base',
    );
    expect(events.publish).toHaveBeenCalledWith(
      DomainEvents.StudySessionLogged,
      expect.any(StudySessionLoggedEvent),
    );
    const published = (events.publish as jest.Mock).mock.calls[0][1] as StudySessionLoggedEvent;
    expect(published.session.projectId).toBe('proj-99');
    expect(published.session.durationMinutes).toBe(40);
    expect(res.state.diagnostics.blocked).toBe(true);
    expect(res.state.diagnostics.recommendedKind).toBe('active-break');
  });

  it('gera intervenção via IA com promptId academy.coping sem vazar base privada e usa fallback quando allowAi=false', async () => {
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
    const model = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
      }),
    } as unknown as Model<StudySessionDocument>;
    const gemini = {
      generateContent: jest.fn().mockResolvedValue(
        JSON.stringify({
          title: 'Micro-passo de recursão',
          durationMinutes: 2,
          intro: 'Vamos olhar só para o caso base primeiro.',
          steps: ['Escreva fatorial(0)', 'Teste fatorial(1) no papel'],
          workedExample: '',
          checkPrompt: 'O que impede a função de rodar para sempre?',
        }),
      ),
    } as unknown as GeminiService;

    const service = new AcademyFocusService(model, academy, gemini, {
      publish: jest.fn(),
    } as unknown as DomainEventBus);

    const aiRes = await service.requestCoping('user-1', track.id, 'mod-1', {
      kind: 'micro-exercise',
      symptom: 'Não sei por onde começar',
    });
    expect(aiRes.usedAi).toBe(true);
    expect(aiRes.intervention.title).toContain('Micro-passo');
    const [prompt, opts] = (gemini.generateContent as jest.Mock).mock.calls[0];
    expect(opts.promptId).toBe('academy.coping');
    expect(prompt).not.toContain('Segredo pessoal privado');

    const localTrack = makeTrack({ privacy: { ...DEFAULT_STUDY_PRIVACY, allowAi: false } });
    (academy.getById as jest.Mock).mockResolvedValue(localTrack);
    (gemini.generateContent as jest.Mock).mockClear();

    const localRes = await service.requestCoping('user-1', track.id, 'mod-1', {
      kind: 'worked-example',
    });
    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect(localRes.usedAi).toBe(false);
    expect(localRes.intervention.source).toBe('rule');
  });

  it.each([
    [false, false],
    [true, true],
  ])(
    'só envia os sinais de cansaço à IA com o histórico autorizado (%s)',
    async (shareStudyHistory, sent) => {
      const track = makeTrack({ privacy: { ...DEFAULT_STUDY_PRIVACY, shareStudyHistory } });
      const tired = wrapSession({
        _id: '507f1f77bcf86cd799439052',
        startedAt: now,
        endedAt: now,
        durationMinutes: 90,
        rpe: 9,
        stuckSignal: true,
      });
      const model = {
        find: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([tired]) }),
        }),
      } as unknown as Model<StudySessionDocument>;
      const gemini = { generateContent: jest.fn().mockResolvedValue('{}') } as unknown as GeminiService;
      const service = new AcademyFocusService(
        model,
        { getById: jest.fn().mockResolvedValue(track) } as unknown as AcademyService,
        gemini,
        { publish: jest.fn() } as unknown as DomainEventBus,
      );

      await service.requestCoping('user-1', track.id, 'mod-1', {});

      const [prompt] = (gemini.generateContent as jest.Mock).mock.calls[0];
      expect(prompt.includes('Travamento sinalizado')).toBe(sent);
    },
  );
});
