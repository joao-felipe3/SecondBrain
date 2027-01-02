import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { RoutineService } from '../routine/routine.service';
import { addDays } from '../routine/routine.util';
import {
  DomainEventBus,
  DomainEvents,
  HealthMealCompletedEvent,
  HealthPlanActionEvent,
} from '../shared/events';
import { userIdOr } from '../shared/user/default-user';
import type {
  CreateRecipeDto,
  RepeatWeekPlanDto,
  SaveMealPlanTemplateDto,
  UpdateMealSlotDto,
  UpdateRecipeDto,
  UpsertHealthProfileDto,
} from './nutrition.dto';
import { compact } from '../shared/persistence/plain';
import {
  cloneSlotsForWeek,
  defaultMealSlotsTemplate,
  deriveWeekMealSlotsFromRoutine,
  evaluateRecipeForSlot,
  mergeRoutineIntoMealSlots,
  normalizeTagList,
  normalizeTrainingDays,
} from './nutrition.rules';
import { weekStartFor } from './nutrition-today';
import type {
  DefaultMealSlot,
  HealthGoal,
  HealthPrivacySettings,
  MealPlanSlotData,
  MealType,
  NutritionTargetSettings,
  RecipeIngredient,
  SlotCompatibilityWarning,
} from './nutrition.types';
import { BatchPrepPlan } from './schemas/batch-prep-plan.schema';
import { BodyMeasurement } from './schemas/body-measurement.schema';
import { HealthProfile } from './schemas/health-profile.schema';
import { NutritionFood } from './schemas/nutrition-food.schema';
import { NutritionMealLog } from './schemas/nutrition-meal-log.schema';
import { NutritionRecipe } from './schemas/nutrition-recipe.schema';
import { NutritionWeeklyReview } from './schemas/nutrition-weekly-review.schema';
import { PantryItem } from './schemas/pantry-item.schema';
import { ShoppingList } from './schemas/shopping-list.schema';
import { WeeklyMealPlan } from './schemas/weekly-meal-plan.schema';

export interface HealthProfileView {
  id: string | null;
  goal: HealthGoal;
  goalNote: string;
  allergies: string[];
  restrictions: string[];
  dislikes: string[];
  equipment: string[];
  trainingDays: number[];
  defaultMealSlots: DefaultMealSlot[];
  privacy: HealthPrivacySettings;
  numberlessMode: boolean;
  measurementRemindersEnabled: boolean;
  nutritionTargets: NutritionTargetSettings | null;
}

export interface RecipeView {
  id: string;
  title: string;
  description: string;
  mealTypes: MealType[];
  ingredients: RecipeIngredient[];
  servings: number;
  prepMinutes: number;
  estimatedCostBrl: number | null;
  shelfLifeDays: number | null;
  freezerDays: number | null;
  canFreeze: boolean;
  portable: boolean;
  needsReheat: boolean;
  isPlanB: boolean;
  tags: string[];
  instructions: string;
  archived: boolean;
}

export interface MealPlanSlotView extends MealPlanSlotData {
  warnings: SlotCompatibilityWarning[];
}

export interface WeeklyMealPlanView {
  id: string | null;
  weekStart: string;
  weekEnd: string;
  persisted: boolean;
  isTemplate: boolean;
  templateName: string | null;
  notes: string;
  routineSyncedAt: string | null;
  slots: MealPlanSlotView[];
}

export interface RecipeFilters {
  mealType?: string;
  isPlanB?: boolean;
  portable?: boolean;
  canFreeze?: boolean;
  q?: string;
  includeArchived?: boolean;
}

function asRec(val: unknown): Record<string, unknown> {
  return (val ?? {}) as Record<string, unknown>;
}

