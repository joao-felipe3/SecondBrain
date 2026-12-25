import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  TaskTemplate,
  type HabitCategory,
  type HabitFrequency,
  type TemplateFields,
  type TemplateKind,
} from './task-template.schema';
import { TEMPLATE_LIMITS } from './templates.limits';

const KINDS: readonly TemplateKind[] = ['task', 'habit', 'project'];
const FREQUENCIES: readonly HabitFrequency[] = [
  'daily',
  'weekdays',
  'weekly',
  'biweekly',
  'monthly',
  'weekly-goal',
];
const CATEGORIES: readonly HabitCategory[] = [
  'health',
  'productivity',
  'learning',
  'fitness',
  'mindfulness',
  'other',
];

const intInRange = (value: unknown, min: number, max: number): number | null => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : null;
};

/** Nome do modelo: aparado, de 1 a 60 caracteres. `null` se não serve. */
export function sanitizeTemplateName(value: unknown): string | null {
  const name = typeof value === 'string' ? value.trim() : '';
  return name && name.length <= TEMPLATE_LIMITS.maxNameLength ? name : null;
}

/** Deixa só os campos conhecidos, no formato e na faixa certos. `null` se não há nome de tarefa. */
export function sanitizeTemplateFields(input: unknown): TemplateFields | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;

  const name =
    typeof raw.name === 'string' ? raw.name.trim().slice(0, TEMPLATE_LIMITS.maxTaskNameLength) : '';
  if (!name) return null;

  const checklist = (Array.isArray(raw.checklist) ? (raw.checklist as unknown[]) : [])
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, TEMPLATE_LIMITS.maxChecklistItemLength))
    .filter(Boolean)
    .slice(0, TEMPLATE_LIMITS.maxChecklistItems);

  const projectId =
    typeof raw.projectId === 'string' && raw.projectId.trim() ? raw.projectId.trim().slice(0, 64) : null;

  const description =
    typeof raw.description === 'string'
      ? raw.description.trim().slice(0, TEMPLATE_LIMITS.maxDescriptionLength)
      : '';

  // campos de hábito: só entram quando vêm válidos (o formato dos modelos de tarefa não muda)
  const rule =
    raw.recurringRule && typeof raw.recurringRule === 'object'
      ? (raw.recurringRule as Record<string, unknown>)
      : null;
  const frequency = FREQUENCIES.find((f) => f === rule?.frequency);
  const interval = intInRange(rule?.interval ?? 1, 1, TEMPLATE_LIMITS.maxHabitInterval);
  // dias da semana (0 = domingo a 6 = sábado), sem repetir
  const daysOfWeek = [
    ...new Set(
      (Array.isArray(rule?.daysOfWeek) ? (rule.daysOfWeek as unknown[]) : [])
        .map((day) => intInRange(day, 0, 6))
        .filter((day): day is number => day !== null),
    ),
  ].sort((a, b) => a - b);
  const weekly = frequency === 'weekly-goal';
  const target = intInRange(raw.target, 1, 7);
  const category = CATEGORIES.find((c) => c === raw.category);

  return {
    name,
    priority: intInRange(raw.priority, 1, 4),
    difficulty: intInRange(raw.difficulty, 1, 4),
    pomodorosPlanned: intInRange(raw.pomodorosPlanned, 1, 12),
    projectId,
    checklist,
    ...(description ? { description } : {}),
    ...(frequency
      ? {
          recurringRule: {
            frequency,
            interval: interval ?? 1,
            ...(daysOfWeek.length && !weekly ? { daysOfWeek } : {}),
            ...(weekly ? { timesPerWeek: intInRange(rule?.timesPerWeek, 1, 7) ?? 1 } : {}),
          },
        }
      : {}),
    ...(target !== null ? { target } : {}),
    ...(category ? { category } : {}),
  };
}

export interface TemplateInput {
  name?: unknown;
  kind?: unknown;
  fields?: unknown;
}

@Injectable()
export class TemplatesService {
  constructor(@InjectModel(TaskTemplate.name) private readonly model: Model<TaskTemplate>) {}

  list(userId: string) {
    return this.model.find({ userId: String(userId) }).sort({ createdAt: 1 });
  }

  async create(userId: string, input: TemplateInput) {
    const name = sanitizeTemplateName(input?.name);
    if (!name) throw new BadRequestException('Dê um nome ao modelo (até 60 caracteres).');
    const fields = sanitizeTemplateFields(input?.fields);
    if (!fields) throw new BadRequestException('O modelo precisa de um nome de tarefa.');
    const kind = KINDS.find((k) => k === input?.kind) ?? 'task';
    // modelo de hábito sem regra de repetição repete todo dia
    if (kind === 'habit' && !fields.recurringRule)
      fields.recurringRule = { frequency: 'daily', interval: 1 };

    const uid = String(userId);
    if ((await this.model.countDocuments({ userId: uid })) >= TEMPLATE_LIMITS.maxPerUser) {
      throw new BadRequestException(
        `Você já tem ${TEMPLATE_LIMITS.maxPerUser} modelos; apague um antes.`,
      );
    }
    const nameRegex = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    if (await this.model.exists({ userId: uid, name: nameRegex })) {
      throw new BadRequestException('Já existe um modelo com esse nome.');
    }
    return this.model.create({ userId: uid, name, kind, fields });
  }

  async rename(userId: string, id: string, rawName: unknown) {
    const name = sanitizeTemplateName(rawName);
    if (!name) throw new BadRequestException('Dê um nome ao modelo (até 60 caracteres).');
    const uid = String(userId);
    const nameRegex = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    if (await this.model.exists({ userId: uid, name: nameRegex, _id: { $ne: id } })) {
      throw new BadRequestException('Já existe um modelo com esse nome.');
    }
    const updated = await this.model.findOneAndUpdate(
      { _id: id, userId: uid },
      { $set: { name } },
      { returnDocument: 'after' },
    );
    if (!updated) throw new NotFoundException('Modelo não encontrado.');
    return updated;
  }

  async remove(userId: string, id: string) {
    const removed = await this.model.findOneAndDelete({ _id: id, userId: String(userId) });
    if (!removed) throw new NotFoundException('Modelo não encontrado.');
    return { deleted: true };
  }
}
