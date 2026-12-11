import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { RiskService } from '@src/projects/services/execution/risk.service';
import {
  RiskProjectService,
  currentWaveOf,
  mitigationTaskName,
} from '@src/projects/services/execution/risk-project.service';
import {
  RISK_CONTEXT_MAX_PACKAGES,
  riskContextBlock,
  type RiskProjectContext,
} from '@src/projects/services/execution/utils/risk-context.util';
import { buildRiskAssessmentPrompt } from '@src/ai/prompts/tasks/risk.prompts';
import { InMemoryProjectRepository } from '../../../helpers/repositories';

const oneProject = (id: string, fields: Record<string, unknown>) => {
  const projects = new InMemoryProjectRepository();
  projects.seed({ ...fields, id });
  return projects;
};

const projectId = new Types.ObjectId().toHexString();

const context: RiskProjectContext = {
  name: 'Aprender Chinês',
  description: 'Chegar ao HSK 4',
  smart: {
    summary: 'Alcançar o HSK 4 até 30/06/2030',
    deadline: '2030-06-30T12:00:00.000Z',
    weeklyHours: 5,
    effortHours: 1200,
  },
  waves: { total: 40, current: 2 },
  packages: [
    { name: 'Domínio do Pinyin', hours: 30 },
    { name: 'Prática de Fala Situacional', hours: 60 },
  ],
  pace: { status: 'late', remainingHours: 1114, weeklyPlanned: 5, weeklyActual: 3.5, slackWeeks: -12 },
};

const research = { contextFor: jest.fn().mockResolvedValue(null) };

describe('riskContextBlock + prompt', () => {
  it('descreve o projeto real: nome, SMART, ritmo e pacotes', () => {
    const text = riskContextBlock(context);
    expect(text).toContain('Projeto: Aprender Chinês');
    expect(text).toContain('Objetivo SMART: Alcançar o HSK 4 até 30/06/2030');
    expect(text).toContain('Prazo: 2030-06-30');
    expect(text).toContain('5 h/semana');
    expect(text).toContain('1200 h');
    expect(text).toContain('onda atual 2');
    expect(text).toContain('situação atrasado');
    expect(text).toContain('12 semanas de atraso');
    // pacotes do maior para o menor
    expect(text.indexOf('Prática de Fala')).toBeLessThan(text.indexOf('Domínio do Pinyin'));

    const prompt = buildRiskAssessmentPrompt(text);
    expect(prompt).toContain('Aprender Chinês');
    expect(prompt).toContain('trigger');
    expect(prompt).not.toContain('Analisar riscos do projeto utilizando LLM');
  });

  it('limita a lista de pacotes e avisa quantos ficaram de fora', () => {
    const many = Array.from({ length: RISK_CONTEXT_MAX_PACKAGES + 3 }, (_, i) => ({
      name: `Pacote ${i}`,
      hours: i + 1,
    }));
    const text = riskContextBlock({ ...context, packages: many, pace: undefined });
    expect(text).toContain('e mais 3 pacotes menores');
    expect(text).not.toContain('Ritmo:');
  });
});

describe('helpers da ponte risco → projeto', () => {
  it('onda atual: a ativa, ou a primeira não concluída', () => {
    expect(
      currentWaveOf([{ status: 'completed' }, { status: 'active' }, { status: 'planned' }]),
    ).toEqual({
      status: 'active',
    });
    expect(
      currentWaveOf([
        { status: 'completed', n: 1 },
        { status: 'planned', n: 2 },
      ]),
    ).toEqual({
      status: 'planned',
      n: 2,
    });
    expect(currentWaveOf([{ status: 'completed' }])).toBeUndefined();
  });

  it('nome da tarefa: a ação, curta', () => {
    expect(mitigationTaskName('Marcar 3 sessões fixas', 'Risco')).toBe('Marcar 3 sessões fixas');
    expect(mitigationTaskName('', 'Abandonar o estudo')).toBe('Abandonar o estudo');
    expect(mitigationTaskName('x'.repeat(120), '').length).toBeLessThanOrEqual(90);
  });
});