function asRecOrNull(val: unknown): Record<string, unknown> | null {
  return val ? (val as Record<string, unknown>) : null;
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function asDate(val: unknown): Date | null {
  if (val instanceof Date) return val;
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  return null;
}

function toProfileView(doc: Record<string, unknown> | null): HealthProfileView {
  if (!doc) {
    return {
      id: null,
      goal: 'maintain',
      goalNote: '',
      allergies: [],
      restrictions: [],
      dislikes: [],
      equipment: [],
      trainingDays: [1, 3, 5],
      defaultMealSlots: defaultMealSlotsTemplate(),
      privacy: { allowHealthAi: false },
      numberlessMode: false,
      measurementRemindersEnabled: false,
      nutritionTargets: null,
    };
  }
  const slots = (doc.defaultMealSlots as DefaultMealSlot[] | undefined) ?? [];
  const privacy = (doc.privacy as HealthPrivacySettings | undefined) ?? { allowHealthAi: false };
  return {
    id: String(doc._id),
    goal: (doc.goal as HealthGoal) ?? 'maintain',
    goalNote: asStr(doc.goalNote),
    allergies: (doc.allergies as string[]) ?? [],
    restrictions: (doc.restrictions as string[]) ?? [],
    dislikes: (doc.dislikes as string[]) ?? [],
    equipment: (doc.equipment as string[]) ?? [],
    trainingDays: (doc.trainingDays as number[]) ?? [1, 3, 5],
    defaultMealSlots: slots.length > 0 ? slots : defaultMealSlotsTemplate(),
    privacy: { allowHealthAi: privacy.allowHealthAi === true },
    numberlessMode: doc.numberlessMode === true,
    measurementRemindersEnabled: doc.measurementRemindersEnabled === true,
    nutritionTargets: (doc.nutritionTargets as NutritionTargetSettings | null) ?? null,
  };
}

function toRecipeView(doc: Record<string, unknown>): RecipeView {
  return {
    id: String(doc._id),
    title: asStr(doc.title),
    description: asStr(doc.description),
    mealTypes: ((doc.mealTypes as MealType[]) ?? ['any']).slice(),
    ingredients: ((doc.ingredients as RecipeIngredient[]) ?? []).map((i) => ({ ...i })),
    servings: Number(doc.servings ?? 2),
    prepMinutes: Number(doc.prepMinutes ?? 20),
    estimatedCostBrl: typeof doc.estimatedCostBrl === 'number' ? doc.estimatedCostBrl : null,
    shelfLifeDays: typeof doc.shelfLifeDays === 'number' ? doc.shelfLifeDays : null,
    freezerDays: typeof doc.freezerDays === 'number' ? doc.freezerDays : null,
    canFreeze: doc.canFreeze === true,
    portable: doc.portable !== false,
    needsReheat: doc.needsReheat === true,
    isPlanB: doc.isPlanB === true,
    tags: (doc.tags as string[]) ?? [],
    instructions: asStr(doc.instructions),
    archived: doc.archived === true,
  };
}

function sanitizeSlots(slots: readonly DefaultMealSlot[]): DefaultMealSlot[] {
  const seen = new Set<string>();
  const out: DefaultMealSlot[] = [];
  for (const s of slots) {
    const key = String(s.slotKey ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      slotKey: key,
      label: String(s.label ?? key)
        .trim()
        .slice(0, 60),
      minuteOfDay: Math.max(0, Math.min(1439, Math.round(s.minuteOfDay))),
      defaultLocation: s.defaultLocation,
      defaultCanReheat: s.defaultCanReheat === true,
      defaultDurationMinutes: Math.max(5, Math.min(180, Math.round(s.defaultDurationMinutes))),
    });
  }
  return out.sort((a, b) => a.minuteOfDay - b.minuteOfDay);
}

function assertObjectId(id: string, label: string): void {
  if (!isValidObjectId(id)) {
    throw new BadRequestException(`${label} inválido.`);
  }
}

function sanitizeRecipePayload(dto: CreateRecipeDto) {
  return {
    title: dto.title.trim(),
    description: (dto.description ?? '').trim(),
    mealTypes: dto.mealTypes?.length ? dto.mealTypes : (['any'] as MealType[]),
    ingredients: (dto.ingredients ?? []).map((i) => ({
      name: i.name.trim(),
      quantity: Math.max(0, Number(i.quantity)),
      unit: i.unit.trim() || 'un',
      aisle: i.aisle,
      optional: i.optional === true,
    })),
    servings: dto.servings ?? 2,
    prepMinutes: dto.prepMinutes ?? 20,
    estimatedCostBrl: dto.estimatedCostBrl ?? null,
    shelfLifeDays: dto.shelfLifeDays ?? null,
    freezerDays: dto.freezerDays ?? null,
    canFreeze: dto.canFreeze === true,
    portable: dto.portable !== false,
    needsReheat: dto.needsReheat === true,
    isPlanB: dto.isPlanB === true,
    tags: normalizeTagList(dto.tags, 20),
    instructions: (dto.instructions ?? '').trim(),
  };
}

