import { SignalClassifierService } from '../../../src/monitoring/services/signal-classifier.service';

function makeMocks(overrides?: {
  usedToday?: number;
  maxPerDay?: number;
  recentCorrections?: Array<{ sanitizedText: string; classification: string }>;
  geminiResult?: string | Error;
}) {
  const execMock = jest.fn().mockResolvedValue(overrides?.recentCorrections ?? []);
  const leanMock = jest.fn().mockReturnValue({ exec: execMock });
  const selectMock = jest.fn().mockReturnValue({ lean: leanMock });
  const limitMock = jest.fn().mockReturnValue({ select: selectMock });
  const sortMock = jest.fn().mockReturnValue({ limit: limitMock });
  const findMock = jest.fn().mockReturnValue({ sort: sortMock });

  const signalModel = {
    countDocuments: jest.fn().mockResolvedValue(overrides?.usedToday ?? 0),
    find: findMock,
  } as any;

  const settingsService = {
    getSettings: jest.fn().mockResolvedValue({
      monitoringAiMaxPerDay: overrides?.maxPerDay ?? 20,
    }),
  } as any;

  const tasks = {
    findById: jest.fn().mockResolvedValue(null),
    findOne: jest.fn().mockResolvedValue({ name: 'Implementar Fase 11', project: 'proj-1' }),
  } as any;

  const projects = {
    findById: jest.fn().mockResolvedValue({ name: 'SecondBrain' }),
  } as any;

  const gemini = {
    generateContent: jest.fn().mockImplementation(async () => {
      if (overrides?.geminiResult instanceof Error) {
        throw overrides.geminiResult;
      }
      return (
        overrides?.geminiResult ??
        JSON.stringify({
          classification: 'productive',
          confidence: 0.91,
          rationale: 'Código diretamente ligado à tarefa ativa.',
        })
      );
    }),
  } as any;

  const service = new SignalClassifierService(signalModel, settingsService, tasks, projects, gemini);

  return { service, gemini, signalModel };
}

describe('SignalClassifierService (Fatia 2)', () => {
  it('pula a IA quando allowAi é false e usa fallback heurístico', async () => {
    const { service, gemini } = makeMocks();
    const res = await service.classify({
      userId: 'u1',
      sanitizedText: 'Escrevendo testes no VS Code',
      appOrSite: 'vscode',
      allowAi: false,
      dayKey: '2026-12-12',
    });

    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect(res.classificationSource).toBe('heuristic');
    expect(res.classification).toBe('productive');
  });

  it('respeita a cota diária monitoringAiMaxPerDay e evita chamada ao Gemini', async () => {
    const { service, gemini } = makeMocks({ usedToday: 20, maxPerDay: 20 });
    const res = await service.classify({
      userId: 'u1',
      sanitizedText: 'Lendo documentação técnica',
      allowAi: true,
      dayKey: '2026-12-12',
    });

    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect(res.classificationSource).toBe('heuristic');
  });

  it('injeta correções recentes (user-corrected) no prompt da IA', async () => {
    const { service, gemini } = makeMocks({
      recentCorrections: [
        { sanitizedText: 'Assistindo aula de inglês no YouTube', classification: 'productive' },
      ],
    });

    const res = await service.classify({
      userId: 'u1',
      sanitizedText: 'Assistindo vídeo de gramática no YouTube',
      appOrSite: 'youtube.com',
      allowAi: true,
      dayKey: '2026-12-12',
    });

    expect(gemini.generateContent).toHaveBeenCalledTimes(1);
    const [promptArg, optsArg] = gemini.generateContent.mock.calls[0];
    expect(promptArg).toContain('Assistindo aula de inglês no YouTube');
    expect(promptArg).toContain('SecondBrain');
    expect(optsArg.promptId).toBe('monitoring.classify-signal');
    expect(res).toEqual({
      classification: 'productive',
      confidence: 0.91,
      rationale: 'Código diretamente ligado à tarefa ativa.',
      classificationSource: 'ai',
    });
  });

  it('faz fallback heurístico quando o JSON retornado pela IA é inválido no Zod', async () => {
    const { service, gemini } = makeMocks({
      geminiResult: JSON.stringify({
        classification: 'invalid-label',
        confidence: 5,
        rationale: '',
      }),
    });

    const res = await service.classify({
      userId: 'u1',
      sanitizedText: 'Vendo reels no Instagram',
      appOrSite: 'instagram.com',
      allowAi: true,
      dayKey: '2026-12-12',
    });

    expect(gemini.generateContent).toHaveBeenCalledTimes(2);
    expect(res.classificationSource).toBe('heuristic');
    expect(res.classification).toBe('distracted');
  });
});
