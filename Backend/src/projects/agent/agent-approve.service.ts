import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import type { SmartObjectiveDto } from '../dto/smart-objective.dto';
import type { WBSNodeDto } from '../dto/wbs.dto';
import { ProjectsService } from '../projects.service';
import { RiskService } from '../services/execution/risk.service';
import { isSameRisk } from '../services/execution/utils/risk-context.util';
import { ProjectMaterialsService } from '../services/materials/project-materials.service';
import { RollingWaveService } from '../services/strategy/rolling-wave.service';
import { WbsValidationService } from '../services/wbs/core/wbs-validation.service';
import { WBSService } from '../services/wbs/core/wbs.service';
import type { ApproveAgentRunDto } from './agent.dto';
import { AgentRunStore } from './agent-run.store';
import { AGENT_STEPS, type AgentRunData, type AgentStep } from './agent.types';
import { SMART_STEP_ID } from './steps/smart.step';
import { RISKS_STEP_ID, RisksStepOutput } from './steps/risks.step';
import { WBS_STEP_ID, WbsStepOutput } from './steps/wbs.step';
import { AUTONOMOUS_RESEARCH_STEP_ID, AutonomousResearchOutput } from './steps/autonomous-research.step';

/**
 * A aprovação: o único ponto em que o agente grava no projeto. Segue a ordem que o usuário já conhece (SMART, WBS,
 * vínculos da jornada, ondas, riscos escolhidos) e anota em `applied` cada gravação feita. Se algo falhar no meio, a execução continua
 * `ready` e aprovar de novo pula o que já foi gravado.
 */
@Injectable()
export class AgentApproveService {
  private readonly logger = new Logger(AgentApproveService.name);

  constructor(
    private readonly store: AgentRunStore,
    private readonly projects: ProjectsService,
    private readonly wbs: WBSService,
    private readonly validation: WbsValidationService,
    private readonly waves: RollingWaveService,
    private readonly risks: RiskService,
    private readonly materials: ProjectMaterialsService,
    @Inject(AGENT_STEPS) private readonly steps: AgentStep[] = [],
  ) {}

  async approve(projectId: string, runId: string, dto: ApproveAgentRunDto): Promise<AgentRunData> {
    const run = await this.store.get(runId);
    if (!run || run.projectId !== projectId) throw new BadRequestException('Execução não encontrada');
    if (run.status !== 'ready') {
      throw new BadRequestException(
        run.status === 'approved'
          ? 'Esta execução já foi aprovada.'
          : 'A execução ainda não terminou: só um rascunho completo pode ser aprovado.',
      );
    }
    const plan = this.plan(run, dto);
    await this.materials.assertWebSourceCapacity(
      projectId,
      plan.webSources.map(([, source]) => source.url),
    );

    if (plan.smart && !run.applied.includes('smart')) {
      const smart = run.draft[SMART_STEP_ID] as SmartObjectiveDto;
      // o prazo do projeto acompanha o do SMART: é por ele que as ondas são agendadas
      const deadline = smart.deadline ? new Date(smart.deadline) : null;
      await this.projects.update(projectId, {
        smartObjective: smart,
        ...(deadline && !Number.isNaN(deadline.getTime()) ? { deadline } : {}),
      });
      await this.mark(run, 'smart');
    }

    if (plan.wbs && !run.applied.includes('wbs')) {
      await this.wbs.saveWBS(projectId, plan.wbsNodes);
      await this.mark(run, 'wbs');
    }

    if (plan.journey && !run.applied.includes('journey')) {
      await this.steps
        .find((s) => s.id === 'journey')
        ?.apply?.({ projectId, input: run.input, draft: run.draft, feedback: [] });
      await this.mark(run, 'journey');
    }

    if (plan.waves && !run.applied.includes('waves')) {
      await this.waves.createInitialWavesForProject(projectId);
      await this.mark(run, 'waves');
    }

    for (const [index, source] of plan.webSources) {
      const key = `web-source:${index}`;
      if (run.applied.includes(key)) continue;
      await this.materials.addWebSource(projectId, source);
      await this.mark(run, key);
    }

    const proposed = (run.draft[RISKS_STEP_ID] as RisksStepOutput | undefined)?.risks ?? [];
    // o registro pode ter mudado desde o rascunho: um risco que já está lá não entra de novo
    const registered = plan.risks.length
      ? (await this.risks.getRisksByProject(projectId)).map((r) => r.description)
      : [];
    for (const index of plan.risks) {
      const key = `risk:${index}`;
      if (run.applied.includes(key)) continue;
      const risk = proposed[index];
      if (registered.some((description) => isSameRisk(description, risk.description))) continue;
      registered.push(risk.description);
      await this.risks.createRisk(
        projectId,
        {
          description: risk.description,
          probability: risk.probability,
          impact: risk.impact,
          mitigationPlan: risk.mitigationPlan,
          trigger: risk.trigger,
          status: 'identificado',
        },
        'ai',
        {
          signal: risk.signal as never,
          suggestedResponse: risk.suggestedResponse as never,
        },
      );
      await this.mark(run, key);
    }

    run.status = 'approved';
    await this.store.save(run);
    this.logger.log(`Execução ${runId} aprovada: ${run.applied.join(', ') || 'nada gravado'}`);
    return run;
  }