function applySlotPatch(slot: MealPlanSlotData, dto: UpdateMealSlotDto): MealPlanSlotData {
  return {
    ...slot,
    plannedMinute: dto.plannedMinute ?? slot.plannedMinute,
    location: dto.location ?? slot.location,
    availableMinutes: dto.availableMinutes ?? slot.availableMinutes,
    canReheat: dto.canReheat ?? slot.canReheat,
    recipeId: dto.recipeId !== undefined ? dto.recipeId : slot.recipeId,
    mealTitle: dto.mealTitle !== undefined ? dto.mealTitle.trim() : slot.mealTitle,
    servings: dto.servings ?? slot.servings,
    planBRecipeId: dto.planBRecipeId !== undefined ? dto.planBRecipeId : slot.planBRecipeId,
    planBTitle: dto.planBTitle !== undefined ? dto.planBTitle.trim() : slot.planBTitle,
    activeChoice: dto.activeChoice ?? slot.activeChoice,
    status: dto.status ?? slot.status,
    notes: dto.notes !== undefined ? dto.notes.trim() : slot.notes,
  };
}

/**
 * Serviço da Cozinha da Casa do Herói (Fase 19 — Fatia 1):
 * perfil alimentar/treino, receitas, cardápio semanal sobre a Rotina Invisível, Plano B e templates.
 */
@Injectable()
export class NutritionService {
  constructor(
    @InjectModel(HealthProfile.name) private readonly profileModel: Model<HealthProfile>,
    @InjectModel(NutritionRecipe.name) private readonly recipeModel: Model<NutritionRecipe>,
    @InjectModel(WeeklyMealPlan.name) private readonly planModel: Model<WeeklyMealPlan>,
    private readonly routine: RoutineService,
    private readonly ledger: GameLedgerService,
    @Optional() @InjectModel(PantryItem.name) private readonly pantryModel?: Model<PantryItem>,
    @Optional() @InjectModel(ShoppingList.name) private readonly shoppingModel?: Model<ShoppingList>,
    @Optional() @InjectModel(BatchPrepPlan.name) private readonly prepModel?: Model<BatchPrepPlan>,
    @Optional() @InjectModel(NutritionFood.name) private readonly foodModel?: Model<NutritionFood>,
    @Optional()
    @InjectModel(NutritionMealLog.name)
    private readonly mealLogModel?: Model<NutritionMealLog>,
    @Optional() private readonly events?: DomainEventBus,
    @Optional()
    @InjectModel(NutritionWeeklyReview.name)
    private readonly reviewModel?: Model<NutritionWeeklyReview>,
    @Optional()
    @InjectModel(BodyMeasurement.name)
    private readonly measurementModel?: Model<BodyMeasurement>,
  ) {}

  // ----------------------------------------------------------------------------------------------- perfil

  async getProfile(userId: string | undefined): Promise<HealthProfileView> {
    const uid = userIdOr(userId);
    const doc = await this.profileModel
      .findOne({ userId: { $eq: uid } })
      .lean()
      .exec();
    return toProfileView(doc as Record<string, unknown> | null);
  }

  async upsertProfile(
    userId: string | undefined,
    dto: UpsertHealthProfileDto,
  ): Promise<HealthProfileView> {
    const uid = userIdOr(userId);
    const current = await this.getProfile(uid);
    const nextSlots =
      dto.defaultMealSlots !== undefined
        ? sanitizeSlots(dto.defaultMealSlots)
        : current.defaultMealSlots;

    const payload = {
      userId: uid,
      goal: dto.goal ?? current.goal,
      goalNote: dto.goalNote !== undefined ? dto.goalNote.trim() : current.goalNote,
      allergies: dto.allergies !== undefined ? normalizeTagList(dto.allergies) : current.allergies,
      restrictions:
        dto.restrictions !== undefined ? normalizeTagList(dto.restrictions) : current.restrictions,
      dislikes: dto.dislikes !== undefined ? normalizeTagList(dto.dislikes) : current.dislikes,
      equipment: dto.equipment !== undefined ? normalizeTagList(dto.equipment) : current.equipment,
      trainingDays:
        dto.trainingDays !== undefined ? normalizeTrainingDays(dto.trainingDays) : current.trainingDays,
      defaultMealSlots: nextSlots.length > 0 ? nextSlots : defaultMealSlotsTemplate(),
      privacy: {
        allowHealthAi: dto.privacy?.allowHealthAi ?? current.privacy.allowHealthAi,
      },
      numberlessMode: dto.numberlessMode ?? current.numberlessMode,
      measurementRemindersEnabled:
        dto.measurementRemindersEnabled ?? current.measurementRemindersEnabled,
      nutritionTargets:
        dto.nutritionTargets !== undefined ? dto.nutritionTargets : current.nutritionTargets,
    };

    const saved = await this.profileModel
      .findOneAndUpdate(
        { userId: { $eq: uid } },
        { $set: payload },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();
    return toProfileView(asRecOrNull(saved));
  }

  // --------------------------------------------------------------------------------------------- receitas

  async listRecipes(userId: string | undefined, filters: RecipeFilters = {}): Promise<RecipeView[]> {
    const uid = userIdOr(userId);
    const query: Record<string, unknown> = { userId: { $eq: uid } };
    if (!filters.includeArchived) query.archived = { $ne: true };
    if (filters.isPlanB) query.isPlanB = { $eq: true };
    if (filters.portable) query.portable = { $eq: true };
    if (filters.canFreeze) query.canFreeze = { $eq: true };

    const docs = await this.recipeModel.find(query).sort({ updatedAt: -1 }).lean().exec();
    let list = docs.map((d) => toRecipeView(asRec(d)));

    if (filters.mealType && filters.mealType !== 'all') {
      list = list.filter(
        (r) => r.mealTypes.includes('any') || r.mealTypes.includes(filters.mealType as MealType),
      );
    }
    if (filters.q?.trim()) {
      const needle = filters.q.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.title.toLowerCase().includes(needle) ||
          r.description.toLowerCase().includes(needle) ||
          r.tags.some((t) => t.toLowerCase().includes(needle)) ||
          r.ingredients.some((i) => i.name.toLowerCase().includes(needle)),
      );
    }
    return list;
  }

