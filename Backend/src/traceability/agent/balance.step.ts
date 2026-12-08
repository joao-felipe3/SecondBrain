import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AGENT_STEPS,
  insertAgentStep,
  type AgentStep,
  type AgentStepContext,
} from '../../projects/agent/agent.types';
import { WAVES_STEP_ID } from '../../projects/agent/steps/waves.step';
import { WBS_STEP_ID, type WbsStepOutput } from '../../projects/agent/steps/wbs.step';
import type { WavePreview } from '../../projects/services/strategy/utils/wave-preview.util';
import { Requirement, RequirementDocument } from '../schemas/requirement.schema';
import { buildJourneyBalance } from '../services/utils/journey-balance.util';
import { draftPackages, packagesByItem, toJourneyItems } from './journey-draft.util';
import type { JourneyStepOutput } from './journey-draft.util';
import { JOURNEY_STEP_ID } from './journey.step';

export const BALANCE_STEP_ID = 'balance';

export interface BalanceStepOutput {
  alerts: string[];
}

/**
 * Etapa do equilíbrio, depois das ondas: em código, sem IA, aponta hábitos que começam tarde e itens que ficam muito
 * tempo parados na prévia das ondas. Só informa. Pacotes soltos e itens sem pacote já saem da etapa da jornada.
 */
@Injectable()
export class BalanceStep implements AgentStep, OnModuleInit {
  readonly id = BALANCE_STEP_ID;
  readonly advisory = true;

  constructor(
    @InjectModel(Requirement.name)
    private readonly requirements: Model<RequirementDocument>,
    @Inject(AGENT_STEPS) private readonly steps: AgentStep[],
  ) {}

  onModuleInit(): void {
    insertAgentStep(this.steps, this, WAVES_STEP_ID);
  }

  enabled(ctx: AgentStepContext): boolean {
    const journey = ctx.draft[JOURNEY_STEP_ID] as JourneyStepOutput | undefined;
    return Boolean(journey?.links.length && ctx.draft[WAVES_STEP_ID]);
  }

  async run(ctx: AgentStepContext): Promise<BalanceStepOutput> {
    const wbs = ctx.draft[WBS_STEP_ID] as WbsStepOutput;
    const journey = ctx.draft[JOURNEY_STEP_ID] as JourneyStepOutput;
    const preview = ctx.draft[WAVES_STEP_ID] as WavePreview;
    const items = toJourneyItems(await this.requirements.find({ projectId: ctx.projectId }).lean());
    const packages = draftPackages(wbs.nodes);
    const byItem = packagesByItem(items, packages, journey.links);

    const balance = buildJourneyBalance({
      items: items.map((item) => ({ ...item, packageIds: byItem.get(item.id) ?? [] })),
      packages,
      waves: preview.waves.map((wave, i) => ({
        waveNumber: wave.waveNumber,
        status: i === 0 ? 'active' : 'planned',
        slices: wave.slices ?? [],
      })),
      tasks: [],
    });
    return {
      alerts: balance.alerts
        .filter((a) => a.kind === 'late_habit' || a.kind === 'long_gap')
        .map((a) => a.message),
    };
  }

  verify(output: unknown): string[] {
    return (output as BalanceStepOutput).alerts;
  }
}
