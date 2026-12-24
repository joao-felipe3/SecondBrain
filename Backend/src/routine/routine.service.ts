import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { userIdOr } from '../shared/user/default-user';
import { RoutineBlock } from './routine-block.schema';
import { ROUTINE_TEMPLATES, templateById } from './routine-templates';
import {
  buildDayBudget,
  isDayKey,
  overcommitState,
  routineEnergyCost,
  plannableAfter,
  weeklyCapacity,
  type DayBudget,
  type Overcommit,
  type RoutineBlockData,
} from './routine.util';
import type { CreateRoutineBlockDto, UpdateRoutineBlockDto } from './dto/routine.dto';

/** Limite de blocos por usuário: a rotina é um esqueleto do dia, não um diário. */
export const MAX_ROUTINE_BLOCKS = 60;

export interface RoutineBlockView extends RoutineBlockData {
  energyCost: number | null;
  isAnchor: boolean;
  exceptions: string[];
  templateId: string | null;
}

export interface BudgetView extends DayBudget {
  /** O usuário tem rotina cadastrada (sem ela, o dia é o padrão e a capacidade vem das configurações). */
  hasRoutine: boolean;
  overcommit: Overcommit | null;
}

const uniqueSorted = (days: number[]) => [...new Set(days)].sort((a, b) => a - b);

function toView(doc: Record<string, unknown>): RoutineBlockView {
  return {
    id: String(doc._id),
    name: String(doc.name),
    kind: doc.kind as RoutineBlockView['kind'],
    daysOfWeek: (doc.daysOfWeek as number[]) ?? [],
    startMinute: Number(doc.startMinute),
    durationMinutes: Number(doc.durationMinutes),
    isAnchor: doc.isAnchor === true,
    energyCost: typeof doc.energyCost === 'number' ? doc.energyCost : null,
    exceptions: (doc.exceptions as string[]) ?? [],
    templateId: (doc.templateId as string | null) ?? null,
  };
}

/** Rotina Invisível: o que o dia já traz comprometido. Os cálculos de dia ficam em `routine.util.ts` (puros). */
@Injectable()
export class RoutineService {
  constructor(@InjectModel(RoutineBlock.name) private readonly model: Model<RoutineBlock>) {}

  async list(userId?: string): Promise<RoutineBlockView[]> {
    const rows = await this.model
      .find({ userId: userIdOr(userId) })
      .sort({ startMinute: 1 })
      .lean()
      .exec();
    return (rows as unknown as Array<Record<string, unknown>>).map(toView);
  }

  async create(userId: string | undefined, dto: CreateRoutineBlockDto): Promise<RoutineBlockView> {
    const owner = userIdOr(userId);
    if ((await this.model.countDocuments({ userId: owner })) >= MAX_ROUTINE_BLOCKS) {
      throw new BadRequestException(`A rotina aceita até ${MAX_ROUTINE_BLOCKS} blocos.`);
    }
    const created = await this.model.create({
      userId: owner,
      name: dto.name.trim(),
      kind: dto.kind,
      daysOfWeek: uniqueSorted(dto.daysOfWeek),
      startMinute: dto.startMinute,
      durationMinutes: dto.durationMinutes,
      isAnchor: dto.isAnchor === true,
      energyCost: dto.energyCost ?? null,
    });
    return toView(created.toObject() as unknown as Record<string, unknown>);
  }

