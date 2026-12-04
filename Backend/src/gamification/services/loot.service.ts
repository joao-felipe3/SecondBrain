import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { GameLoot, LOOT_LIMITS } from '../schemas/game-loot.schema';
import { TemplatesService } from '../../templates/templates.service';
import { TEMPLATE_LIMITS } from '../../templates/templates.limits';

export interface LootInput {
  title?: unknown;
  note?: unknown;
  steps?: unknown;
  tags?: unknown;
  sourceTaskId?: unknown;
  sourceTaskName?: unknown;
  projectId?: unknown;
}

const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Etiquetas: minúsculas, sem `#`, sem repetir, no máximo 8. */
export function cleanTags(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const tags: string[] = [];
  for (const raw of input) {
    const tag = clean(raw, LOOT_LIMITS.tagMax).replace(/^#+/, '').toLowerCase();
    if (tag && !tags.includes(tag)) tags.push(tag);
    if (tags.length >= LOOT_LIMITS.maxTags) break;
  }
  return tags;
}

/** Passos: textos não vazios, no máximo 10. */
export function cleanSteps(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((s) => clean(s, LOOT_LIMITS.stepMax))
    .filter(Boolean)
    .slice(0, LOOT_LIMITS.maxSteps);
}

/**
 * Loot de conhecimento (itens 16 e 17): guardar, listar com busca e etiquetas, apagar. Ao guardar, cria também um modelo
 * de tarefa (`templates`) com o título, a nota e os passos; se não der (limite de modelos, nome repetido), o loot fica
 * guardado do mesmo jeito, sem modelo.
 */
@Injectable()
export class LootService {
  private readonly logger = new Logger(LootService.name);

  constructor(
    @InjectModel(GameLoot.name) private readonly loot: Model<GameLoot>,
    private readonly templates: TemplatesService,
  ) {}

  async list(userId: string, query: { q?: string; tag?: string } = {}) {
    const filter: Record<string, unknown> = { userId };
    const q = clean(query.q, 60);
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ title: rx }, { note: rx }, { steps: rx }, { tags: rx }];
    }
    const tag = clean(query.tag, LOOT_LIMITS.tagMax).toLowerCase();
    if (tag) filter.tags = tag;
    return this.loot.find(filter).sort({ createdAt: -1, _id: -1 }).limit(LOOT_LIMITS.maxPerUser).lean();
  }

  /** Todas as etiquetas usadas, com quantos loots cada uma tem. */
  async tags(userId: string): Promise<Array<{ tag: string; count: number }>> {
    const rows = await this.loot.find({ userId }).select({ tags: 1 }).lean();
    const counts = new Map<string, number>();
    for (const row of rows)
      for (const tag of row.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  async create(userId: string, input: LootInput) {
    const title = clean(input?.title, LOOT_LIMITS.titleMax);
    if (!title) throw new BadRequestException('O loot precisa de um título.');
    if ((await this.loot.countDocuments({ userId })) >= LOOT_LIMITS.maxPerUser) {
      throw new BadRequestException(`No máximo ${LOOT_LIMITS.maxPerUser} loots; apague um antes.`);
    }
    const note = clean(input.note, LOOT_LIMITS.noteMax);
    const steps = cleanSteps(input.steps);
    const sourceTaskId = clean(input.sourceTaskId, 64) || null;
    const projectId = clean(input.projectId, 64);

    let templateId: string | null = null;
    let templateError: string | null = null;
    try {
      const template = await this.templates.create(userId, {
        name: title.slice(0, TEMPLATE_LIMITS.maxNameLength),
        kind: 'task',
        fields: {
          name: title.slice(0, TEMPLATE_LIMITS.maxTaskNameLength),
          checklist: steps.slice(0, TEMPLATE_LIMITS.maxChecklistItems),
          description: note.slice(0, TEMPLATE_LIMITS.maxDescriptionLength),
          projectId: Types.ObjectId.isValid(projectId) ? projectId : null,
        },
      });
      templateId = String(template._id);
    } catch (error) {
      templateError = (error as Error)?.message ?? 'Não foi possível criar o modelo.';
      this.logger.warn(`Loot sem modelo: ${templateError}`);
    }

    const doc = await this.loot.create({
      userId,
      title,
      note,
      steps,
      tags: cleanTags(input.tags),
      sourceTaskId,
      sourceTaskName: clean(input.sourceTaskName, 120),
      projectId: projectId || null,
      templateId,
    });
    return { ...doc.toObject(), templateError };
  }

  async remove(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Loot não encontrado.');
    const result = await this.loot.deleteOne({ _id: id, userId });
    if (!result.deletedCount) throw new NotFoundException('Loot não encontrado.');
    return { deleted: true };
  }
}