  async createRecipe(userId: string | undefined, dto: CreateRecipeDto): Promise<RecipeView> {
    const uid = userIdOr(userId);
    if (!dto.title?.trim()) throw new BadRequestException('Informe o nome da receita.');
    const created = await this.recipeModel.create({
      userId: uid,
      ...sanitizeRecipePayload(dto),
      archived: false,
    });
    return toRecipeView(created.toObject() as unknown as Record<string, unknown>);
  }

  async updateRecipe(userId: string | undefined, id: string, dto: UpdateRecipeDto): Promise<RecipeView> {
    const uid = userIdOr(userId);
    assertObjectId(id, 'ID da receita');
    const existing = await this.recipeModel
      .findOne({ _id: { $eq: id }, userId: { $eq: uid } })
      .lean()
      .exec();
    if (!existing) throw new NotFoundException('Receita não encontrada.');

    const merged = sanitizeRecipePayload({
      ...(existing as unknown as CreateRecipeDto),
      // o DTO traz `undefined` no que o pedido não mandou: esses campos ficam como estavam
      ...compact(dto),
      title: dto.title ?? String((existing as unknown as { title: string }).title),
    });
    const updated = await this.recipeModel
      .findOneAndUpdate(
        { _id: { $eq: id }, userId: { $eq: uid } },
        {
          $set: {
            ...merged,
            archived: dto.archived ?? Boolean((existing as unknown as { archived?: boolean }).archived),
          },
        },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    if (!updated) throw new NotFoundException('Receita não encontrada.');
    return toRecipeView(asRec(updated));
  }

  async removeRecipe(userId: string | undefined, id: string): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    assertObjectId(id, 'ID da receita');
    const res = await this.recipeModel.deleteOne({ _id: { $eq: id }, userId: { $eq: uid } }).exec();
    if (!res.deletedCount) throw new NotFoundException('Receita não encontrada.');
    return { deleted: true, id };
  }

  // ------------------------------------------------------------------------------------- cardápio semanal

  private async deriveSlots(uid: string, weekStart: string, profile: HealthProfileView) {
    const weekEnd = addDays(weekStart, 6);
    const [blocks, commitments] = await Promise.all([
      this.routine.inForce(uid, weekStart, 7),
      this.routine.commitmentsBetween(uid, weekStart, weekEnd),
    ]);
    return deriveWeekMealSlotsFromRoutine(weekStart, profile.defaultMealSlots, blocks, commitments);
  }

