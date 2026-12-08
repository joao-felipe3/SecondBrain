import { BadRequestException, Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AGENT_STEPS,
  insertAgentStep,
  type AgentStep,
  type AgentStepContext,
} from '../../projects/agent/agent.types';
import { WBS_STEP_ID, type WbsStepOutput } from '../../projects/agent/steps/wbs.step';
import { Requirement, RequirementDocument } from '../schemas/requirement.schema';
import { RTMScopeService } from '../services/rtm-scope.service';
import { RTMValidationService } from '../services/rtm-validation.service';
import {
  draftPackages,
  JourneyLink,
  JourneyStepOutput,
  packagesByItem,
  toJourneyItems,
} from './journey-draft.util';

export const JOURNEY_STEP_ID = 'journey';

/**
 * Etapa da jornada, logo depois da WBS: a IA indica qual item cada pacote do rascunho executa. Só informa (pacotes
 * soltos e itens sem pacote viram notas), nunca cria pacotes, e os vínculos só são gravados na aprovação. Sem itens de
 * jornada no projeto, a etapa é pulada.
 */
@Injectable()
export class JourneyStep implements AgentStep, OnModuleInit {
  readonly id = JOURNEY_STEP_ID;
  readonly advisory = true;
  private readonly logger = new Logger(JourneyStep.name);

  constructor(
    @InjectModel(Requirement.name)
    private readonly requirements: Model<RequirementDocument>,
    private readonly scope: RTMScopeService,
    private readonly validation: RTMValidationService,
    @Inject(AGENT_STEPS) private readonly steps: AgentStep[],
  ) {}

  onModuleInit(): void {
    insertAgentStep(this.steps, this, WBS_STEP_ID);
  }

  async enabled(ctx: AgentStepContext): Promise<boolean> {
    return (await this.requirements.countDocuments({ projectId: ctx.projectId })) > 0;
  }

  async run(ctx: AgentStepContext): Promise<JourneyStepOutput> {
    const wbs = ctx.draft[WBS_STEP_ID] as WbsStepOutput | undefined;
    if (!wbs?.nodes?.length) throw new BadRequestException('A jornada depende da WBS do rascunho.');

    const records = await this.requirements.find({ projectId: ctx.projectId }).lean();
    const items = toJourneyItems(records);
    const packages = draftPackages(wbs.nodes);
    // ids curtos no prompt: o caminho inteiro gastaria tokens e a IA o copiaria errado
    const short = packages.map((p, i) => ({ ...p, id: `p${i + 1}` }));
    const suggestions = await this.scope.suggestForPackages(short, records);

    const itemById = new Map(items.map((item) => [item.id, item]));
    const links: JourneyLink[] = [];
    for (const suggestion of suggestions) {
      const index = short.findIndex((p) => p.id === suggestion.packageId);
      const item = suggestion.itemId ? itemById.get(suggestion.itemId) : undefined;
      if (index < 0 || !item) continue;
      links.push({
        packagePath: packages[index].path,
        packageName: packages[index].name,
        itemId: item.id,
        item: item.description,
      });
    }

    const linked = new Set(links.map((l) => l.packagePath));
    const covered = packagesByItem(items, packages, links);
    return {
      links,
      orphans: packages.filter((p) => !linked.has(p.path)).map((p) => p.name),
      uncovered: items.filter((i) => !covered.get(i.id)?.length).map((i) => i.description),
      totalPackages: packages.length,
      totalItems: items.length,
    };
  }

  verify(output: unknown): string[] {
    const { orphans, uncovered } = output as JourneyStepOutput;
    const notes: string[] = [];
    if (orphans.length) notes.push(`${orphans.length} pacote(s) não servem a nenhum item da jornada.`);
    if (uncovered.length) {
      notes.push(`${uncovered.length} item(ns) da jornada ficam sem nenhum pacote: ninguém os executa.`);
    }
    return notes;
  }

  /** Depois da WBS gravada: troca o caminho de cada pacote pelo id real e grava o vínculo. */
  async apply(ctx: AgentStepContext): Promise<void> {
    const output = ctx.draft[JOURNEY_STEP_ID] as JourneyStepOutput | undefined;
    if (!output?.links.length) return;
    const saved = await this.validation.fetchPackages(ctx.projectId);
    const byPath = new Map(saved.map((p) => [p.path, p.id]));
    // pacote movido na revisão: o nome ainda serve, se só houver um com ele
    const byName = (name: string) => {
      const same = saved.filter((p) => p.name === name);
      return same.length === 1 ? same[0].id : undefined;
    };
    const links = output.links.flatMap((link) => {
      const packageId = byPath.get(link.packagePath) ?? byName(link.packageName);
      return packageId ? [{ packageId, itemId: link.itemId }] : [];
    });
    await this.scope.linkPackages(ctx.projectId, links);
    this.logger.log(`Jornada: ${links.length} de ${output.links.length} vínculos gravados`);
  }
}
