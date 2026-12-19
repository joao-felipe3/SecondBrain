import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { generateValidated, type TextGenerator } from '../../ai/guardrails/validated-generation';
import { buildWoopPrompt } from '../../ai/prompts/cognitive/woop.prompts';
import type { WoopPromptInput } from '../../ai/prompts/prompt-inputs.types';
import { GeminiExecutorService } from '../../ai/services/core/gemini-executor.service';
import { IfThenRulesService } from '../../monitoring/services/if-then-rules.service';
import type { IfThenTrigger } from '../../monitoring/schemas/if-then-rule.schema';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { SettingsService } from '../../settings/settings.service';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { GenerateWoopDto, SaveWoopDto } from '../dto/cognitive.dto';
import { WoopPlan } from '../schemas/woop-plan.schema';

export interface WoopPlanFields {
  wish: string;
  outcome: string;
  obstacle: string;
  planIf: string;
  planThen: string;
}

@Injectable()
export class WoopService {
  constructor(
    @InjectModel(WoopPlan.name)
    private readonly woopModel: Model<WoopPlan>,
    private readonly settingsService: SettingsService,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly ifThenRules: IfThenRulesService,
    @Optional() private readonly gemini?: GeminiExecutorService,
  ) {}

  async getPlan(userId: string, query: { projectId?: string; taskId?: string }) {
    const projectId = query.projectId?.trim() || null;
    const taskId = query.taskId?.trim() || null;
    if (!projectId && !taskId) {
      return this.woopModel.find({ userId }).sort({ updatedAt: -1 }).limit(20).lean().exec();
    }
    return this.woopModel.findOne({ userId, projectId, taskId }).lean().exec();
  }

  buildLocalFallback(input: WoopPromptInput): WoopPlanFields {
    const name = input.targetName.trim() || 'esta missão';
    const wish = (input.existingWish?.trim() || `Avançar com consistência em "${name}"`).slice(0, 240);
    const outcome =
      `Concluir "${name}" com clareza, sensação de progresso e menos pendência mental.`.slice(0, 300);
    const obstacle = (
      input.existingObstacle?.trim() || 'Procrastinar no início por perfeccionismo, cansaço ou distração'
    ).slice(0, 300);
    const planIf = 'eu sentir vontade de adiar ou travar ao começar esta missão'.slice(0, 200);
    const planThen = 'abrir apenas o primeiro passo por 5 minutos com notificações silenciadas'.slice(
      0,
      220,
    );

    return { wish, outcome, obstacle, planIf, planThen };
  }

