import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CharacterService } from '../../gamification/services/character.service';
import { EnergyReaderService } from '../../gamification/services/energy-reader.service';
import { momentFacts } from '../../journal/rules/moment-facts.util';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import type { TechniqueDto } from '../dto/mirror.dto';
import type { PatternContext } from '../rules/patterns.util';
import { TECHNIQUE_LIMITS, TECHNIQUE_TEXT, fitsTask } from '../rules/technique.util';
import { Technique } from '../schemas/technique.schema';
import { PatternsService } from './patterns.service';

const DUPLICATE_KEY = 11000;

export interface TechniqueView {
  id: string;
  when: string;
  action: string;
  context: PatternContext | null;
  fromPattern: string | null;
}

const viewOf = (
  row: Pick<Technique, '_id' | 'when' | 'action' | 'context' | 'patternKey'>,
): TechniqueView => ({
  id: String(row._id),
  when: row.when,
  action: row.action,
  context: row.context ?? null,
  fromPattern: row.patternKey ?? null,
});

const contextOf = (tag?: string | null): PatternContext | null => {
  const value = tag?.trim().toLowerCase().replace(/^#+/, '');
  return value ? { type: 'tag', value } : null;
};

@Injectable()
export class TechniquesService {
  constructor(
    @InjectModel(Technique.name) private readonly techniques: Model<Technique>,
    private readonly patterns: PatternsService,
    private readonly tasks: TaskRepository,
    private readonly character: CharacterService,
    private readonly energy: EnergyReaderService,
  ) {}

  async list(userId: string): Promise<TechniqueView[]> {
    const rows = await this.techniques
      .find({ userId: { $eq: userId } })
      .sort({ createdAt: -1, _id: -1 })
      .lean();
    return rows.map(viewOf);
  }

  async create(userId: string, { when, action, tag }: TechniqueDto): Promise<TechniqueView> {
    await this.assertRoom(userId);
    return viewOf(await this.techniques.create({ userId, when, action, context: contextOf(tag) }));
  }

  /** O padrão vira uma nota, já ligada à situação em que ele aparece (item 30). */
  async createFromPattern(userId: string, key: string): Promise<TechniqueView> {
    const { topic, context } = await this.patterns.require(userId, key);
    const own = { userId: { $eq: userId }, patternKey: { $eq: key } };
    const existing = await this.techniques.findOne(own).lean();
    if (existing) return viewOf(existing);
    await this.assertRoom(userId);
    const { when, then } = TECHNIQUE_TEXT[topic];
    try {
      return viewOf(
        await this.techniques.create({ userId, when, action: then, context, patternKey: key }),
      );
    } catch (error) {
      if ((error as { code?: number })?.code !== DUPLICATE_KEY) throw error;
      return viewOf(await this.techniques.findOne(own).orFail().lean());
    }
  }

  async update(userId: string, id: string, { when, action, tag }: TechniqueDto): Promise<TechniqueView> {
    const row = await this.techniques
      .findOneAndUpdate(
        { _id: { $eq: id }, userId: { $eq: userId } },
        // sem `tag` no pedido, a situação fica como está
        { $set: { when, action, ...(tag === undefined ? {} : { context: contextOf(tag) }) } },
        { returnDocument: 'after' },
      )
      .lean();
    if (!row) throw new NotFoundException('Técnica não encontrada.');
    return viewOf(row);
  }

  async remove(userId: string, id: string): Promise<{ deleted: true }> {
    const { deletedCount } = await this.techniques.deleteOne({
      _id: { $eq: id },
      userId: { $eq: userId },
    });
    if (!deletedCount) throw new NotFoundException('Técnica não encontrada.');
    return { deleted: true };
  }

  /** As técnicas que combinam com esta tarefa agora. */
  async forTask(userId: string, taskId: string, now: Date = new Date()): Promise<TechniqueView[]> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundException('Tarefa não encontrada.');
    if (task.isConcluded) return [];
    const [all, tz, energy] = await Promise.all([
      this.list(userId),
      this.character.tzOf(userId),
      this.energy.read(userId, now),
    ]);
    const facts = momentFacts(
      task as unknown as Record<string, unknown>,
      now,
      tz,
      energy.fallback ? null : energy.level,
    );
    const situation = { facts, postponeCount: task.postponeCount ?? 0 };
    return all
      .filter((technique) => fitsTask(technique.context, situation))
      .slice(0, TECHNIQUE_LIMITS.suggested);
  }

  private async assertRoom(userId: string): Promise<void> {
    const count = await this.techniques.countDocuments({ userId: { $eq: userId } });
    if (count >= TECHNIQUE_LIMITS.total) {
      throw new BadRequestException(`O limite é de ${TECHNIQUE_LIMITS.total} técnicas.`);
    }
  }
}
