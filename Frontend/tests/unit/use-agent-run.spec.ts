import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { ApiError } from '~/composables/api/http';
import {
  useAgentRun,
  type AgentRisk,
  type AgentRun,
  type AgentStepState,
  type AgentWave,
} from '~/features/projects/composables/useAgentRun';

type AgentStepStatus = AgentStepState['status'];

const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: (url: string, opts?: { method?: string; body?: unknown }) => api.request(url, opts),
}));

const step = (id: string, status: AgentStepStatus = 'pending', extra = {}) => ({
  id,
  status,
  attempts: status === 'pending' ? 0 : 1,
  violations: [],
  notes: [],
  ...extra,
});
const draft = {
  smart: { summary: 'Objetivo', weeklyHours: 10 },
  wbs: {
    nodes: [
      {
        name: 'Entrega',
        level: 1,
        estimatedHours: 60,
        children: [
          { name: 'A', level: 2, estimatedHours: 30 },
          { name: 'B', level: 2, estimatedHours: 30 },
        ],
      },
    ],
    budgetValidation: {
      budgetHours: 60,
      totalLeafHours: 60,
      overBudget: false,
      underBudget: false,
      deltaHours: 0,
      utilizationPct: 100,
    },
  },
  waves: { waves: [{ waveNumber: 1 } as AgentWave] },
  risks: { risks: [{ description: 'R0' } as AgentRisk, { description: 'R1' } as AgentRisk] },
};
const run = (status: AgentRun['status'], over: Partial<AgentRun> = {}): AgentRun => ({
  id: 'run1',
  projectId: 'p1',
  status,
  steps: [step('smart', 'done'), step('wbs', status === 'running' ? 'running' : 'done')],
  draft: status === 'ready' || status === 'approved' ? draft : {},
  applied: [],
  spent: { calls: 3, searches: 0 },
  limits: { maxCalls: 20, maxSearches: 1 },
  ...over,
});

function setup(pollMs = 2000) {
  const scope = effectScope();
  const agent = scope.run(() => useAgentRun(() => 'p1', pollMs))!;
  return { agent, scope };
}

