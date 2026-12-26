import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AgentRunService } from '../../../../src/projects/agent/agent-run.service';
import { AgentRunStore } from '../../../../src/projects/agent/agent-run.store';
import { AgentRunData, AgentStep, isOpenStatus } from '../../../../src/projects/agent/agent.types';
import { BudgetExceededError, currentCallBudget } from '../../../../src/ai/services/core/call-budget';

const pid = '6b15fcc58ab09ab00647b03b';

class MemoryStore extends AgentRunStore {
  runs = new Map<string, AgentRunData>();
  private n = 0;
  async create(run: Omit<AgentRunData, 'id'>) {
    if ([...this.runs.values()].some((r) => r.projectId === run.projectId && isOpenStatus(r.status))) {
      throw new ConflictException('aberta');
    }
    const data = { ...run, id: `run${++this.n}` };
    this.runs.set(data.id, structuredClone(data));
    return structuredClone(data);
  }
  async get(id: string) {
    const run = this.runs.get(id);
    return run ? structuredClone(run) : null;
  }
  async findOpen(projectId: string) {
    const run = [...this.runs.values()].find((r) => r.projectId === projectId && isOpenStatus(r.status));
    return run ? structuredClone(run) : null;
  }
  async save(run: AgentRunData) {
    this.runs.set(run.id, structuredClone(run));
  }
  async interruptRunning() {
    let n = 0;
    for (const run of this.runs.values()) {
      if (run.status === 'running') {
        run.status = 'interrupted';
        n++;
      }
    }
    return n;
  }
}

/** Etapa falsa: cada chamada de IA simulada gasta do orçamento, como o executor real faria. */
function step(id: string, over: Partial<AgentStep> & { aiCalls?: number } = {}): AgentStep {
  const { aiCalls = 1, ...rest } = over;
  return {
    id,
    run: jest.fn(async () => {
      for (let i = 0; i < aiCalls; i++) currentCallBudget()?.chargeCall();
      return `saida-${id}`;
    }),
    ...rest,
  };
}

async function runToEnd(steps: AgentStep[], limits = { maxCalls: 20, maxSearches: 1 }) {
  const store = new MemoryStore();
  const service = new AgentRunService(store, steps);
  const started = await service.start(pid, { objetivo: 'x' }, limits);
  await service.settled(started.id);
  return { store, service, id: started.id, get: () => service.get(pid, started.id) };
}

