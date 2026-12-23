import { FlowAdvisorService } from '../../../../../src/tasks/services/cognitive/flow-advisor.service';
import {
  BIAS_MIN_SAMPLES,
  EstimationBiasService,
} from '../../../../../src/tasks/services/cognitive/estimation-bias.service';
import { SETTINGS_DEFAULTS } from '../../../../../src/settings/settings.defaults';

describe('FlowAdvisorService & EstimationBiasService (Fatia 3)', () => {
  it('classifica tarefas em anxious e bored e respeita dismissedSuggestions', async () => {
    const future = new Date(Date.now() + 3600_000);
    const taskRepository = {
      find: jest.fn().mockResolvedValue([
        {
          id: 't-anxious',
          name: 'Refatorar núcleo',
          status: 'todo',
          difficult: 5,
          pomodorosPlanned: 4,
          postponeCount: 0,
        },
        {
          id: 't-bored',
          name: 'Regar plantas',
          status: 'todo',
          kind: 'upkeep',
          recurrency: 'daily',
          difficult: 1,
          pomodorosPlanned: 1,
        },
        {
          id: 't-dismissed',
          name: 'Adiada mas dispensada',
          status: 'todo',
          difficult: 4,
          pomodorosPlanned: 2,
          postponeCount: 3,
        },
      ]),
    } as any;

    const settingsService = {
      getSettings: jest.fn().mockResolvedValue({
        ...SETTINGS_DEFAULTS,
        dismissedSuggestions: [{ key: 'flow:t-dismissed', until: future }],
      }),
    } as any;

    const advisor = new FlowAdvisorService(taskRepository, settingsService);
    const res = await advisor.getFlowHints('u1');

    expect(res.anxious.map((i) => i.taskId)).toEqual(['t-anxious']);
    expect(res.anxious[0].action).toBe('decompose');
    expect(res.bored.map((i) => i.taskId)).toEqual(['t-bored']);
    expect(res.bored[0].action).toBe('batch');
    expect(res.counts).toEqual({ anxious: 1, bored: 1, totalOpen: 3 });
  });

  it('calcula viés somente para tags com >= 3 amostras e delega apply/reset', async () => {
    const sessionModel = {
      find: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            taskId: 't1',
            kind: 'focus',
            actualSeconds: 50 * 60,
            completed: true,
            startedAt: '2026-12-18T10:00:00.000Z',
          },
          {
            taskId: 't2',
            kind: 'focus',
            actualSeconds: 50 * 60,
            completed: true,
            startedAt: '2026-12-18T10:30:00.000Z',
          },
          {
            taskId: 't3',
            kind: 'focus',
            actualSeconds: 50 * 60,
            completed: true,
            startedAt: '2026-12-18T11:00:00.000Z',
          },
          {
            taskId: 't4',
            kind: 'focus',
            actualSeconds: 25 * 60,
            completed: true,
            startedAt: '2026-12-18T15:00:00.000Z',
          },
        ]),
      }),
    } as any;

    const taskRepository = {
      find: jest.fn().mockResolvedValue([
        { id: 't1', pomodorosPlanned: 1, themeTag: ['escrita'] },
        { id: 't2', pomodorosPlanned: 1, themeTag: ['escrita'] },
        { id: 't3', pomodorosPlanned: 1, themeTag: ['escrita'] },
        { id: 't4', pomodorosPlanned: 1, themeTag: ['pouca-amostra'] },
      ]),
    } as any;

    const settingsService = {
      getSettings: jest.fn().mockResolvedValue({
        ...SETTINGS_DEFAULTS,
        pomodoroFocusMin: 25,
        learnedPreferences: {
          tagMultipliers: {},
          peakHour: null,
          preferredFocusMinutes: null,
          updatedAt: null,
        },
      }),
      applyLearnedPreference: jest.fn().mockResolvedValue({
        tagMultipliers: { escrita: 2 },
        peakHour: 10,
        preferredFocusMinutes: 44,
        updatedAt: 'now',
      }),
      resetLearnedPreferences: jest.fn().mockResolvedValue({
        tagMultipliers: {},
        peakHour: null,
        preferredFocusMinutes: null,
        updatedAt: null,
      }),
    } as any;

    const bias = new EstimationBiasService(taskRepository, sessionModel, settingsService, {
      distinct: async () => [],
    } as any);
    const report = await bias.getEstimationBias('u1');

    expect(report.minSamples).toBe(BIAS_MIN_SAMPLES);
    expect(report.categories).toHaveLength(1);
    expect(report.categories[0]).toMatchObject({
      tag: 'escrita',
      sampleSize: 3,
      avgEstimatedMinutes: 25,
      avgActualMinutes: 50,
      suggestedMultiplier: 2,
      label: '×2',
    });
    expect(report.observedPatterns.peakHour).toBe(10);

    await bias.applyPreference('u1', { tag: 'escrita', multiplier: 2 });
    expect(settingsService.applyLearnedPreference).toHaveBeenCalledWith('u1', {
      tag: 'escrita',
      multiplier: 2,
    });

    await bias.resetPreferences('u1');
    expect(settingsService.resetLearnedPreferences).toHaveBeenCalledWith('u1');
  });
});
