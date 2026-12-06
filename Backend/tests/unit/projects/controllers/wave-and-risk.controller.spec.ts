import { AiRateLimitError, NotFoundError } from '@src/shared/errors';
import { WaveSliceTasksService } from '@src/projects/services/strategy/wave-slice-tasks.service';
import { Types } from 'mongoose';
import { WaveAndRiskController } from '@src/projects/controllers/wave-and-risk.controller';

describe('WaveAndRiskController', () => {
  let controller: WaveAndRiskController;
  let mockWaveService: any;
  let mockWaveDetailing: any;
  let mockLeafBuffer: any;
  let mockPaceService: any;
  let mockRiskService: any;
  let mockYearlyGoals: any;

  const validProjId = new Types.ObjectId().toHexString();

  beforeEach(() => {
    mockWaveService = {
      getWavesByProject: jest.fn().mockResolvedValue([{ id: 'w1' }]),
      createInitialWavesForProject: jest.fn().mockResolvedValue([{ id: 'w1' }]),
      updateWaveStatus: jest.fn().mockResolvedValue({ id: 'w1', status: 'planned' }),
      advanceToNextWave: jest.fn().mockResolvedValue({ id: 'w2' }),
      replanTaskDeadlines: jest.fn().mockResolvedValue({ updatedCount: 5, waveCount: 2 }),
    };

    mockRiskService = {
      getRisksByProject: jest.fn().mockResolvedValue([{ id: 'r1' }]),
      assessRisks: jest.fn().mockResolvedValue([{ id: 'r1' }]),
      getRisksBySeverity: jest.fn().mockResolvedValue([{ id: 'r1' }]),
      createRisk: jest.fn().mockResolvedValue({ id: 'r1' }),
      updateRisk: jest.fn().mockResolvedValue({ id: 'r1' }),
      deleteRisk: jest.fn().mockResolvedValue(true),
      getRiskStatistics: jest.fn().mockResolvedValue({ total: 1 }),
      getRiskInterventions: jest.fn().mockResolvedValue({
        summary: 'low risk',
        interventions: [{ recommendedAction: 'revisar', confidence: 0.9, description: 'Risco alto' }],
      }),
    };

    mockWaveDetailing = {
      getDetailItems: jest.fn().mockResolvedValue([
        { sliceId: 's1', node: { name: 'Anki', estimatedHours: 20 }, path: 'A > Anki', level: 2 },
        { sliceId: 's2', node: { name: 'Leitura', estimatedHours: 8 }, path: 'A > Leitura', level: 2 },
      ]),
      generateSliceTasks: jest.fn().mockResolvedValue({ tasks: [{ name: 'T1' }], sliceId: 's1' }),
      commitTasks: jest.fn().mockResolvedValue({ _id: 'w1', slices: [] }),
    };
    mockPaceService = { getOverview: jest.fn().mockResolvedValue({ forecast: {}, nextSteps: {} }) };
    mockLeafBuffer = { prefetch: jest.fn(), consume: jest.fn().mockResolvedValue(null) };

    mockYearlyGoals = { suggest: jest.fn().mockResolvedValue({ suggestions: [] }) };

    controller = new WaveAndRiskController(
      mockWaveService,
      mockWaveDetailing,
      new WaveSliceTasksService(mockWaveDetailing, mockLeafBuffer),
      mockRiskService,
      mockPaceService,
      {} as any,
      {} as any,
      {} as any,
      mockYearlyGoals,
    );
  });

  describe('metas por ano', () => {
    it('pede as sugestões à IA e traduz o limite de uso em 429', async () => {
      await expect(controller.suggestYearlyGoals(validProjId)).resolves.toEqual({ suggestions: [] });

      // o erro passa direto; quem responde 429 é o DomainErrorFilter (coberto no spec do filtro)
      const limit = new AiRateLimitError('limite', { retryAfterMs: 1000 });
      mockYearlyGoals.suggest.mockRejectedValueOnce(limit);
      await expect(controller.suggestYearlyGoals(validProjId)).rejects.toBe(limit);
    });
  });

  describe('ritmo & prazo', () => {
    it('delega a visão de ritmo ao PaceService', async () => {
      await expect(controller.getPace(validProjId)).resolves.toEqual({ forecast: {}, nextSteps: {} });
      expect(mockPaceService.getOverview).toHaveBeenCalledWith(validProjId);
    });
  });

  describe('detalhamento de onda', () => {
    it('lista as fatias da onda com o total de horas', async () => {
      const res = await controller.getWaveDetailItems(validProjId, 'w1');
      expect(res.total).toBe(2);
      expect(res.totalHours).toBe(28);
    });

    it('gera a fatia pedida e pré-carrega as próximas', async () => {
      const res = await controller.generateWaveSliceTasks(validProjId, 'w1', 's1', {
        prefetchSliceIds: ['s1', 's2'],
      });
      expect(res.tasks).toHaveLength(1);
      expect(mockWaveDetailing.generateSliceTasks).toHaveBeenCalledWith(validProjId, 'w1', 's1', {});
      // não pré-carrega a própria fatia
      expect(mockLeafBuffer.prefetch).toHaveBeenCalledTimes(1);
      expect(mockLeafBuffer.prefetch.mock.calls[0][0]).toContain(':s2:');
    });

    it('usa o resultado pré-carregado quando existe', async () => {
      mockLeafBuffer.consume.mockResolvedValueOnce({ tasks: [{ name: 'do buffer' }] });
      const res = await controller.generateWaveSliceTasks(validProjId, 'w1', 's2', {});
      expect(res.tasks).toEqual([{ name: 'do buffer' }]);
      expect(mockWaveDetailing.generateSliceTasks).not.toHaveBeenCalled();
    });

    it('limite do Gemini vira 429', async () => {
      const limit = new AiRateLimitError('quota', { retryAfterMs: 5000, isQuotaExceeded: true });
      mockWaveDetailing.generateSliceTasks.mockRejectedValueOnce(limit);
      await expect(controller.generateWaveSliceTasks(validProjId, 'w1', 's1', {})).rejects.toBe(limit);
    });

    it('commit repassa os re-baselines', async () => {
      await controller.commitWaveTasks(validProjId, 'w1', {
        sliceHours: [{ sliceId: 's1', hours: 24 }],
      });
      expect(mockWaveDetailing.commitTasks).toHaveBeenCalledWith(validProjId, 'w1', [
        { sliceId: 's1', hours: 24 },
      ]);
    });
  });

  describe('Rolling wave & risk endpoints', () => {
    it('should get waves, generate waves and replan deadlines', async () => {
      const waves = await controller.getWaves(validProjId);
      expect(waves.length).toBe(1);

      const generated = await controller.generateWaves(validProjId);
      expect(generated.length).toBe(1);
      expect(mockWaveService.createInitialWavesForProject).toHaveBeenCalledWith(validProjId);

      const replanned = await controller.replanTaskDeadlines(validProjId);
      expect(replanned.updatedCount).toBe(5);
    });

    it('lança NotFoundError (404) quando o projeto não existe em generateWaves', async () => {
      mockWaveService.createInitialWavesForProject.mockResolvedValueOnce(null);

      await expect(controller.generateWaves(validProjId)).rejects.toThrow(NotFoundError);
    });

    it('should update wave and advance wave', async () => {
      const updated = await controller.updateWave(validProjId, 'w1', { status: 'planned' } as any);
      expect(updated).toBeDefined();

      const advanced = await controller.advanceWave(validProjId);
      expect(advanced).toBeDefined();
    });

    it('should CRUD risks and fetch risk stats/interventions', async () => {
      const risks = await controller.getRisks(validProjId);
      expect(risks.length).toBe(1);

      const assessed = await controller.assessRisks(validProjId, { projectDescription: 'Desc' });
      expect(assessed.length).toBe(1);

      const assessedFallback = await controller.assessRisks(validProjId, {});
      expect(assessedFallback.length).toBe(1);

      const bySev = await controller.getRisksBySeverity(validProjId, 'HIGH' as any);
      expect(bySev.length).toBe(1);

      const created = await controller.createRisk(validProjId, { title: 'Risk 1' } as any);
      expect(created).toBeDefined();

      const updated = await controller.updateRisk(validProjId, 'r1', { title: 'Updated' } as any);
      expect(updated).toBeDefined();

      const deleted = await controller.deleteRisk(validProjId, 'r1');
      expect(deleted.message).toBeDefined();

      const stats = await controller.getRiskStatistics(validProjId);
      expect(stats.total).toBe(1);

      const interventions = await controller.getRiskInterventions(validProjId);
      expect(interventions.interventions.length).toBe(1);
    });

    it('deixa o erro do serviço passar sem virar 500 (os filtros globais escolhem o status)', async () => {
      const err = new NotFoundError('Projeto não encontrado');
      mockWaveService.getWavesByProject.mockRejectedValueOnce(err);
      await expect(controller.getWaves(validProjId)).rejects.toBe(err);

      mockWaveService.updateWaveStatus.mockRejectedValueOnce(err);
      await expect(controller.updateWave(validProjId, 'w1', {} as any)).rejects.toBe(err);

      mockWaveService.advanceToNextWave.mockRejectedValueOnce(err);
      await expect(controller.advanceWave(validProjId)).rejects.toBe(err);

      mockWaveService.replanTaskDeadlines.mockRejectedValueOnce(err);
      await expect(controller.replanTaskDeadlines(validProjId)).rejects.toBe(err);

      mockRiskService.getRisksByProject.mockRejectedValueOnce(err);
      await expect(controller.getRisks(validProjId)).rejects.toBe(err);

      mockRiskService.assessRisks.mockRejectedValueOnce(err);
      await expect(controller.assessRisks(validProjId, {})).rejects.toBe(err);

      mockRiskService.getRisksBySeverity.mockRejectedValueOnce(err);
      await expect(controller.getRisksBySeverity(validProjId, 'LOW' as any)).rejects.toBe(err);

      mockRiskService.createRisk.mockRejectedValueOnce(err);
      await expect(controller.createRisk(validProjId, {} as any)).rejects.toBe(err);

      mockRiskService.updateRisk.mockRejectedValueOnce(err);
      await expect(controller.updateRisk(validProjId, 'r1', {} as any)).rejects.toBe(err);

      mockRiskService.deleteRisk.mockRejectedValueOnce(err);
      await expect(controller.deleteRisk(validProjId, 'r1')).rejects.toBe(err);

      mockRiskService.getRiskStatistics.mockRejectedValueOnce(err);
      await expect(controller.getRiskStatistics(validProjId)).rejects.toBe(err);

      mockRiskService.getRiskInterventions.mockRejectedValueOnce(err);
      await expect(controller.getRiskInterventions(validProjId)).rejects.toBe(err);
    });
  });
});
