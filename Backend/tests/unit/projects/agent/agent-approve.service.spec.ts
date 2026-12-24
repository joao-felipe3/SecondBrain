import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AgentApproveService } from '../../../../src/projects/agent/agent-approve.service';
import { AgentController } from '../../../../src/projects/agent/agent.controller';
import { AgentRunStore } from '../../../../src/projects/agent/agent-run.store';
import type { AgentRunData } from '../../../../src/projects/agent/agent.types';

const pid = '6b15fcc58ab09ab00647b03b';
const nodes = [{ name: 'Entrega', children: [{ name: 'Pacote', estimatedHours: 40 }] }];

class MemoryStore extends AgentRunStore {
  run!: AgentRunData;
  saves = 0;
  create = jest.fn();
  findOpen = jest.fn();
  interruptRunning = jest.fn();
  async get(id: string) {
    return id === this.run.id ? structuredClone(this.run) : null;
  }
  async save(run: AgentRunData) {
    this.saves++;
    this.run = structuredClone(run);
  }
}

function setup(overrides: Partial<AgentRunData> = {}) {
  const store = new MemoryStore();
  store.run = {
    id: 'run1',
    projectId: pid,
    status: 'ready',
    input: {},
    steps: [],
    draft: {
      smart: { summary: 'Objetivo', deadline: '2027-03-01T12:00:00.000Z', weeklyHours: 10 },
      wbs: { nodes },
      risks: {
        risks: [
          {
            description: 'Perder o ritmo',
            probability: 60,
            impact: 4,
            mitigationPlan: 'Rotina',
            suggestedResponse: 'mitigate',
          },
          { description: 'Material ruim', probability: 30, impact: 2 },
        ],
      },
    },
    applied: [],
    spent: { calls: 3, searches: 0 },
    limits: { maxCalls: 20, maxSearches: 1 },
    ...overrides,
  };
  const calls: string[] = [];
  const projects = {
    update: jest.fn(async () => void calls.push('smart')),
    findOne: jest.fn().mockResolvedValue({ _id: pid }),
  };
  const wbs = { saveWBS: jest.fn(async () => void calls.push('wbs')) };
  const validation = { validateTree: jest.fn().mockReturnValue({ valid: true, violations: [] }) };
  const waves = { createInitialWavesForProject: jest.fn(async () => void calls.push('waves')) };
  const risks = {
    createRisk: jest.fn(async () => void calls.push('risk')),
    getRisksByProject: jest.fn().mockResolvedValue([] as Array<{ description: string }>),
  };
  const materials = {
    assertWebSourceCapacity: jest.fn().mockResolvedValue(undefined),
    addWebSource: jest.fn().mockResolvedValue({ _id: 'source-material' }),
  };
  const journey = {
    id: 'journey',
    run: jest.fn(),
    apply: jest.fn(async () => void calls.push('journey')),
  };
  const service = new AgentApproveService(
    store,
    projects as never,
    wbs as never,
    validation as never,
    waves as never,
    risks as never,
    materials as never,
    [journey],
  );
  return { service, store, projects, wbs, validation, waves, risks, materials, journey, calls };
}