  private async hydratePlanView(
    uid: string,
    profile: HealthProfileView,
    raw: {
      id: string | null;
      weekStart: string;
      persisted: boolean;
      isTemplate: boolean;
      templateName: string | null;
      notes: string;
      routineSyncedAt: Date | null;
      slots: MealPlanSlotData[];
    },
  ): Promise<WeeklyMealPlanView> {
    const recipes = await this.listRecipes(uid, { includeArchived: true });
    const byId = new Map(recipes.map((r) => [r.id, r]));

    const slots: MealPlanSlotView[] = raw.slots.map((stored) => {
      // de um plano recém-salvo vêm subdocumentos do Mongoose, e espalhar um deles perde os campos
      const doc = stored as MealPlanSlotData & { toObject?: () => MealPlanSlotData };
      const slot = doc.toObject?.() ?? stored;
      const chosenId = slot.activeChoice === 'planB' ? slot.planBRecipeId : slot.recipeId;
      const recipe = chosenId ? byId.get(chosenId) : undefined;
      const warnings = recipe ? evaluateRecipeForSlot(recipe, slot, profile) : [];
      return { ...slot, warnings };
    });

    return {
      id: raw.id,
      weekStart: raw.weekStart,
      weekEnd: addDays(raw.weekStart, 6),
      persisted: raw.persisted,
      isTemplate: raw.isTemplate,
      templateName: raw.templateName,
      notes: raw.notes,
      routineSyncedAt: raw.routineSyncedAt ? raw.routineSyncedAt.toISOString() : null,
      slots,
    };
  }

  async getWeekPlan(userId: string | undefined, weekStartRaw?: string): Promise<WeeklyMealPlanView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const [profile, existing] = await Promise.all([
      this.getProfile(uid),
      this.planModel
        .findOne({ userId: { $eq: uid }, isTemplate: { $eq: false }, weekStart: { $eq: weekStart } })
        .lean()
        .exec(),
    ]);

    if (existing) {
      const doc = asRec(existing);
      return this.hydratePlanView(uid, profile, {
        id: String(doc._id),
        weekStart,
        persisted: true,
        isTemplate: false,
        templateName: null,
        notes: asStr(doc.notes),
        routineSyncedAt: asDate(doc.routineSyncedAt),
        slots: (doc.slots as MealPlanSlotData[]) ?? [],
      });
    }