  private async mark(run: AgentRunData, key: string): Promise<void> {
    run.applied.push(key);
    await this.store.save(run);
  }

  /** Confere o pedido contra o rascunho antes de gravar qualquer coisa. */
  private plan(run: AgentRunData, dto: ApproveAgentRunDto) {
    const smart = dto.smart === true;
    const wbs = dto.wbs === true;
    const waves = dto.waves === true;
    const journey = dto.journey === true;
    const risks = [...new Set(dto.risks ?? [])];
    const selectedSourceUrls = [...new Set(dto.webSources ?? [])];

    if (wbs && !smart && !run.applied.includes('smart')) {
      throw new BadRequestException('A WBS parte do objetivo SMART: aprove o SMART junto.');
    }
    if (waves && !wbs && !run.applied.includes('wbs')) {
      throw new BadRequestException('As ondas saem da WBS gravada: aprove a WBS junto.');
    }
    if (journey && !wbs && !run.applied.includes('wbs')) {
      throw new BadRequestException('Os vínculos da jornada apontam para a WBS: aprove a WBS junto.');
    }
    if (journey && !run.draft.journey) {
      throw new BadRequestException('O rascunho não tem vínculos da jornada.');
    }
    if (smart && !run.draft[SMART_STEP_ID])
      throw new BadRequestException('O rascunho não tem objetivo SMART.');

    let wbsNodes: WBSNodeDto[] = [];
    if (wbs) {
      wbsNodes = dto.wbsNodes ?? (run.draft[WBS_STEP_ID] as WbsStepOutput | undefined)?.nodes ?? [];
      if (wbsNodes.length === 0) throw new BadRequestException('O rascunho não tem WBS.');
      // a WBS editada na revisão passa pela mesma regra 8/80 antes de entrar no projeto
      if (dto.wbsNodes && !this.validation.validateTree(wbsNodes).valid) {
        throw new BadRequestException(
          'A WBS editada tem pacotes fora da regra 8/80: ajuste antes de aprovar.',
        );
      }
    }

    const proposedCount = (run.draft[RISKS_STEP_ID] as RisksStepOutput | undefined)?.risks.length ?? 0;
    if (risks.some((i) => i >= proposedCount)) {
      throw new BadRequestException('Algum dos riscos escolhidos não existe no rascunho.');
    }
    const research = run.draft[AUTONOMOUS_RESEARCH_STEP_ID] as AutonomousResearchOutput | undefined;
    const webSources = selectedSourceUrls.map((url) => {
      const index = research?.sources.findIndex((source) => source.url === url && Boolean(source.text));
      const source = index !== undefined && index >= 0 ? research?.sources[index] : undefined;
      if (!source?.text || index === undefined || index < 0) {
        throw new BadRequestException('A fonte escolhida não está disponível no rascunho do agente.');
      }
      return [index, { title: source.title, url: source.url, text: source.text }] as const;
    });
    return { smart, wbs, waves, journey, risks, wbsNodes, webSources };
  }
}
