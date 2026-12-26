import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { BudgetExceededError, CallBudget, runWithCallBudget } from '../../ai/services/core/call-budget';
import { runsBackgroundWork } from '../../config/env';
import { AgentRunStore } from './agent-run.store';
import {
  AGENT_STEPS,
  AgentRunData,
  AgentStep,
  AgentStepContext,
  AgentStepState,
  DEFAULT_AGENT_LIMITS,
  MAX_STEP_RETRIES,
  isOpenStatus,
} from './agent.types';

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Orquestrador do agente: percorre as etapas na ordem, confere cada saída com o verificador, repete a etapa até 2 vezes
 * devolvendo a violação ao modelo e para quando o teto de chamadas acaba. Só produz rascunho: nada vai para o projeto.
 * Roda no processo, em segundo plano; o estado fica no store depois de cada etapa e, se o servidor reiniciar, a execução
 * vira `interrupted` e pode ser retomada.
 */
@Injectable()
export class AgentRunService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AgentRunService.name);
  private readonly inflight = new Map<string, Promise<void>>();

  constructor(
    private readonly store: AgentRunStore,
    @Inject(AGENT_STEPS) private readonly steps: AgentStep[],
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // a execução pode estar viva em outro servidor
    if (!runsBackgroundWork()) return;
    const count = await this.store.interruptRunning();
    if (count > 0)
      this.logger.warn(`${count} execução(ões) do agente interrompida(s) pelo reinício do servidor`);
  }

  async start(
    projectId: string,
    input: Record<string, unknown> = {},
    limits: { maxCalls: number; maxSearches: number } = { ...DEFAULT_AGENT_LIMITS },
  ): Promise<AgentRunData> {
    if (this.steps.length === 0)
      throw new BadRequestException('O agente ainda não tem etapas configuradas.');
    const open = await this.store.findOpen(projectId);
    if (open)
      throw new ConflictException(
        'Este projeto já tem uma execução do agente em aberto. Aprove, continue ou descarte antes de começar outra.',
      );

    const run = await this.store.create({
      projectId,
      status: 'running',
      input,
      steps: this.steps.map((s) => ({
        id: s.id,
        status: 'pending',
        attempts: 0,
        violations: [],
        notes: [],
      })),
      draft: {},
      applied: [],
      spent: { calls: 0, searches: 0 },
      limits,
    });
    this.launch(run.id);
    return run;
  }

  /** A execução que ainda ocupa o projeto (rodando, parada ou esperando aprovação), ou null. */
  async current(projectId: string): Promise<AgentRunData | null> {
    return this.store.findOpen(projectId);
  }

  async get(projectId: string, runId: string): Promise<AgentRunData> {
    const run = await this.store.get(runId);
    if (!run || run.projectId !== projectId) throw new NotFoundException('Execução não encontrada');
    return run;
  }

  /**
   * Retoma uma execução parada (teto, etapa reprovada, falha ou reinício) com um orçamento novo. Com `accept`, a etapa que
   * parou por reprovação é aceita como está (as violações viram notas) e a cadeia segue para a próxima: é o caminho das
   * etapas sem repetição, que dariam o mesmo resultado, e de quem decide seguir assim mesmo.
   */
  async resume(
    projectId: string,
    runId: string,
    options: { accept?: boolean } = {},
  ): Promise<AgentRunData> {
    const run = await this.get(projectId, runId);
    if (!['needs_attention', 'budget_exhausted', 'interrupted', 'failed'].includes(run.status)) {
      throw new BadRequestException('Esta execução não está parada: não há o que continuar.');
    }
    if (this.inflight.has(run.id)) throw new ConflictException('Esta execução ainda está rodando.');
    for (const step of run.steps) {
      if (step.status === 'needs_attention' && options.accept) {
        step.status = 'done';
        step.notes = [...step.notes, ...step.violations.map((v) => `Aceito assim mesmo: ${v}`)];
        step.violations = [];
      } else if (['needs_attention', 'running', 'failed'].includes(step.status)) {
        step.status = 'pending';
        step.attempts = 0;
        delete step.error;
      }
    }
    run.status = 'running';
    await this.store.save(run);
    this.launch(run.id);
    return run;
  }

  async discard(projectId: string, runId: string): Promise<AgentRunData> {
    const run = await this.get(projectId, runId);
    if (!isOpenStatus(run.status)) throw new BadRequestException('Esta execução já foi encerrada.');
    run.status = 'discarded';
    await this.store.save(run);
    return run;
  }

  /** Espera a execução em segundo plano terminar (para testes e para quem quiser aguardar). */
  async settled(runId: string): Promise<void> {
    await this.inflight.get(runId);
  }

  private launch(runId: string): void {
    const task = this.execute(runId)
      .catch((error: unknown) => this.logger.error(`Execução ${runId} falhou: ${messageOf(error)}`))
      .finally(() => this.inflight.delete(runId));
    this.inflight.set(runId, task);
  }

  private async execute(runId: string): Promise<void> {
    const run = await this.store.get(runId);
    if (!run || run.status !== 'running') return;

    const budget = new CallBudget(run.limits);
    try {
      await runWithCallBudget(budget, () => this.runSteps(run));
    } finally {
      const used = budget.snapshot();
      run.spent = { calls: run.spent.calls + used.calls, searches: run.spent.searches + used.searches };
      await this.store.save(this.keepDiscard(run, await this.store.get(runId)));
    }
  }

  /** Se o usuário descartou no meio, o descarte vale mais do que o que o laço ia gravar. */
  private keepDiscard(run: AgentRunData, stored: AgentRunData | null): AgentRunData {
    return stored?.status === 'discarded' ? { ...run, status: 'discarded' } : run;
  }

  /** Grava o estado, a menos que a execução tenha sido descartada no meio: aí marca o descarte e para. */
  private async persist(run: AgentRunData): Promise<boolean> {
    const stored = await this.store.get(run.id);
    if (stored?.status === 'discarded') {
      run.status = 'discarded';
      return false;
    }
    await this.store.save(run);
    return true;
  }

  private async runSteps(run: AgentRunData): Promise<void> {
    for (const state of run.steps) {
      if (state.status === 'done' || state.status === 'skipped') continue;
      const step = this.steps.find((s) => s.id === state.id);
      if (!step) {
        this.fail(run, state, `Etapa desconhecida: ${state.id}`);
        return;
      }
      const outcome = await this.runStep(run, state, step);
      // se o usuário descartou enquanto a etapa rodava, o descarte vale mais do que o resultado dela
      if (!(await this.persist(run))) return;
      if (outcome !== 'done') return;
    }
    run.status = 'ready';
  }

  private async runStep(
    run: AgentRunData,
    state: AgentStepState,
    step: AgentStep,
  ): Promise<'done' | 'stopped'> {
    let feedback = state.violations;
    if (
      step.enabled &&
      !(await step.enabled({
        projectId: run.projectId,
        input: run.input,
        draft: run.draft,
        feedback: [],
      }))
    ) {
      state.status = 'skipped';
      return 'done';
    }
    state.status = 'running';
    await this.store.save(run);

    for (;;) {
      state.attempts++;
      const ctx: AgentStepContext = {
        projectId: run.projectId,
        input: run.input,
        draft: run.draft,
        feedback,
      };
      let output: unknown;
      let violations: string[];
      try {
        output = await step.run(ctx);
        violations = (await step.verify?.(output, ctx)) ?? [];
      } catch (error) {
        if (error instanceof BudgetExceededError) {
          // a execução que não terminou não conta como tentativa: a retomada refaz a etapa
          state.attempts--;
          state.status = 'pending';
          run.status = 'budget_exhausted';
          return 'stopped';
        }
        if (step.advisory) {
          // quem só informa não derruba a cadeia: o motivo vira nota e a execução segue
          state.notes = [`Não foi possível concluir esta etapa: ${messageOf(error)}`];
          state.violations = [];
          state.status = 'done';
          return 'done';
        }
        this.fail(run, state, messageOf(error));
        return 'stopped';
      }

      run.draft[step.id] = output;
      if (step.advisory) {
        state.notes = violations;
        state.violations = [];
        state.status = 'done';
        return 'done';
      }
      if (violations.length === 0) {
        state.violations = [];
        state.status = 'done';
        return 'done';
      }

      state.violations = violations;
      if (step.retryable === false || state.attempts > MAX_STEP_RETRIES) {
        state.status = 'needs_attention';
        run.status = 'needs_attention';
        return 'stopped';
      }
      feedback = violations;
    }
  }

  private fail(run: AgentRunData, state: AgentStepState, message: string): void {
    state.status = 'failed';
    state.error = message;
    run.status = 'failed';
  }
}