describe('AgentRunService', () => {
  it('percorre as etapas na ordem, junta o rascunho e fica pronto para aprovar', async () => {
    const seenByB: string[][] = [];
    const a = step('a');
    const b = step('b', {
      run: jest.fn(async (ctx) => {
        seenByB.push(Object.keys(ctx.draft));
        return 'saida-b';
      }),
    });
    const { get } = await runToEnd([a, b]);
    const run = await get();
    expect(run.status).toBe('ready');
    expect(run.steps.map((s) => s.status)).toEqual(['done', 'done']);
    expect(run.draft).toEqual({ a: 'saida-a', b: 'saida-b' });
    expect(run.spent.calls).toBe(1);
    // a etapa seguinte vê a saída da anterior
    expect(seenByB).toEqual([['a']]);
  });

  it('start devolve na hora, antes de a cadeia terminar', async () => {
    const store = new MemoryStore();
    const service = new AgentRunService(store, [step('a')]);
    const started = await service.start(pid);
    expect(started.status).toBe('running');
    expect(started.limits).toEqual({ maxCalls: 35, maxSearches: 16 });
    await service.settled(started.id);
    expect((await service.get(pid, started.id)).status).toBe('ready');
  });

  it('repete a etapa reprovada devolvendo a violação, e passa quando o verificador aprova', async () => {
    const verify = jest.fn().mockReturnValueOnce(['fora da regra 8/80']).mockReturnValueOnce([]);
    const a = step('a', { verify });
    const { get } = await runToEnd([a]);
    const run = await get();
    expect(run.status).toBe('ready');
    expect(run.steps[0]).toMatchObject({ status: 'done', attempts: 2, violations: [] });
    expect((a.run as jest.Mock).mock.calls[0][0].feedback).toEqual([]);
    expect((a.run as jest.Mock).mock.calls[1][0].feedback).toEqual(['fora da regra 8/80']);
  });

  it('depois de 3 execuções reprovadas, para e mostra a violação', async () => {
    const a = step('a', { verify: () => ['ainda errado'] });
    const b = step('b');
    const { get } = await runToEnd([a, b]);
    const run = await get();
    expect(run.status).toBe('needs_attention');
    expect(run.steps[0]).toMatchObject({
      status: 'needs_attention',
      attempts: 3,
      violations: ['ainda errado'],
    });
    expect(run.steps[1].status).toBe('pending');
    expect(a.run).toHaveBeenCalledTimes(3);
    expect(b.run).not.toHaveBeenCalled();
    // o último resultado fica no rascunho para o usuário ver
    expect(run.draft.a).toBe('saida-a');
  });

  it('etapa sem repetição reprovada vai direto ao usuário, sem gastar uma segunda execução', async () => {
    const a = step('a', { retryable: false, verify: () => ['decisão do usuário'] });
    const { get } = await runToEnd([a, step('b')]);
    const run = await get();
    expect(run.status).toBe('needs_attention');
    expect(run.steps[0]).toMatchObject({
      status: 'needs_attention',
      attempts: 1,
      violations: ['decisão do usuário'],
    });
    expect(a.run).toHaveBeenCalledTimes(1);
  });

  it('etapa desligada para esta execução fica pulada e a cadeia segue', async () => {
    const a = step('a', { enabled: () => false });
    const b = step('b');
    const { get } = await runToEnd([a, b]);
    const run = await get();
    expect(run.status).toBe('ready');
    expect(run.steps.map((s) => s.status)).toEqual(['skipped', 'done']);
    expect(a.run).not.toHaveBeenCalled();
    expect(run.draft).toEqual({ b: 'saida-b' });
  });

  it('erro de uma etapa que só informa vira nota e não derruba a cadeia', async () => {
    const a = step('a', {
      advisory: true,
      run: jest.fn().mockRejectedValue(new Error('sem horas comparáveis')),
    });
    const b = step('b');
    const { get } = await runToEnd([a, b]);
    const run = await get();
    expect(run.status).toBe('ready');
    expect(run.steps[0].status).toBe('done');
    expect(run.steps[0].notes[0]).toContain('sem horas comparáveis');
    expect(b.run).toHaveBeenCalledTimes(1);
  });

  it('o teto de chamadas para a cadeia mesmo numa etapa que só informa', async () => {
    const a = step('a', { advisory: true, aiCalls: 3 });
    const { get } = await runToEnd([a], { maxCalls: 2, maxSearches: 1 });
    expect((await get()).status).toBe('budget_exhausted');
  });

  it('etapa que só informa guarda as notas e nunca reprova nem repete', async () => {
    const a = step('a', { advisory: true, verify: () => ['risco alto: prazo'] });
    const { get } = await runToEnd([a]);
    const run = await get();
    expect(run.status).toBe('ready');
    expect(run.steps[0]).toMatchObject({ status: 'done', attempts: 1, notes: ['risco alto: prazo'] });
    expect(a.run).toHaveBeenCalledTimes(1);
  });

  it('para quando o teto de chamadas acaba e a retomada continua da etapa que faltou', async () => {
    const a = step('a', { aiCalls: 2 });
    const b = step('b', { aiCalls: 2 });
    const { get, service, id, store } = await runToEnd([a, b], { maxCalls: 3, maxSearches: 1 });
    let run = await get();
    expect(run.status).toBe('budget_exhausted');
    expect(run.steps.map((s) => s.status)).toEqual(['done', 'pending']);
    expect(run.steps[1].attempts).toBe(0);
    expect(run.spent.calls).toBe(3);

    // retomar com orçamento novo: a etapa a não roda de novo
    run.limits = { maxCalls: 10, maxSearches: 1 };
    await store.save(run);
    await service.resume(pid, id);
    await service.settled(id);
    run = await get();
    expect(run.status).toBe('ready');
    expect(a.run).toHaveBeenCalledTimes(1);
    expect(run.spent.calls).toBe(3 + 2);
  });

  it('retomar uma etapa reprovada dá três execuções novas, já com a violação como instrução', async () => {
    let strict = true;
    const a = step('a', { verify: () => (strict ? ['errado'] : []) });
    const { get, service, id } = await runToEnd([a]);
    expect((await get()).status).toBe('needs_attention');
    strict = false;
    await service.resume(pid, id);
    await service.settled(id);
    const run = await get();
    expect(run.status).toBe('ready');
    expect((a.run as jest.Mock).mock.calls[3][0].feedback).toEqual(['errado']);
  });

  it('continuar aceitando: a etapa reprovada vira nota e a cadeia segue sem repetir', async () => {
    const a = step('a', { retryable: false, verify: () => ['prazo não cabe'] });
    const b = step('b');
    const { get, service, id } = await runToEnd([a, b]);
    expect((await get()).status).toBe('needs_attention');
    await service.resume(pid, id, { accept: true });
    await service.settled(id);
    const run = await get();
    expect(run.status).toBe('ready');
    expect(run.steps[0]).toMatchObject({ status: 'done', violations: [] });
    expect(run.steps[0].notes).toEqual(['Aceito assim mesmo: prazo não cabe']);
    expect(a.run).toHaveBeenCalledTimes(1);
    expect(b.run).toHaveBeenCalledTimes(1);
  });

  it('erro de uma etapa falha a execução com a mensagem, sem derrubar o servidor', async () => {
    const a = step('a', {
      run: jest.fn().mockRejectedValue(new Error('Gemini fora do ar')),
    });
    const b = step('b');
    const { get } = await runToEnd([a, b]);
    const run = await get();
    expect(run.status).toBe('failed');
    expect(run.steps[0]).toMatchObject({ status: 'failed', error: 'Gemini fora do ar' });
    expect(b.run).not.toHaveBeenCalled();
  });

  it('execução que falhou pode ser retomada da etapa que caiu, com o que já estava pronto', async () => {
    const a = step('a');
    const b = step('b', {
      run: jest.fn().mockRejectedValueOnce(new Error('503')).mockResolvedValue('saida-b'),
    });
    const { service, id, get } = await runToEnd([a, b]);
    expect((await get()).status).toBe('failed');
    expect((await service.current(pid))?.id).toBe(id);
    await service.resume(pid, id);
    await service.settled(id);
    const run = await get();
    expect(run.status).toBe('ready');
    expect(run.steps[1].error).toBeUndefined();
    expect(run.draft).toEqual({ a: 'saida-a', b: 'saida-b' });
    expect(a.run).toHaveBeenCalledTimes(1);
  });

  it('execução que falhou pode ser descartada, e o projeto aceita outra', async () => {
    const { service, id } = await runToEnd([
      step('a', { run: jest.fn().mockRejectedValue(new Error('503')) }),
    ]);
    await expect(service.discard(pid, id)).resolves.toMatchObject({ status: 'discarded' });
    await expect(service.start(pid)).resolves.toBeDefined();
  });

  it('só uma execução aberta por projeto', async () => {
    const store = new MemoryStore();
    const service = new AgentRunService(store, [step('a')]);
    const first = await service.start(pid);
    await service.settled(first.id);
    await expect(service.start(pid)).rejects.toBeInstanceOf(ConflictException);
    await service.discard(pid, first.id);
    await expect(service.start(pid)).resolves.toBeDefined();
  });

  it('descartar no meio da execução vale mais do que o que a cadeia ia gravar', async () => {
    const store = new MemoryStore();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const a = step('a', { run: jest.fn(async () => (await gate, 'x')) });
    const b = step('b');
    const service = new AgentRunService(store, [a, b]);
    const started = await service.start(pid);
    await service.discard(pid, started.id);
    release();
    await service.settled(started.id);
    expect((await service.get(pid, started.id)).status).toBe('discarded');
    expect(b.run).not.toHaveBeenCalled();
  });

  it('no boot, o que estava rodando vira interrompido e pode ser retomado', async () => {
    const store = new MemoryStore();
    const a = step('a');
    const service = new AgentRunService(store, [a]);
    const run = await store.create({
      projectId: pid,
      status: 'running',
      input: {},
      steps: [{ id: 'a', status: 'running', attempts: 1, violations: [], notes: [] }],
      draft: {},
      applied: [],
      spent: { calls: 0, searches: 0 },
      limits: { maxCalls: 5, maxSearches: 1 },
    });
    // a execução pode estar viva no servidor de uso
    await service.onApplicationBootstrap();
    expect((await service.get(pid, run.id)).status).toBe('running');
    process.env.BACKGROUND_WORK = 'true';
    await service.onApplicationBootstrap();
    delete process.env.BACKGROUND_WORK;
    expect((await service.get(pid, run.id)).status).toBe('interrupted');
    await service.resume(pid, run.id);
    await service.settled(run.id);
    expect((await service.get(pid, run.id)).status).toBe('ready');
  });

  it('não retoma o que não está parado, nem acha execução de outro projeto', async () => {
    const { service, id } = await runToEnd([step('a')]);
    await expect(service.resume(pid, id)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.get('6b15fcc58ab09ab00647b0ff', id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('current devolve a execução aberta do projeto, e null depois de descartar', async () => {
    const { service, id } = await runToEnd([step('a')]);
    expect((await service.current(pid))?.id).toBe(id);
    await service.discard(pid, id);
    expect(await service.current(pid)).toBeNull();
  });

  it('sem etapas configuradas recusa começar', async () => {
    const service = new AgentRunService(new MemoryStore(), []);
    await expect(service.start(pid)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('o erro de teto é o mesmo do executor', async () => {
    const budgetStep = step('a', {
      run: jest.fn(async () => {
        throw new BudgetExceededError('searches', 1);
      }),
    });
    const { get } = await runToEnd([budgetStep]);
    expect((await get()).status).toBe('budget_exhausted');
  });
});