describe('RiskService.assessRisks', () => {
  const aiResponse = JSON.stringify({
    risks: [
      {
        description: 'Abandonar o estudo por falta de progresso visível',
        trigger: 'Duas semanas sem sessão registrada',
        mitigationPlan: 'Marcar 3 sessões curtas na agenda',
        probability: 50,
        impact: 5,
      },
      { description: '   ' },
    ],
  });

  function setup(response = aiResponse) {
    const riskModel = {
      deleteMany: jest.fn().mockResolvedValue({ deletedCount: 4 }),
      create: jest.fn((doc: Record<string, unknown>) => Promise.resolve({ _id: 'r1', ...doc })),
    };
    const gemini = { generateContent: jest.fn().mockResolvedValue(response) };
    const bridge = {
      buildContext: jest.fn().mockResolvedValue(context),
      createMitigationTask: jest.fn(),
    };
    const service = new RiskService(riskModel as any, gemini as any, bridge as any, research as any);
    return { service, riskModel, gemini, bridge };
  }

  it('monta o prompt com o contexto do projeto e persiste gatilho, ação e origem "ai"', async () => {
    const { service, riskModel, gemini, bridge } = setup();
    const risks = await service.assessRisks(projectId, 'foco em conversação');

    expect(bridge.buildContext).toHaveBeenCalledWith(projectId, 'foco em conversação');
    const prompt = gemini.generateContent.mock.calls[0][0] as string;
    expect(prompt).toContain('Aprender Chinês');
    expect(prompt).toContain('Alcançar o HSK 4');
    expect(prompt).toContain('Domínio do Pinyin');

    expect(risks).toHaveLength(1); // a descrição em branco é descartada
    expect(riskModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        description: 'Abandonar o estudo por falta de progresso visível',
        trigger: 'Duas semanas sem sessão registrada',
        mitigationPlan: 'Marcar 3 sessões curtas na agenda',
        source: 'ai',
        severity: 'média',
      }),
    );
  });

  it('com a pesquisa de pré-mortem pedida, as causas reais entram no prompt como dado', async () => {
    research.contextFor.mockResolvedValueOnce({
      text: '<<<PESQUISA Desistência por falta de feedback PESQUISA>>>',
      sources: [],
    });
    const { service, gemini } = setup();
    await service.assessRisks(projectId, '', true);
    expect(research.contextFor).toHaveBeenCalledWith(projectId, 'premortem');
    const prompt = gemini.generateContent.mock.calls[0][0] as string;
    expect(prompt).toContain('Desistência por falta de feedback');
  });

  it('sem pedir, a pesquisa guardada não é usada', async () => {
    research.contextFor.mockClear();
    const { service } = setup();
    await service.assessRisks(projectId);
    expect(research.contextFor).not.toHaveBeenCalled();
  });

  it('reavaliar substitui só os riscos de IA ainda não tratados', async () => {
    const { service, riskModel } = setup();
    await service.assessRisks(projectId);
    const filter = riskModel.deleteMany.mock.calls[0][0];
    expect(filter).toMatchObject({
      status: 'identificado',
      $or: [{ source: 'ai' }, { source: { $exists: false } }],
    });
    expect(String(filter.projectId)).toBe(projectId);
    expect(filter.taskId).toEqual({ $in: [null, undefined] });
  });

  it('resposta vazia ou inválida não apaga os riscos existentes', async () => {
    const empty = setup(JSON.stringify({ risks: [] }));
    await expect(empty.service.assessRisks(projectId)).resolves.toEqual([]);
    expect(empty.riskModel.deleteMany).not.toHaveBeenCalled();

    const broken = setup('não é JSON');
    await expect(broken.service.assessRisks(projectId)).resolves.toEqual([]);
    expect(broken.riskModel.deleteMany).not.toHaveBeenCalled();
  });
});

describe('RiskService.createMitigationTask', () => {
  it('cria a tarefa pela ponte e marca o risco como "mitigando"', async () => {
    const risk = {
      _id: 'r1',
      projectId: new Types.ObjectId(projectId),
      description: 'Abandonar',
      trigger: 'Duas semanas paradas',
      mitigationPlan: 'Marcar sessões',
    };
    const riskModel = {
      findById: jest.fn().mockReturnValue({ exec: () => Promise.resolve(risk) }),
      findByIdAndUpdate: jest.fn().mockReturnValue({
        exec: () => Promise.resolve({ ...risk, status: 'mitigando', taskId: 't9' }),
      }),
    };
    const bridge = {
      createMitigationTask: jest.fn().mockResolvedValue({ taskId: 't9', waveNumber: 2 }),
    };
    const service = new RiskService(riskModel as any, {} as any, bridge as any, research as any);

    const result = await service.createMitigationTask(projectId, 'r1');

    expect(bridge.createMitigationTask).toHaveBeenCalledWith(projectId, {
      description: 'Abandonar',
      trigger: 'Duas semanas paradas',
      mitigationPlan: 'Marcar sessões',
    });
    expect(riskModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'r1',
      { $set: { taskId: 't9', status: 'mitigando' } },
      { returnDocument: 'after' },
    );
    expect(result).toMatchObject({ taskId: 't9', waveNumber: 2 });
  });

  it('risco de outro projeto → 404', async () => {
    const riskModel = {
      findById: jest.fn().mockReturnValue({
        exec: () => Promise.resolve({ projectId: new Types.ObjectId() }),
      }),
    };
    const service = new RiskService(riskModel as any, {} as any, {} as any, research as any);
    await expect(service.createMitigationTask(projectId, 'r1')).rejects.toThrow(NotFoundException);
  });
});