  async update(
    userId: string | undefined,
    id: string,
    dto: UpdateRoutineBlockDto,
  ): Promise<RoutineBlockView> {
    const patch: Record<string, unknown> = {};
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.kind !== undefined) patch.kind = String(dto.kind);
    if (dto.daysOfWeek !== undefined) patch.daysOfWeek = uniqueSorted(dto.daysOfWeek.map(Number));
    if (dto.startMinute !== undefined) patch.startMinute = Number(dto.startMinute);
    if (dto.durationMinutes !== undefined) patch.durationMinutes = Number(dto.durationMinutes);
    if (dto.isAnchor !== undefined) patch.isAnchor = dto.isAnchor === true;
    if (dto.energyCost !== undefined)
      patch.energyCost = dto.energyCost === null ? null : Number(dto.energyCost);
    const updated = await this.model
      .findOneAndUpdate({ _id: this.objectId(id), userId: userIdOr(userId) }, patch, {
        returnDocument: 'after',
      })
      .lean()
      .exec();
    if (!updated) throw new NotFoundException('Bloco da rotina não encontrado.');
    return toView(updated as unknown as Record<string, unknown>);
  }

  async remove(userId: string | undefined, id: string): Promise<{ deleted: true }> {
    const result = await this.model
      .deleteOne({ _id: this.objectId(id), userId: userIdOr(userId) })
      .exec();
    if (result.deletedCount === 0) throw new NotFoundException('Bloco da rotina não encontrado.');
    return { deleted: true };
  }

  /** Pula a ocorrência que começa neste dia (feriado, falta de aula). */
  async addException(userId: string | undefined, id: string, date: string): Promise<RoutineBlockView> {
    return this.changeExceptions(userId, id, { $addToSet: { exceptions: this.dayKey(date) } });
  }

  async removeException(
    userId: string | undefined,
    id: string,
    date: string,
  ): Promise<RoutineBlockView> {
    return this.changeExceptions(userId, id, { $pull: { exceptions: this.dayKey(date) } });
  }

  /** Aplica um modelo pronto. Com rotina já cadastrada, só com `replace` (nada some sem o usuário pedir). */
  async applyTemplate(
    userId: string | undefined,
    templateId: string,
    replace = false,
  ): Promise<RoutineBlockView[]> {
    const template = templateById(templateId);
    if (!template) throw new NotFoundException('Modelo de rotina não encontrado.');
    const owner = userIdOr(userId);
    const existing = await this.model.countDocuments({ userId: owner });
    if (existing > 0 && !replace) {
      throw new ConflictException(
        'Você já tem uma rotina. Para trocá-la pelo modelo, confirme a substituição.',
      );
    }
    if (existing > 0) await this.model.deleteMany({ userId: owner }).exec();
    await this.model.insertMany(
      template.blocks.map((block) => ({
        userId: owner,
        ...block,
        isAnchor: block.isAnchor === true,
        energyCost: null,
        exceptions: [],
        templateId: template.id,
      })),
    );
    return this.list(owner);
  }

  templates() {
    return ROUTINE_TEMPLATES.map(({ id, name, description, blocks }) => ({
      id,
      name,
      description,
      blockCount: blocks.length,
    }));
  }

  /** Orçamento do dia: horas livres, folga, capacidade e, com `plannedMinutes`, folgado, apertado ou estourou. */
  async budget(userId: string | undefined, date: string, plannedMinutes?: number): Promise<BudgetView> {
    this.dayKey(date);
    const blocks = await this.list(userId);
    const budget = buildDayBudget(blocks, date);
    return {
      ...budget,
      hasRoutine: blocks.length > 0,
      overcommit:
        plannedMinutes === undefined ? null : overcommitState(plannedMinutes, budget.freeMinutes),
    };
  }

  /**
   * Capacidade do dia para o plano: o que cabe planejar depois de descontar a rotina e a folga. `null` sem rotina
   * cadastrada (aí vale a capacidade fixa das configurações, como antes).
   */
  async capacityFor(userId: string | undefined, date: string): Promise<number | null> {
    const blocks = await this.list(userId);
    return blocks.length ? buildDayBudget(blocks, date).plannableMinutes : null;
  }

  /** O que cabe planejar em cada dia a partir de `date` e o que ainda resta do primeiro; `null` sem rotina. */
  async freeTimeFrom(
    userId: string | undefined,
    date: string,
    days: number,
    nowMinute: number,
  ): Promise<{ days: number[]; leftToday: number } | null> {
    const blocks = await this.list(userId);
    if (!blocks.length) return null;
    const { perDay } = weeklyCapacity(blocks, date, days);
    return {
      days: perDay.map(({ plannableMinutes }) => plannableMinutes),
      leftToday: plannableAfter(blocks, date, nowMinute),
    };
  }

  /** Energia que a rotina do dia pede, só dos blocos que terminam depois de `afterMinute`. */
  async energyCostOn(userId: string | undefined, date: string, afterMinute = 0): Promise<number> {
    return routineEnergyCost(await this.list(userId), date, afterMinute);
  }

  /** O que cabe planejar nos próximos 7 dias a partir de `date`; alimenta a sugestão de horas por semana (Fase 8). */
  async weekly(userId: string | undefined, date: string) {
    this.dayKey(date);
    const blocks = await this.list(userId);
    const week = weeklyCapacity(blocks, date);
    return { hasRoutine: blocks.length > 0, ...week, hours: Math.round((week.minutes / 60) * 10) / 10 };
  }

  private async changeExceptions(
    userId: string | undefined,
    id: string,
    update: Record<string, unknown>,
  ) {
    const updated = await this.model
      .findOneAndUpdate({ _id: this.objectId(id), userId: userIdOr(userId) }, update, {
        returnDocument: 'after',
      })
      .lean()
      .exec();
    if (!updated) throw new NotFoundException('Bloco da rotina não encontrado.');
    return toView(updated as unknown as Record<string, unknown>);
  }

  private objectId(id: string): string {
    if (!isValidObjectId(id)) throw new NotFoundException('Bloco da rotina não encontrado.');
    return String(id);
  }

  private dayKey(date: string): string {
    if (!isDayKey(date)) throw new BadRequestException('O dia precisa ser AAAA-MM-DD.');
    return date;
  }
}