    const derived = await this.deriveSlots(uid, weekStart, profile);
    return this.hydratePlanView(uid, profile, {
      id: null,
      weekStart,
      persisted: false,
      isTemplate: false,
      templateName: null,
      notes: '',
      routineSyncedAt: new Date(),
      slots: derived,
    });
  }

  private async ensurePersistedWeekPlan(uid: string, weekStart: string, profile: HealthProfileView) {
    const existing = await this.planModel
      .findOne({ userId: { $eq: uid }, isTemplate: { $eq: false }, weekStart: { $eq: weekStart } })
      .exec();
    if (existing) return existing;

    const derived = await this.deriveSlots(uid, weekStart, profile);
    return this.planModel.create({
      userId: uid,
      weekStart,
      isTemplate: false,
      templateName: null,
      notes: '',
      routineSyncedAt: new Date(),
      slots: derived,
    });
  }

  async syncWeekWithRoutine(
    userId: string | undefined,
    weekStartRaw?: string,
  ): Promise<WeeklyMealPlanView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const profile = await this.getProfile(uid);
    const derived = await this.deriveSlots(uid, weekStart, profile);
    const existing = await this.planModel
      .findOne({ userId: { $eq: uid }, isTemplate: { $eq: false }, weekStart: { $eq: weekStart } })
      .exec();

    const merged = existing ? mergeRoutineIntoMealSlots(existing.slots, derived) : derived;
    const now = new Date();
    const saved = await this.planModel
      .findOneAndUpdate(
        { userId: { $eq: uid }, isTemplate: { $eq: false }, weekStart: { $eq: weekStart } },
        {
          $set: {
            slots: merged,
            routineSyncedAt: now,
          },
          $setOnInsert: {
            userId: uid,
            weekStart,
            isTemplate: false,
            templateName: null,
            notes: '',
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();

    const doc = asRec(saved);
    return this.hydratePlanView(uid, profile, {
      id: String(doc._id),
      weekStart,
      persisted: true,
      isTemplate: false,
      templateName: null,
      notes: asStr(doc.notes),
      routineSyncedAt: now,
      slots: (doc.slots as MealPlanSlotData[]) ?? [],
    });
  }

  private async resolveRecipeTitle(
    uid: string,
    recipeId: string | null | undefined,
    explicitTitle: string | undefined,
  ): Promise<string | undefined> {
    if (explicitTitle !== undefined) return explicitTitle;
    if (!recipeId || !isValidObjectId(recipeId)) return undefined;
    const rec = await this.recipeModel
      .findOne({ _id: { $eq: recipeId }, userId: { $eq: uid } })
      .lean()
      .exec();
    return rec ? String((rec as unknown as { title: string }).title) : undefined;
  }

  async updateMealSlot(
    userId: string | undefined,
    slotId: string,
    dto: UpdateMealSlotDto,
  ): Promise<WeeklyMealPlanView> {
    const uid = userIdOr(userId);
    const inferredDate = slotId.slice(0, 10);
    const weekStart = await weekStartFor(this.ledger, uid, dto.weekStart ?? inferredDate);
    const profile = await this.getProfile(uid);
    const plan = await this.ensurePersistedWeekPlan(uid, weekStart, profile);

    const idx = plan.slots.findIndex((s) => s.id === slotId);
    if (idx < 0) throw new NotFoundException('Horário de refeição não encontrado nesta semana.');

    const prevStatus = plan.slots[idx]?.status;
    const targetSlot = plan.slots[idx];
    const [mealTitle, planBTitle] = await Promise.all([
      this.resolveRecipeTitle(uid, dto.recipeId, dto.mealTitle),
      this.resolveRecipeTitle(uid, dto.planBRecipeId, dto.planBTitle),
    ]);

    const nextSlots = plan.slots.map((slot, i) =>
      i === idx ? applySlotPatch(slot, { ...dto, mealTitle, planBTitle }) : slot,
    );
    plan.slots = nextSlots;
    await plan.save();

    const updatedSlot = nextSlots[idx];
    if (prevStatus !== 'done' && updatedSlot?.status === 'done') {
      this.events?.publish(
        DomainEvents.HealthMealCompleted,
        new HealthMealCompletedEvent(uid, {
          date: updatedSlot.date,
          slotId: updatedSlot.id,
          fromPlannedSlot: true,
        }),
      );
    }

    const hadMeal = Boolean(targetSlot?.mealTitle?.trim() || targetSlot?.recipeId);
    const hasMealNow = Boolean(updatedSlot?.mealTitle?.trim() || updatedSlot?.recipeId);
    if (!hadMeal && hasMealNow) {
      this.events?.publish(
        DomainEvents.HealthPlanAction,
        new HealthPlanActionEvent(uid, {
          action: 'meal_plan',
          refId: `week:${weekStart}`,
          date: updatedSlot.date,
          label: `Cardápio planejado para a semana ${weekStart}`,
        }),
      );
    }

    return this.hydratePlanView(uid, profile, {
      id: String(plan._id),
      weekStart,
      persisted: true,
      isTemplate: false,
      templateName: null,
      notes: plan.notes,
      routineSyncedAt: plan.routineSyncedAt,
      slots: plan.slots,
    });
  }

  /** Troca em 1 toque entre o plano principal e o Plano B (Item 6). */
  async toggleSlotPlanB(
    userId: string | undefined,
    slotId: string,
    weekStartRaw?: string,
  ): Promise<WeeklyMealPlanView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw ?? slotId.slice(0, 10));
    const profile = await this.getProfile(uid);
    const plan = await this.ensurePersistedWeekPlan(uid, weekStart, profile);

    const idx = plan.slots.findIndex((s) => s.id === slotId);
    if (idx < 0) throw new NotFoundException('Horário de refeição não encontrado nesta semana.');

    const current = plan.slots[idx];
    const hasPlanB = Boolean(current.planBTitle.trim() || current.planBRecipeId);
    if (current.activeChoice === 'primary' && !hasPlanB) {
      throw new BadRequestException('Cadastre um Plano B neste horário antes de ativá-lo.');
    }

    const nextChoice = current.activeChoice === 'planB' ? 'primary' : 'planB';
    plan.slots = plan.slots.map((slot, i) => (i === idx ? { ...slot, activeChoice: nextChoice } : slot));
    await plan.save();

    return this.hydratePlanView(uid, profile, {
      id: String(plan._id),
      weekStart,
      persisted: true,
      isTemplate: false,
      templateName: null,
      notes: plan.notes,
      routineSyncedAt: plan.routineSyncedAt,
      slots: plan.slots,
    });
  }

  // ------------------------------------------------------------------ repetir semana e cardápios salvos

  async repeatWeekPlan(userId: string | undefined, dto: RepeatWeekPlanDto): Promise<WeeklyMealPlanView> {
    const uid = userIdOr(userId);
    const targetWeekStart = await weekStartFor(this.ledger, uid, dto.targetWeekStart);
    const profile = await this.getProfile(uid);

    let source: WeeklyMealPlan | null = null;
    if (dto.templateId) {
      assertObjectId(dto.templateId, 'ID do cardápio salvo');
      source = await this.planModel
        .findOne({ _id: { $eq: dto.templateId }, userId: { $eq: uid }, isTemplate: { $eq: true } })
        .exec();
      if (!source) throw new NotFoundException('Cardápio salvo não encontrado.');
    } else {
      const sourceWeek = dto.sourceWeekStart
        ? await weekStartFor(this.ledger, uid, dto.sourceWeekStart)
        : addDays(targetWeekStart, -7);
      source = await this.planModel
        .findOne({ userId: { $eq: uid }, isTemplate: { $eq: false }, weekStart: { $eq: sourceWeek } })
        .exec();
      if (!source) {
        throw new NotFoundException(`Não há cardápio salvo na semana de ${sourceWeek} para repetir.`);
      }
    }

    const cloned = cloneSlotsForWeek(source.slots, source.weekStart, targetWeekStart);
    const derived = await this.deriveSlots(uid, targetWeekStart, profile);
    const merged = mergeRoutineIntoMealSlots(cloned, derived);
    const now = new Date();

    const saved = await this.planModel
      .findOneAndUpdate(
        { userId: { $eq: uid }, isTemplate: { $eq: false }, weekStart: { $eq: targetWeekStart } },
        {
          $set: {
            slots: merged,
            notes: source.notes,
            routineSyncedAt: now,
          },
          $setOnInsert: {
            userId: uid,
            weekStart: targetWeekStart,
            isTemplate: false,
            templateName: null,
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();

    const doc = asRec(saved);
    return this.hydratePlanView(uid, profile, {
      id: String(doc._id),
      weekStart: targetWeekStart,
      persisted: true,
      isTemplate: false,
      templateName: null,
      notes: asStr(doc.notes),
      routineSyncedAt: now,
      slots: (doc.slots as MealPlanSlotData[]) ?? [],
    });
  }

  async listTemplates(userId: string | undefined) {
    const uid = userIdOr(userId);
    const docs = await this.planModel
      .find({ userId: { $eq: uid }, isTemplate: { $eq: true } })
      .sort({ updatedAt: -1 })
      .lean()
      .exec();
    return docs.map((d) => {
      const doc = asRec(d);
      const slots = (doc.slots as MealPlanSlotData[]) ?? [];
      return {
        id: String(doc._id),
        templateName: asStr(doc.templateName, 'Cardápio salvo'),
        notes: asStr(doc.notes),
        weekStart: asStr(doc.weekStart),
        plannedMealsCount: slots.filter((s) => Boolean(s.mealTitle.trim() || s.recipeId)).length,
        planBCount: slots.filter((s) => Boolean(s.planBTitle.trim() || s.planBRecipeId)).length,
      };
    });
  }

  async saveTemplateFromWeek(userId: string | undefined, dto: SaveMealPlanTemplateDto) {
    const uid = userIdOr(userId);
    const name = dto.templateName?.trim();
    if (!name) throw new BadRequestException('Dê um nome ao cardápio salvo.');

    const weekStart = await weekStartFor(this.ledger, uid, dto.weekStart);
    const current = await this.getWeekPlan(uid, weekStart);
    const created = await this.planModel.create({
      userId: uid,
      weekStart,
      isTemplate: true,
      templateName: name,
      notes: (dto.notes ?? current.notes ?? '').trim(),
      routineSyncedAt: new Date(),
      slots: current.slots.map((slot) => {
        const clean: MealPlanSlotData = {
          id: slot.id,
          date: slot.date,
          dayOfWeek: slot.dayOfWeek,
          slotKey: slot.slotKey,
          label: slot.label,
          plannedMinute: slot.plannedMinute,
          location: slot.location,
          availableMinutes: slot.availableMinutes,
          canReheat: slot.canReheat,
          routineHint: slot.routineHint,
          recipeId: slot.recipeId,
          mealTitle: slot.mealTitle,
          servings: slot.servings,
          planBRecipeId: slot.planBRecipeId,
          planBTitle: slot.planBTitle,
          activeChoice: 'primary',
          status: 'planned',
          notes: slot.notes,
        };
        return clean;
      }),
    });
    return {
      id: String(created._id),
      templateName: created.templateName,
      notes: created.notes,
      weekStart: created.weekStart,
      plannedMealsCount: created.slots.filter((s) => Boolean(s.mealTitle.trim() || s.recipeId)).length,
      planBCount: created.slots.filter((s) => Boolean(s.planBTitle.trim() || s.planBRecipeId)).length,
    };
  }

  async removeTemplate(userId: string | undefined, id: string): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    assertObjectId(id, 'ID do cardápio salvo');
    const res = await this.planModel
      .deleteOne({ _id: { $eq: id }, userId: { $eq: uid }, isTemplate: { $eq: true } })
      .exec();
    if (!res.deletedCount) throw new NotFoundException('Cardápio salvo não encontrado.');
    return { deleted: true, id };
  }

  // ------------------------------------------------------------------ privacidade: exportação e exclusão

  async exportAllData(userId: string | undefined) {
    const uid = userIdOr(userId);
    const [
      profile,
      recipes,
      mealPlans,
      pantryItems,
      shoppingLists,
      prepPlans,
      foods,
      mealLogs,
      weeklyReviews,
      bodyMeasurements,
    ] = await Promise.all([
      this.getProfile(uid),
      this.listRecipes(uid, { includeArchived: true }),
      this.planModel
        .find({ userId: { $eq: uid } })
        .sort({ weekStart: -1 })
        .lean()
        .exec(),
      this.pantryModel
        ? this.pantryModel
            .find({ userId: { $eq: uid } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.shoppingModel
        ? this.shoppingModel
            .find({ userId: { $eq: uid } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.prepModel
        ? this.prepModel
            .find({ userId: { $eq: uid } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.foodModel
        ? this.foodModel
            .find({ userId: { $eq: uid } })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.mealLogModel
        ? this.mealLogModel
            .find({ userId: { $eq: uid } })
            .sort({ date: -1 })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.reviewModel
        ? this.reviewModel
            .find({ userId: { $eq: uid } })
            .sort({ weekStart: -1 })
            .lean()
            .exec()
        : Promise.resolve([]),
      this.measurementModel
        ? this.measurementModel
            .find({ userId: { $eq: uid } })
            .sort({ date: -1 })
            .lean()
            .exec()
        : Promise.resolve([]),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      domain: 'nutrition',
      profile,
      recipes,
      mealPlans: mealPlans.map((p) => {
        const doc = asRec(p);
        return {
          id: String(doc._id),
          weekStart: doc.weekStart,
          isTemplate: doc.isTemplate === true,
          templateName: doc.templateName ?? null,
          notes: doc.notes ?? '',
          slots: doc.slots ?? [],
        };
      }),
      pantryItems,
      shoppingLists,
      prepPlans,
      foods,
      mealLogs,
      weeklyReviews,
      bodyMeasurements,
    };
  }

  async deleteAllData(userId: string | undefined) {
    const uid = userIdOr(userId);
    const [
      profiles,
      recipes,
      mealPlans,
      pantry,
      shopping,
      prep,
      foods,
      mealLogs,
      weeklyReviews,
      bodyMeasurements,
    ] = await Promise.all([
      this.profileModel.deleteMany({ userId: { $eq: uid } }).exec(),
      this.recipeModel.deleteMany({ userId: { $eq: uid } }).exec(),
      this.planModel.deleteMany({ userId: { $eq: uid } }).exec(),
      this.pantryModel
        ? this.pantryModel.deleteMany({ userId: { $eq: uid } }).exec()
        : Promise.resolve(null),
      this.shoppingModel
        ? this.shoppingModel.deleteMany({ userId: { $eq: uid } }).exec()
        : Promise.resolve(null),
      this.prepModel
        ? this.prepModel.deleteMany({ userId: { $eq: uid } }).exec()
        : Promise.resolve(null),
      this.foodModel
        ? this.foodModel.deleteMany({ userId: { $eq: uid } }).exec()
        : Promise.resolve(null),
      this.mealLogModel
        ? this.mealLogModel.deleteMany({ userId: { $eq: uid } }).exec()
        : Promise.resolve(null),
      this.reviewModel
        ? this.reviewModel.deleteMany({ userId: { $eq: uid } }).exec()
        : Promise.resolve(null),
      this.measurementModel
        ? this.measurementModel.deleteMany({ userId: { $eq: uid } }).exec()
        : Promise.resolve(null),
    ]);
    return {
      deleted: true,
      counts: {
        profiles: profiles.deletedCount ?? 0,
        recipes: recipes.deletedCount ?? 0,
        mealPlans: mealPlans.deletedCount ?? 0,
        ...(pantry ? { pantryItems: pantry.deletedCount ?? 0 } : {}),
        ...(shopping ? { shoppingLists: shopping.deletedCount ?? 0 } : {}),
        ...(prep ? { prepPlans: prep.deletedCount ?? 0 } : {}),
        ...(foods ? { foods: foods.deletedCount ?? 0 } : {}),
        ...(mealLogs ? { mealLogs: mealLogs.deletedCount ?? 0 } : {}),
        ...(weeklyReviews ? { weeklyReviews: weeklyReviews.deletedCount ?? 0 } : {}),
        ...(bodyMeasurements ? { bodyMeasurements: bodyMeasurements.deletedCount ?? 0 } : {}),
      },
    };
  }
}