describe('RiskProjectService', () => {
  const lean = (data: unknown) => ({
    lean: () => Promise.resolve(data),
    sort: () => ({ lean: () => Promise.resolve(data) }),
  });
  const waves = [
    { _id: new Types.ObjectId(), waveNumber: 1, status: 'completed' },
    { _id: new Types.ObjectId(), waveNumber: 2, status: 'active' },
    { _id: new Types.ObjectId(), waveNumber: 3, status: 'planned' },
  ];

  function setup() {
    const projectModel = oneProject(projectId, {
      name: 'Aprender Chinês',
      smartObjective: { summary: 'HSK 4', weeklyHours: 5, effort: { likelyHours: 1200 } },
      deadline: new Date('2030-06-30T12:00:00Z'),
    });
    const wbsNodeModel = {
      find: () =>
        lean([
          { _id: 'root', name: 'Chinês' },
          { _id: 'p1', name: 'Pinyin', parentId: 'root', estimatedHours: 30 },
        ]),
    };
    const waveModel = { find: () => lean(waves), updateOne: jest.fn().mockResolvedValue({}) };
    const tasksService = {
      create: jest.fn().mockResolvedValue({ _id: new Types.ObjectId() }),
      markAsPrevention: jest.fn().mockResolvedValue(undefined),
    };
    const paceService = {
      getOverview: jest.fn().mockResolvedValue({
        forecast: {
          status: 'tight',
          remainingHours: 900,
          weeklyPlanned: 5,
          weeklyActual: null,
          slackWeeksActual: null,
          slackWeeksPlanned: 1.5,
        },
      }),
    };
    const service = new RiskProjectService(
      projectModel,
      wbsNodeModel as any,
      waveModel as any,
      tasksService as any,
      paceService as any,
    );
    return { service, waveModel, tasksService, paceService };
  }

  it('monta o contexto com SMART, pacotes folha, onda atual e ritmo', async () => {
    const { service } = setup();
    const ctx = await service.buildContext(projectId);
    expect(ctx).toMatchObject({
      name: 'Aprender Chinês',
      smart: { summary: 'HSK 4', weeklyHours: 5, effortHours: 1200 },
      waves: { total: 3, current: 2 },
      packages: [{ name: 'Pinyin', hours: 30 }],
      pace: { status: 'tight', remainingHours: 900, slackWeeks: 1.5 },
    });
    expect(ctx?.smart?.deadline).toContain('2030-06-30');
  });

  it('sem ritmo disponível, o contexto sai mesmo assim', async () => {
    const { service, paceService } = setup();
    paceService.getOverview.mockRejectedValueOnce(new Error('sem dados'));
    const ctx = await service.buildContext(projectId);
    expect(ctx?.pace).toBeUndefined();
    expect(ctx?.name).toBe('Aprender Chinês');
  });

  it('id inválido → sem contexto', async () => {
    const { service } = setup();
    await expect(service.buildContext('xyz')).resolves.toBeNull();
  });

  it('a tarefa de mitigação entra na onda atual', async () => {
    const { service, tasksService, waveModel } = setup();
    const result = await service.createMitigationTask(projectId, {
      description: 'Abandonar',
      trigger: 'Duas semanas paradas',
      mitigationPlan: 'Marcar 3 sessões',
    });

    expect(tasksService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Marcar 3 sessões',
        project: projectId,
        waveId: String(waves[1]._id),
        description: expect.stringContaining('Sinal de alerta: Duas semanas paradas'),
      }),
    );
    expect(waveModel.updateOne).toHaveBeenCalledWith(
      { _id: waves[1]._id },
      { $addToSet: { taskIds: expect.anything() } },
    );
    expect(result.waveNumber).toBe(2);
    const created = await tasksService.create.mock.results[0].value;
    expect(tasksService.markAsPrevention).toHaveBeenCalledWith(String(created._id));
  });
});