  async generatePlan(userId: string, dto: GenerateWoopDto) {
    const projectId = dto.projectId?.trim() || null;
    const taskId = dto.taskId?.trim() || null;

    if (!projectId && !taskId && !dto.targetName?.trim()) {
      throw new BadRequestException('Informe projectId, taskId ou targetName para gerar o WOOP.');
    }

    const [task, project, settings] = await Promise.all([
      taskId ? this.tasks.findById(taskId).catch(() => null) : Promise.resolve(null),
      projectId ? this.projects.findById(projectId).catch(() => null) : Promise.resolve(null),
      this.settingsService.getSettings(userId),
    ]);

    const targetType: 'project' | 'task' = taskId ? 'task' : 'project';
    const targetName = dto.targetName?.trim() || task?.name || project?.name || 'Objetivo atual';
    const targetDescription =
      dto.targetDescription?.trim() ||
      task?.description ||
      project?.smartObjective?.summary ||
      project?.description ||
      undefined;

    const promptInput: WoopPromptInput = {
      targetType,
      targetName,
      targetDescription,
      existingWish: dto.existingWish,
      existingObstacle: dto.existingObstacle,
    };

    const offsetMs = Number(dto.tzOffsetMinutes ?? 0) * 60_000;
    const dayKey = new Date(Date.now() - offsetMs).toISOString().slice(0, 10);
    const maxPerDay = Number(settings.rpgAiMaxPerDay ?? 20);
    const usedToday =
      maxPerDay > 0
        ? await this.woopModel.countDocuments({ userId, dayKey, generationSource: 'ai' })
        : 0;

    let fields: WoopPlanFields | null = null;
    let generationSource: 'ai' | 'local' = 'local';

    if (this.gemini && maxPerDay > 0 && usedToday < maxPerDay) {
      try {
        const prompt = buildWoopPrompt(promptInput);
        const generator: TextGenerator = {
          generateContent: (p, opts) =>
            this.gemini!.generateContent(p, {
              ...opts,
              promptId: opts?.promptId ?? 'cognitive.woop',
            }),
        };
        const parsed = (await generateValidated(generator, 'cognitive.woop', prompt, {
          responseMimeType: 'application/json',
          temperature: 0.3,
          maxOutputTokens: 1024,
        })) as WoopPlanFields;
        fields = {
          wish: parsed.wish.trim().slice(0, 240),
          outcome: parsed.outcome.trim().slice(0, 300),
          obstacle: parsed.obstacle.trim().slice(0, 300),
          planIf: parsed.planIf.trim().slice(0, 200),
          planThen: parsed.planThen.trim().slice(0, 220),
        };
        generationSource = 'ai';
      } catch {
        fields = null;
      }
    }

    if (!fields) {
      fields = this.buildLocalFallback(promptInput);
      generationSource = 'local';
    }

    return this.woopModel
      .findOneAndUpdate(
        { userId, projectId, taskId },
        {
          $set: {
            ...fields,
            generationSource,
            dayKey,
          },
          $setOnInsert: { userId, projectId, taskId, linkedRuleId: null },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();
  }

  async savePlan(userId: string, dto: SaveWoopDto) {
    const projectId = dto.projectId?.trim() || null;
    const taskId = dto.taskId?.trim() || null;
    if (!projectId && !taskId) {
      throw new BadRequestException('Informe projectId ou taskId para salvar o WOOP.');
    }

    const fields: WoopPlanFields = {
      wish: dto.wish.trim().slice(0, 240),
      outcome: dto.outcome.trim().slice(0, 300),
      obstacle: dto.obstacle.trim().slice(0, 300),
      planIf: dto.planIf.trim().slice(0, 200),
      planThen: dto.planThen.trim().slice(0, 220),
    };
    if (Object.values(fields).some((v) => !v)) {
      throw new BadRequestException('Todos os 5 campos do WOOP são obrigatórios.');
    }

    return this.woopModel
      .findOneAndUpdate(
        { userId, projectId, taskId },
        {
          $set: {
            ...fields,
            generationSource: 'manual',
          },
          $setOnInsert: { userId, projectId, taskId, linkedRuleId: null, dayKey: '' },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();
  }

  async materializeIfThenRule(userId: string, woopId: string) {
    const plan = await this.woopModel
      .findOne({ _id: String(woopId), userId })
      .lean()
      .exec();
    if (!plan) {
      throw new NotFoundException('Plano WOOP não encontrado.');
    }

    const trigger = this.inferTriggerFromIf(plan.planIf);
    const rule = await this.ifThenRules.create(userId, {
      name: `WOOP: ${plan.wish}`.slice(0, 100),
      trigger,
      action: {
        type: 'custom-message',
        message: `Se ${plan.planIf} → Então ${plan.planThen}`.slice(0, 220),
        sprintMinutes: 5,
      },
      cooldownMinutes: 60,
      enabled: true,
    });

    const rawRuleId = (rule as unknown as { _id?: { toString(): string } })._id;
    const ruleId = rawRuleId ? rawRuleId.toString() : '';
    const updatedPlan = await this.woopModel
      .findOneAndUpdate(
        { _id: String(woopId), userId },
        { $set: { linkedRuleId: ruleId } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();

    return { plan: updatedPlan, rule };
  }

  private inferTriggerFromIf(planIf: string): IfThenTrigger {
    const text = planIf.toLowerCase();
    if (/distra|redes? socia|instagram|tiktok|youtube|celular|aba/.test(text)) {
      return { type: 'distraction-streak', minStreak: 2 };
    }
    if (/interromp|parar|travar no meio|pausar/.test(text)) {
      return { type: 'focus-interrupted' };
    }
    if (/energia|ansied|desânim|desanim|humor|cansa/.test(text)) {
      return { type: 'low-checkin', maxRating: 40 };
    }
    return { type: 'task-postponed', minPostpones: 1 };
  }
}