beforeEach(() => {
  vi.useFakeTimers();
  api.request.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('useAgentRun', () => {
  it('inicia com as opções, acompanha a cada 2 s e para quando o rascunho fica pronto', async () => {
    api.request
      .mockResolvedValueOnce(run('running'))
      .mockResolvedValueOnce(run('running'))
      .mockResolvedValueOnce(run('ready'));
    const { agent } = setup();
    agent.options.value = {
      useResearch: true,
      useAutonomousResearch: true,
      useDeepResearch: false,
      calibrate: false,
    };
    await agent.start();
    expect(api.request).toHaveBeenCalledWith('/projects/p1/agent/runs', {
      method: 'POST',
      body: {
        useResearch: true,
        useAutonomousResearch: true,
        useDeepResearch: false,
        calibrate: false,
      },
    });
    expect(agent.isRunning.value).toBe(true);

    await vi.advanceTimersByTimeAsync(2000);
    expect(api.request).toHaveBeenLastCalledWith('/projects/p1/agent/runs/run1', undefined);
    expect(agent.isRunning.value).toBe(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(agent.isReady.value).toBe(true);

    const calls = api.request.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10000);
    expect(api.request.mock.calls.length).toBe(calls);
  });

  it('ao ficar pronto, prepara a revisão: tudo marcado e a WBS copiada para edição', async () => {
    api.request.mockResolvedValueOnce(run('ready'));
    const { agent } = setup();
    await agent.start();
    expect(agent.approveSmart.value && agent.approveWbs.value && agent.approveWaves.value).toBe(true);
    expect(agent.chosenRisks.value).toEqual([0, 1]);
    expect(agent.wbsNodes.value).toEqual(draft.wbs.nodes);
    expect(agent.wbsNodes.value).not.toBe(draft.wbs.nodes);
    expect(agent.canApprove.value).toBe(true);
  });

  it('editar a WBS recalcula o aviso do orçamento e bloqueia a aprovação se estourar', async () => {
    api.request.mockResolvedValueOnce(run('ready'));
    const { agent } = setup();
    await agent.start();
    const edited = JSON.parse(JSON.stringify(agent.wbsNodes.value));
    edited[0].children![0].estimatedHours = 60;
    agent.editWbs(edited);
    expect(agent.wbsBudget.value?.overBudget).toBe(true);
    expect(agent.canApprove.value).toBe(false);
    // sem aprovar a WBS, o estouro não importa
    agent.approveWbs.value = false;
    expect(agent.canApprove.value).toBe(true);
  });

  it('aprovar manda só o que foi marcado, e a WBS editada só quando houve edição', async () => {
    api.request
      .mockResolvedValueOnce(run('ready'))
      .mockResolvedValueOnce(run('approved', { applied: ['smart'] }));
    const { agent } = setup();
    await agent.start();
    agent.approveWaves.value = false;
    agent.toggleRisk(0);
    expect(await agent.approve()).toBe(true);
    expect(api.request).toHaveBeenLastCalledWith('/projects/p1/agent/runs/run1/approve', {
      method: 'POST',
      body: { smart: true, wbs: true, waves: false, risks: [1] },
    });
    expect(agent.status.value).toBe('approved');
  });

  it('só aprova uma fonte indexável selecionada e envia as URLs exatas do rascunho', async () => {
    const source = {
      title: 'Guia',
      url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/token',
      text: 'Página',
    };
    api.request
      .mockResolvedValueOnce(
        run('ready', { draft: { ...draft, autonomousResearch: { summary: '', sources: [source] } } }),
      )
      .mockResolvedValueOnce(run('approved'));
    const { agent } = setup();
    await agent.loadOpen();
    agent.approveSmart.value = false;
    agent.approveWbs.value = false;
    agent.approveWaves.value = false;
    agent.chosenRisks.value = [];
    expect(agent.canApprove.value).toBe(false);
    agent.toggleWebSource(source.url);
    expect(agent.canApprove.value).toBe(true);
    await agent.approve();
    expect(api.request.mock.calls.at(-1)![1].body.webSources).toEqual([source.url]);
  });

  it('a WBS editada vai junto na aprovação', async () => {
    api.request.mockResolvedValueOnce(run('ready')).mockResolvedValueOnce(run('approved'));
    const { agent } = setup();
    await agent.start();
    const edited = JSON.parse(JSON.stringify(agent.wbsNodes.value));
    edited[0].children![0].estimatedHours = 25;
    agent.editWbs(edited);
    await agent.approve();
    const body = api.request.mock.calls.at(-1)![1].body;
    expect(body.wbsNodes[0].children[0].estimatedHours).toBe(25);
  });

  it('parada por teto: continuar chama o servidor e volta a acompanhar', async () => {
    api.request.mockResolvedValueOnce(run('budget_exhausted')).mockResolvedValueOnce(run('running'));
    const { agent } = setup();
    await agent.start();
    expect(agent.isStopped.value).toBe(true);
    expect(agent.budgetText.value).toBe('3 de 20 chamadas de IA · 0 de 1 buscas');
    await agent.resume(false);
    expect(api.request).toHaveBeenLastCalledWith('/projects/p1/agent/runs/run1/continue', {
      method: 'POST',
      body: { accept: false },
    });
    expect(agent.isRunning.value).toBe(true);
  });

  it('etapa reprovada: aparece qual e dá para seguir assim mesmo', async () => {
    const stopped = run('needs_attention', {
      steps: [
        step('smart', 'done'),
        step('pace', 'needs_attention', { violations: ['prazo não cabe'] }),
      ],
    });
    api.request.mockResolvedValueOnce(stopped).mockResolvedValueOnce(run('running'));
    const { agent } = setup();
    await agent.start();
    expect(agent.stoppedStep.value?.violations).toEqual(['prazo não cabe']);
    await agent.resume(true);
    expect(api.request.mock.calls.at(-1)![1].body).toEqual({ accept: true });
  });

  it('retoma a execução em aberto ao abrir a tela', async () => {
    api.request.mockResolvedValueOnce(run('running'));
    const { agent } = setup();
    await agent.loadOpen();
    expect(api.request).toHaveBeenCalledWith('/projects/p1/agent/runs/open', undefined);
    expect(agent.run.value?.id).toBe('run1');
    api.request.mockResolvedValueOnce(null);
    const other = setup().agent;
    await other.loadOpen();
    expect(other.run.value).toBeNull();
  });

  it('descartar limpa a tela; erro do servidor vira mensagem e não derruba', async () => {
    api.request
      .mockResolvedValueOnce(run('ready'))
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('rede'));
    const { agent } = setup();
    await agent.start();
    expect(await agent.discard()).toBe(true);
    expect(agent.run.value).toBeNull();
    expect(await agent.start()).toBe(false);
    expect(agent.error.value).toBeTruthy();
  });

  it('servidor fora do ar: avisa, insiste com espera crescente e retoma sozinha quando ele volta', async () => {
    const down = new ApiError('fetch failed', 0);
    api.request
      .mockResolvedValueOnce(run('running'))
      .mockRejectedValueOnce(down)
      .mockRejectedValueOnce(down)
      .mockResolvedValueOnce(run('interrupted'));
    const { agent } = setup();
    await agent.start();

    await vi.advanceTimersByTimeAsync(2000);
    expect(agent.offline.value).toBe(true);
    expect(agent.error.value).toBe('');
    await vi.advanceTimersByTimeAsync(4000);
    expect(api.request).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(7000);
    expect(api.request).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1000);

    expect(agent.offline.value).toBe(false);
    expect(agent.isStopped.value).toBe(true);
  });

  it('execução que não existe mais: mostra o motivo e para de consultar', async () => {
    api.request
      .mockResolvedValueOnce(run('running'))
      .mockRejectedValueOnce(
        new ApiError('Execução não encontrada', 404, null, false, 'Execução não encontrada'),
      );
    const { agent } = setup();
    await agent.start();
    await vi.advanceTimersByTimeAsync(60000);
    expect(agent.offline.value).toBe(false);
    expect(agent.error.value).toBe('Execução não encontrada');
    expect(api.request).toHaveBeenCalledTimes(2);
  });

  it('descartar com o servidor fora para as tentativas', async () => {
    api.request
      .mockResolvedValueOnce(run('running'))
      .mockRejectedValueOnce(new ApiError('fetch failed', 0))
      .mockResolvedValueOnce({});
    const { agent } = setup();
    await agent.start();
    await vi.advanceTimersByTimeAsync(2000);
    await agent.discard();
    await vi.advanceTimersByTimeAsync(60000);
    expect(api.request).toHaveBeenCalledTimes(3);
    expect(agent.run.value).toBeNull();
  });

  it('sair da tela para de acompanhar', async () => {
    api.request.mockResolvedValue(run('running'));
    const { agent, scope } = setup();
    await agent.start();
    scope.stop();
    const calls = api.request.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10000);
    expect(api.request.mock.calls.length).toBe(calls);
  });
});
