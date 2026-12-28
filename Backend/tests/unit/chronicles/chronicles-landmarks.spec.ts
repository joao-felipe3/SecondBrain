import { Logger } from '@nestjs/common';
import { ChroniclesService } from '../../../src/chronicles/chronicles.service';
import { computeNarrativeLandmarks } from '../../../src/projects/services/planning/narrative-progress.util';

describe('Landmarks, Training Arcs & Chronicles (Fase 10, Fatia 6)', () => {
  it('computes 4 Acts for journey mode and 3 Acts for training-arc mode', () => {
    const journey = computeNarrativeLandmarks({
      projectId: 'p1',
      narrativeMode: 'journey',
      tasks: [{ status: 'done' }, { status: 'done' }, { status: 'todo' }, { status: 'todo' }],
    });
    expect(journey.acts).toHaveLength(4);
    expect(journey.acts.map((a) => a.title)).toEqual([
      'Chamado',
      'Provações',
      'Transformação',
      'Resultado',
    ]);
    expect(journey.currentActIndex).toBe(2);

    const training = computeNarrativeLandmarks({
      projectId: 'p2',
      narrativeMode: 'training-arc',
      tasks: [{ status: 'done' }, { status: 'todo' }, { status: 'todo' }],
    });
    expect(training.acts).toHaveLength(3);
    expect(training.acts.map((a) => a.title)).toEqual(['Base', 'Intensificação', 'Prova com Boss Gate']);
    expect(training.currentActIndex).toBe(1);
  });

  function buildChronicles(
    geminiAvailable = false,
    geminiResponse: string | Error | Array<string | Error> = '{}',
  ) {
    const created: Array<Record<string, unknown>> = [];
    const entryModel = {
      find: jest.fn(() => ({
        sort: () => ({ limit: () => ({ lean: () => ({ exec: async () => created }) }) }),
      })),
      findOne: jest.fn(() => ({
        lean: () => ({ exec: async () => created.find((e) => e.kind === 'mentor-note') ?? null }),
      })),
      create: jest.fn(async (doc: Record<string, unknown>) => {
        created.push(doc);
        return doc;
      }),
    };
    const realmModel = {
      find: jest.fn(() => ({
        limit: () => ({
          lean: () => ({
            exec: async () => [{ realmName: 'Cidadela do Código', faction: 'Ordem' }],
          }),
        }),
      })),
    };
    const entityModel = {
      find: jest.fn(() => ({
        sort: () => ({
          limit: () => ({
            lean: () => ({
              exec: async () => [{ narrativeTitle: 'Golem de Testes' }],
            }),
          }),
        }),
      })),
    };
    const consistency = {
      settleStreak: jest.fn(async () => ({ current: 9, best: 14 })),
    };
    const settingsService = {
      getSettings: jest.fn(async () => ({})),
      updateSettings: jest.fn(async () => ({})),
    };
    const responses = Array.isArray(geminiResponse) ? [...geminiResponse] : [geminiResponse];
    const gemini = geminiAvailable
      ? {
          generateContent: jest.fn(async () => {
            const next = responses.length > 1 ? responses.shift()! : responses[0];
            if (next instanceof Error) throw next;
            return next;
          }),
        }
      : undefined;

    const service = new ChroniclesService(
      entryModel as never,
      realmModel as never,
      entityModel as never,
      consistency as never,
      settingsService as never,
      gemini as never,
    );

    return { service, created, consistency, settingsService, gemini };
  }

  it('generates Bard weekly chronicle via mocked AI and falls back locally when AI fails', async () => {
    const aiPayload = JSON.stringify({
      title: 'Balada da Cidadela',
      narrative: 'O herói derrotou o Golem de Testes com maestria.',
      highlight: '9 dias de chama contínua',
    });
    const ai = buildChronicles(true, aiPayload);
    const aiEntry = await ai.service.generateBardWeekly('default-user');
    expect(aiEntry.generationSource).toBe('ai');
    expect(aiEntry.title).toBe('Balada da Cidadela');
    expect(ai.consistency.settleStreak).toHaveBeenCalledTimes(1);

    const local = buildChronicles(false);
    const localEntry = await local.service.generateBardWeekly('default-user');
    expect(localEntry.generationSource).toBe('local');
    expect(localEntry.body).toContain('Golem de Testes');
    expect(localEntry.body).toContain('9 dias');
  });

  it('aceita JSON cercado em markdown, tenta 1 vez em resposta torta e registra aviso ao cair na reserva', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const fenced = buildChronicles(
        true,
        `Aqui está a crônica:\n\`\`\`json\n${JSON.stringify({
          title: 'Balada do Fogo',
          narrative: 'A forja ficou acesa mesmo sob a névoa.',
          highlight: '9 dias seguidos',
        })}\n\`\`\``,
      );
      const fencedEntry = await fenced.service.generateBardWeekly('default-user');
      expect(fencedEntry.generationSource).toBe('ai');
      expect(fencedEntry.title).toBe('Balada do Fogo');
      expect(fenced.gemini!.generateContent).toHaveBeenCalledTimes(1);

      const retried = buildChronicles(true, [
        '{"title": "incompleto"}',
        JSON.stringify({
          title: 'Balada Corrigida',
          narrative: 'Na segunda tentativa o verso fechou.',
          highlight: 'Golem de Testes',
        }),
      ]);
      const retriedEntry = await retried.service.generateBardWeekly('default-user');
      expect(retriedEntry.generationSource).toBe('ai');
      expect(retriedEntry.title).toBe('Balada Corrigida');
      expect(retried.gemini!.generateContent).toHaveBeenCalledTimes(2);

      const broken = buildChronicles(true, ['não é json', 'continua sem json']);
      const fallbackEntry = await broken.service.generateBardWeekly('default-user');
      expect(fallbackEntry.generationSource).toBe('local');
      expect(broken.gemini!.generateContent).toHaveBeenCalledTimes(2);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('reserva local'));
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('records Project Ending creating epilogue + relic', async () => {
    const { service } = buildChronicles(false);

    const ending = await service.recordProjectEnding('default-user', {
      projectId: 'p-1',
      projectName: 'SecondBrain',
      endingChoice: 'legacy',
    });
    expect(ending.epilogue.kind).toBe('epilogue');
    expect(ending.relic.kind).toBe('relic');
    expect(ending.relic.title).toContain('Selo da Guilda Eterna');
  });
});
