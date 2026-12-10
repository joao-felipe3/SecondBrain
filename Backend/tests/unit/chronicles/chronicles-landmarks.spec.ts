import { ChroniclesService } from '../../../src/chronicles/chronicles.service';
import { computeNarrativeLandmarks } from '../../../src/projects/services/planning/narrative-progress.util';

describe('Landmarks, Training Arcs & Chronicles (Fase 10, Fatia 6)', () => {
  it('computes 4 Acts for journey mode and 3 Acts for training-arc mode', () => {
    const journey = computeNarrativeLandmarks({
      projectId: 'p1',
      narrativeMode: 'journey',
      tasks: [
        { status: 'done' },
        { status: 'done' },
        { status: 'todo' },
        { status: 'todo' },
      ],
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
    expect(training.acts.map((a) => a.title)).toEqual([
      'Base',
      'Intensificação',
      'Prova com Boss Gate',
    ]);
    expect(training.currentActIndex).toBe(1);
  });

  function buildChronicles(geminiAvailable = false, geminiResponse = '{}') {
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
    const gemini = geminiAvailable
      ? { generateContent: jest.fn(async () => geminiResponse) }
      : undefined;

    const service = new ChroniclesService(
      entryModel as never,
      realmModel as never,
      entityModel as never,
      consistency as never,
      settingsService as never,
      gemini as never,
    );

    return { service, created, consistency, settingsService };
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

  it('records Mentor Scene adjusting real settings and Project Ending creating epilogue + relic', async () => {
    const { service, settingsService } = buildChronicles(false);

    const mentor = await service.recordMentorScene('default-user', {
      learned: 'Blocos Maker de manhã funcionam melhor',
      adjustment: 'Reduzir capacidade diária para 180 min',
      targetCapacityMinutes: 180,
      weightPreset: 'deep-work',
    });
    expect(settingsService.updateSettings).toHaveBeenCalledWith(
      'default-user',
      expect.objectContaining({
        dailyCapacityMinutes: 180,
        planWeightWave: 140,
      }),
    );
    expect(mentor.entry.kind).toBe('mentor-note');

    // Segunda Cena na mesma semana é bloqueada
    await expect(
      service.recordMentorScene('default-user', {
        learned: 'Outro',
        adjustment: 'Outro',
      }),
    ).rejects.toThrow(/semana/);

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