describe('AgentApproveService', () => {
  it('grava na ordem SMART, WBS, ondas e riscos escolhidos, e marca o que foi gravado', async () => {
    const { service, calls, projects, wbs, risks, store } = setup();
    const run = await service.approve(pid, 'run1', { smart: true, wbs: true, waves: true, risks: [1] });
    expect(calls).toEqual(['smart', 'wbs', 'waves', 'risk']);
    expect(run.status).toBe('approved');
    expect(run.applied).toEqual(['smart', 'wbs', 'waves', 'risk:1']);
    expect(store.run.status).toBe('approved');
    // o prazo do projeto acompanha o do SMART
    expect(projects.update).toHaveBeenCalledWith(pid, {
      smartObjective: expect.objectContaining({ weeklyHours: 10 }),
      deadline: new Date('2027-03-01T12:00:00.000Z'),
    });
    expect(wbs.saveWBS).toHaveBeenCalledWith(pid, nodes);
    expect(risks.createRisk).toHaveBeenCalledWith(
      pid,
      expect.objectContaining({ description: 'Material ruim', status: 'identificado' }),
      'ai',
      expect.anything(),
    );
  });

  it('só grava as seções escolhidas: sem nada marcado, não toca no projeto', async () => {
    const { service, calls } = setup();
    const run = await service.approve(pid, 'run1', {});
    expect(calls).toEqual([]);
    expect(run.status).toBe('approved');
    expect(run.applied).toEqual([]);
  });

  it('a WBS editada na revisão vale mais que a do rascunho, e passa pela regra 8/80', async () => {
    const { service, wbs, validation } = setup();
    const edited = [{ name: 'Editada', children: [{ name: 'P', estimatedHours: 20 }] }];
    await service.approve(pid, 'run1', { smart: true, wbs: true, wbsNodes: edited as never });
    expect(wbs.saveWBS).toHaveBeenCalledWith(pid, edited);
    expect(validation.validateTree).toHaveBeenCalledWith(edited);

    const again = setup();
    again.validation.validateTree.mockReturnValue({ valid: false, violations: [{ valid: false }] });
    await expect(
      again.service.approve(pid, 'run1', { smart: true, wbs: true, wbsNodes: edited as never }),
    ).rejects.toThrow(/8\/80/);
    expect(again.calls).toEqual([]);
  });

  it('se uma gravação falha no meio, aprovar de novo pula o que já foi gravado', async () => {
    const { service, store, waves, wbs, projects } = setup();
    waves.createInitialWavesForProject.mockRejectedValueOnce(new Error('banco caiu'));
    await expect(service.approve(pid, 'run1', { smart: true, wbs: true, waves: true })).rejects.toThrow(
      'banco caiu',
    );
    expect(store.run.status).toBe('ready');
    expect(store.run.applied).toEqual(['smart', 'wbs']);

    await service.approve(pid, 'run1', { smart: true, wbs: true, waves: true });
    expect(projects.update).toHaveBeenCalledTimes(1);
    expect(wbs.saveWBS).toHaveBeenCalledTimes(1);
    expect(waves.createInitialWavesForProject).toHaveBeenCalledTimes(2);
    expect(store.run.status).toBe('approved');
  });

  it('confere o pedido antes de gravar qualquer coisa', async () => {
    const { service, calls } = setup();
    await expect(service.approve(pid, 'run1', { wbs: true })).rejects.toThrow(/SMART/);
    await expect(service.approve(pid, 'run1', { smart: true, waves: true })).rejects.toThrow(/WBS/);
    await expect(service.approve(pid, 'run1', { risks: [5] })).rejects.toThrow(/não existe/);
    expect(calls).toEqual([]);
  });

  it('só indexa fontes web presentes no rascunho e escolhidas pelo usuário', async () => {
    const research = {
      summary: 'Trilha e guias.',
      cached: false,
      sources: [
        { title: 'Guia A', url: 'https://registered.example/a', text: 'Texto A'.repeat(40) },
        { title: 'Guia B', url: 'https://registered.example/b', error: 'não foi possível baixar' },
      ],
    };
    const { service, materials, store } = setup({ draft: { autonomousResearch: research } });
    const run = await service.approve(pid, 'run1', { webSources: [research.sources[0].url] });
    expect(materials.addWebSource).toHaveBeenCalledWith(pid, {
      title: 'Guia A',
      url: 'https://registered.example/a',
      text: 'Texto A'.repeat(40),
    });
    expect(materials.assertWebSourceCapacity).toHaveBeenCalledWith(pid, [
      'https://registered.example/a',
    ]);
    expect(run.applied).toContain('web-source:0');
    expect(store.run.status).toBe('approved');
  });

  it('recusa URL escrita pelo cliente que não esteja registrada e indexável no rascunho', async () => {
    const { service, materials, calls } = setup({
      draft: {
        autonomousResearch: {
          sources: [{ title: 'Guia A', url: 'https://registered.example/a', error: 'falhou' }],
        },
      },
    });
    await expect(
      service.approve(pid, 'run1', { webSources: ['https://invented.example/'] }),
    ).rejects.toThrow(/não está disponível/);
    expect(materials.addWebSource).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('só aprova um rascunho pronto e do próprio projeto', async () => {
    for (const status of ['running', 'needs_attention', 'approved', 'discarded'] as const) {
      const { service } = setup({ status });
      await expect(service.approve(pid, 'run1', { smart: true })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
    const { service } = setup();
    await expect(service.approve('6b15fcc58ab09ab00647b0ff', 'run1', {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.approve(pid, 'outra', {})).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('AgentController', () => {
  const make = (project: unknown = { _id: pid }) => {
    const projects = { findOne: jest.fn().mockResolvedValue(project) };
    const runs = {
      start: jest.fn().mockResolvedValue({ id: 'r' }),
      current: jest.fn().mockResolvedValue(null),
      get: jest.fn().mockResolvedValue({ id: 'r' }),
      resume: jest.fn().mockResolvedValue({ id: 'r' }),
      discard: jest.fn().mockResolvedValue({ id: 'r' }),
    };
    const approvals = { approve: jest.fn().mockResolvedValue({ id: 'r' }) };
    const deepResearch = { status: jest.fn().mockResolvedValue({ available: false, reason: 'teto' }) };
    return {
      controller: new AgentController(
        projects as never,
        runs as never,
        approvals as never,
        deepResearch as never,
      ),
      runs,
      approvals,
    };
  };

  it('inicia só com o que o usuário mandou, com os opcionais desligados por padrão', async () => {
    const { controller, runs } = make();
    await controller.start(pid, { answers: ['a'], calibrate: true });
    expect(runs.start).toHaveBeenCalledWith(pid, {
      answers: ['a'],
      useResearch: false,
      useAutonomousResearch: false,
      useDeepResearch: false,
      calibrate: true,
    });
    await controller.start(pid, {});
    expect(runs.start).toHaveBeenLastCalledWith(pid, {
      useResearch: false,
      useAutonomousResearch: false,
      useDeepResearch: false,
      calibrate: false,
    });
  });

  it('a Pesquisa Profunda marcada na tela chega à execução', async () => {
    const { controller, runs } = make();
    await controller.start(pid, { useAutonomousResearch: true, useDeepResearch: true });
    expect(runs.start).toHaveBeenCalledWith(pid, expect.objectContaining({ useDeepResearch: true }));
    expect(await controller.deepResearchStatus()).toEqual({ available: false, reason: 'teto' });
  });

  it('manda à tela só a prévia das páginas lidas; o rascunho guardado fica inteiro', async () => {
    const { controller, runs } = make();
    const stored = {
      id: 'r',
      draft: {
        smart: { summary: 's' },
        autonomousResearch: {
          summary: 'resumo',
          sources: [
            { url: 'a', text: 'x'.repeat(5000) },
            { url: 'b', error: 'HTTP 403' },
          ],
        },
      },
    };
    runs.get.mockResolvedValue(stored);
    const sent = (await controller.get(pid, 'r')).draft as typeof stored.draft;
    expect(sent.autonomousResearch.sources[0].text).toHaveLength(801);
    expect(sent.autonomousResearch.sources[1]).toEqual({ url: 'b', error: 'HTTP 403' });
    expect(sent.smart).toEqual({ summary: 's' });
    expect(stored.draft.autonomousResearch.sources[0].text).toHaveLength(5000);
  });

  it('repassa continuar, aprovar e descartar', async () => {
    const { controller, runs, approvals } = make();
    await controller.resume(pid, 'r', { accept: true });
    expect(runs.resume).toHaveBeenCalledWith(pid, 'r', { accept: true });
    await controller.approve(pid, 'r', { smart: true });
    expect(approvals.approve).toHaveBeenCalledWith(pid, 'r', { smart: true });
    await controller.discard(pid, 'r');
    expect(runs.discard).toHaveBeenCalledWith(pid, 'r');
  });

  it('a execução em aberto volta null quando não há', async () => {
    const { controller, runs } = make();
    expect(await controller.open(pid)).toBeNull();
    runs.current.mockResolvedValueOnce({ id: 'r' });
    expect(await controller.open(pid)).toEqual({ id: 'r' });
  });

  it('projeto inexistente, 404 em todas as rotas', async () => {
    const { controller } = make(null);
    await expect(controller.start(pid, {})).rejects.toBeInstanceOf(NotFoundException);
    await expect(controller.get(pid, 'r')).rejects.toBeInstanceOf(NotFoundException);
    await expect(controller.approve(pid, 'r', {})).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('AgentApproveService: jornada', () => {
  const draft = () => ({
    smart: { summary: 'Objetivo', weeklyHours: 10 },
    wbs: { nodes },
    journey: { links: [] },
  });

  it('grava os vínculos depois da WBS e antes das ondas', async () => {
    const { service, calls } = setup({ draft: draft() });
    const run = await service.approve(pid, 'run1', {
      smart: true,
      wbs: true,
      journey: true,
      waves: true,
    });
    expect(calls).toEqual(['smart', 'wbs', 'journey', 'waves']);
    expect(run.applied).toContain('journey');
  });

  it('exige a WBS junto', async () => {
    const { service, journey } = setup({ draft: draft() });
    await expect(service.approve(pid, 'run1', { journey: true })).rejects.toThrow(BadRequestException);
    expect(journey.apply).not.toHaveBeenCalled();
  });
});

describe('AgentApproveService: riscos repetidos', () => {
  it('não grava de novo um risco que já está no registro', async () => {
    const { service, risks } = setup();
    risks.getRisksByProject.mockResolvedValue([{ description: 'Perder o ritmo de estudo' }]);
    await service.approve(pid, 'run1', { risks: [0, 1] });
    expect(risks.createRisk).toHaveBeenCalledTimes(1);
    expect(risks.createRisk).toHaveBeenCalledWith(
      pid,
      expect.objectContaining({ description: 'Material ruim' }),
      'ai',
      expect.anything(),
    );
  });
});
