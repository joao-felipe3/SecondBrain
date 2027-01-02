import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { generateValidated } from '../ai/guardrails/validated-generation';
import { buildPrompt } from '../ai/registry/prompt-registry';
import { GeminiExecutorService } from '../ai/services/core/gemini-executor.service';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { isDayKey } from '../routine/routine.util';
import { userIdOr } from '../shared/user/default-user';
import type {
  CreateMealLogDto,
  LogFromSlotDto,
  LoggedFoodItemDto,
  MicronutrientTotalsDto,
  SaveCustomFoodDto,
  UpdateMealLogPortionDto,
} from './nutrition-intake.dto';
import {
  buildDailyNutritionSummary,
  buildLoggedItemFromFood,
  buildWeeklyMicronutrientsSummary,
  EMPTY_MACROS,
  EMPTY_MICROS,
  estimateRecipeServingItems,
  findBestCatalogFood,
  normalizeFoodQuery,
  parseBrazilianMealText,
  sumMacros,
  sumMicros,
} from './nutrition-intake.rules';
import { mondayOfWeek } from './nutrition.rules';
import { localToday, weekStartFor } from './nutrition-today';
import { NutritionService } from './nutrition.service';
import type {
  DailyNutritionSummary,
  FoodReferenceItem,
  FoodSource,
  LoggedFoodItemData,
  MacroTotals,
  MealType,
  MicronutrientTotals,
  WeeklyMicronutrientsSummary,
} from './nutrition.types';
import { NutritionFood } from './schemas/nutrition-food.schema';
import { NutritionMealLog } from './schemas/nutrition-meal-log.schema';
import { NutritionRecipe } from './schemas/nutrition-recipe.schema';
import { WeeklyMealPlan } from './schemas/weekly-meal-plan.schema';
import { TACO_ATTRIBUTION, TACO_BRAZIL_FOODS } from './taco-brazil-foods.data';

export interface MealLogView {
  id: string;
  date: string;
  weekStart: string;
  slotId: string | null;
  mealType: MealType;
  title: string;
  fromPlannedSlot: boolean;
  portionMultiplier: number;
  items: LoggedFoodItemData[];
  totals: MacroTotals;
  microTotals: MicronutrientTotals;
  notes: string;
}

export interface BarcodeLookupResult {
  found: boolean;
  barcode: string;
  food: FoodReferenceItem | null;
  sourceAttribution: string;
  message: string;
}

export interface ParsedMealDraftResult {
  requiresConfirmation: true;
  usedAi: boolean;
  aiDisabledByPrivacy: boolean;
  note: string;
  items: LoggedFoodItemData[];
  totals: MacroTotals;
}

function asRec(val: unknown): Record<string, unknown> {
  return (val ?? {}) as Record<string, unknown>;
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function asNum(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function asId(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val && typeof (val as { toString?: () => string }).toString === 'function') {
    const s = (val as { toString: () => string }).toString();
    return s === '[object Object]' ? '' : s;
  }
  return '';
}

function normalizeMicros(dto?: MicronutrientTotalsDto | null): MicronutrientTotals {
  return {
    ironMg: asNum(dto?.ironMg, 0),
    calciumMg: asNum(dto?.calciumMg, 0),
    potassiumMg: asNum(dto?.potassiumMg, 0),
    vitaminCMg: asNum(dto?.vitaminCMg, 0),
    vitaminDMcg: asNum(dto?.vitaminDMcg, 0),
    vitaminB12Mcg: asNum(dto?.vitaminB12Mcg, 0),
    magnesiumMg: asNum(dto?.magnesiumMg, 0),
    sodiumMg: asNum(dto?.sodiumMg, 0),
  };
}

function toFoodReference(raw: unknown): FoodReferenceItem {
  const doc = asRec(raw);
  return {
    id: asId(doc._id),
    name: asStr(doc.name),
    category: asStr(doc.category, 'Personalizado'),
    barcode: typeof doc.barcode === 'string' ? doc.barcode : null,
    source: (doc.source as FoodSource) ?? 'manual',
    sourceAttribution: asStr(doc.sourceAttribution, 'Cadastro manual'),
    reliableMicronutrients: doc.reliableMicronutrients === true,
    per100g: (doc.per100g as MacroTotals) ?? { ...EMPTY_MACROS },
    microsPer100g: (doc.microsPer100g as MicronutrientTotals) ?? { ...EMPTY_MICROS },
    householdMeasures: ((doc.householdMeasures as FoodReferenceItem['householdMeasures']) ?? []).slice(),
  };
}

function toMealLogView(raw: unknown): MealLogView {
  const doc = asRec(raw);
  return {
    id: asId(doc._id),
    date: asStr(doc.date),
    weekStart: asStr(doc.weekStart),
    slotId: typeof doc.slotId === 'string' ? doc.slotId : null,
    mealType: (doc.mealType as MealType) ?? 'any',
    title: asStr(doc.title),
    fromPlannedSlot: doc.fromPlannedSlot === true,
    portionMultiplier: asNum(doc.portionMultiplier, 1),
    items: ((doc.items as LoggedFoodItemData[]) ?? []).slice(),
    totals: (doc.totals as MacroTotals) ?? { ...EMPTY_MACROS },
    microTotals: (doc.microTotals as MicronutrientTotals) ?? { ...EMPTY_MICROS },
    notes: asStr(doc.notes),
  };
}

function normalizeLoggedItems(items: readonly LoggedFoodItemDto[]): LoggedFoodItemData[] {
  return items.map((item) => ({
    foodId: item.foodId ?? null,
    name: item.name.trim(),
    quantity: Math.max(0.1, Number(item.quantity) || 1),
    unitLabel: (item.unitLabel ?? `${Math.round(item.grams)} g`).trim(),
    grams: Math.max(1, Math.round(item.grams)),
    source: item.source ?? 'manual',
    sourceAttribution: (item.sourceAttribution ?? 'Registro manual').trim(),
    reliableMicronutrients: item.reliableMicronutrients === true,
    macros: {
      kcal: Math.round(item.macros.kcal),
      proteinG: Math.round(item.macros.proteinG * 10) / 10,
      carbsG: Math.round(item.macros.carbsG * 10) / 10,
      fatG: Math.round(item.macros.fatG * 10) / 10,
      fiberG: Math.round(item.macros.fiberG * 10) / 10,
    },
    micros: normalizeMicros(item.micros),
  }));
}

function scaleLoggedItems(items: readonly LoggedFoodItemData[], ratio: number): LoggedFoodItemData[] {
  return items.map((it) => ({
    ...it,
    grams: Math.max(1, Math.round(it.grams * ratio)),
    macros: {
      kcal: Math.round(it.macros.kcal * ratio),
      proteinG: Math.round(it.macros.proteinG * ratio * 10) / 10,
      carbsG: Math.round(it.macros.carbsG * ratio * 10) / 10,
      fatG: Math.round(it.macros.fatG * ratio * 10) / 10,
      fiberG: Math.round(it.macros.fiberG * ratio * 10) / 10,
    },
    micros: {
      ironMg: Math.round(it.micros.ironMg * ratio * 10) / 10,
      calciumMg: Math.round(it.micros.calciumMg * ratio * 10) / 10,
      potassiumMg: Math.round(it.micros.potassiumMg * ratio),
      vitaminCMg: Math.round(it.micros.vitaminCMg * ratio * 10) / 10,
      vitaminDMcg: Math.round(it.micros.vitaminDMcg * ratio * 10) / 10,
      vitaminB12Mcg: Math.round(it.micros.vitaminB12Mcg * ratio * 10) / 10,
      magnesiumMg: Math.round(it.micros.magnesiumMg * ratio * 10) / 10,
      sodiumMg: Math.round(it.micros.sodiumMg * ratio),
    },
  }));
}

function mapOffProductToFood(barcode: string, product: Record<string, unknown>): FoodReferenceItem {
  const nut = asRec(product.nutriments);
  const name =
    asStr(product.product_name_pt) ||
    asStr(product.product_name) ||
    asStr(product.generic_name) ||
    `Produto ${barcode}`;
  const brand = asStr(product.brands);
  const kcal = asNum(nut['energy-kcal_100g'], Math.round(asNum(nut.energy_100g, 0) / 4.184));
  const servingG = asNum(product.serving_quantity, 0);

  return {
    id: `off:${barcode}`,
    name: brand ? `${name} (${brand})` : name,
    category: 'Embalado (Código de barras)',
    barcode,
    source: 'open_food_facts',
    sourceAttribution: 'Open Food Facts (ODbL — conferir rótulo)',
    reliableMicronutrients: false,
    per100g: {
      kcal: Math.max(0, Math.round(kcal)),
      proteinG: Math.max(0, Math.round(asNum(nut.proteins_100g, 0) * 10) / 10),
      carbsG: Math.max(0, Math.round(asNum(nut.carbohydrates_100g, 0) * 10) / 10),
      fatG: Math.max(0, Math.round(asNum(nut.fat_100g, 0) * 10) / 10),
      fiberG: Math.max(0, Math.round(asNum(nut.fiber_100g, 0) * 10) / 10),
    },
    microsPer100g: {
      ...EMPTY_MICROS,
      sodiumMg: Math.max(0, Math.round(asNum(nut.sodium_100g, 0) * 1000)),
    },
    householdMeasures:
      servingG >= 5
        ? [{ label: `1 porção do rótulo (${Math.round(servingG)} g)`, grams: Math.round(servingG) }]
        : [{ label: '1 porção (100 g)', grams: 100 }],
  };
}

@Injectable()
export class NutritionIntakeService {
  constructor(
    @InjectModel(NutritionFood.name) private readonly foodModel: Model<NutritionFood>,
    @InjectModel(NutritionMealLog.name) private readonly logModel: Model<NutritionMealLog>,
    @InjectModel(NutritionRecipe.name) private readonly recipeModel: Model<NutritionRecipe>,
    @InjectModel(WeeklyMealPlan.name) private readonly planModel: Model<WeeklyMealPlan>,
    private readonly nutrition: NutritionService,
    private readonly ledger: GameLedgerService,
    @Optional() private readonly gemini?: GeminiExecutorService,
  ) {}

  private async combinedCatalog(uid: string): Promise<FoodReferenceItem[]> {
    const custom = await this.foodModel
      .find({ userId: { $eq: uid } })
      .sort({ name: 1 })
      .lean()
      .exec();
    return [...custom.map(toFoodReference), ...TACO_BRAZIL_FOODS];
  }

  async searchFoods(
    userId: string | undefined,
    q?: string,
    category?: string,
  ): Promise<{ attribution: string; foods: FoodReferenceItem[] }> {
    const uid = userIdOr(userId);
    let list = await this.combinedCatalog(uid);

    if (category && category !== 'all') {
      const catNorm = normalizeFoodQuery(category);
      list = list.filter((f) => normalizeFoodQuery(f.category) === catNorm);
    }
    if (q?.trim()) {
      const norm = normalizeFoodQuery(q);
      list = list.filter(
        (f) =>
          normalizeFoodQuery(f.name).includes(norm) ||
          (f.aliases ?? []).some((a) => normalizeFoodQuery(a).includes(norm)) ||
          (f.barcode ?? '').includes(q.trim()),
      );
    }

    return { attribution: TACO_ATTRIBUTION, foods: list.slice(0, 60) };
  }

  async saveCustomFood(userId: string | undefined, dto: SaveCustomFoodDto): Promise<FoodReferenceItem> {
    const uid = userIdOr(userId);
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Informe o nome do alimento.');
    const barcode = dto.barcode?.trim() || null;

    const docData = {
      userId: uid,
      name,
      category: dto.category?.trim() || 'Personalizado',
      barcode,
      source: dto.source ?? (barcode ? 'open_food_facts_edited' : 'manual'),
      sourceAttribution:
        dto.sourceAttribution?.trim() ||
        (barcode ? 'Open Food Facts (corrigido manualmente)' : 'Cadastro manual'),
      reliableMicronutrients: dto.reliableMicronutrients === true,
      per100g: dto.per100g,
      microsPer100g: normalizeMicros(dto.microsPer100g),
      householdMeasures: dto.householdMeasures?.length
        ? dto.householdMeasures
        : [{ label: '1 porção (100 g)', grams: 100 }],
    };

    if (barcode) {
      const saved = await this.foodModel
        .findOneAndUpdate(
          { userId: { $eq: uid }, barcode: { $eq: barcode } },
          { $set: docData },
          { upsert: true, returnDocument: 'after' },
        )
        .lean()
        .exec();
      return toFoodReference(saved);
    }

    const created = await this.foodModel.create(docData);
    return toFoodReference(created.toObject());
  }

  async lookupBarcode(userId: string | undefined, rawBarcode: string): Promise<BarcodeLookupResult> {
    const uid = userIdOr(userId);
    const barcode = rawBarcode.replace(/\D/g, '');
    if (barcode.length < 8 || barcode.length > 14) {
      throw new BadRequestException('Informe um código de barras válido (8 a 14 dígitos).');
    }

    const local = await this.foodModel
      .findOne({ userId: { $eq: uid }, barcode: { $eq: barcode } })
      .lean()
      .exec();
    if (local) {
      const food = toFoodReference(local);
      return {
        found: true,
        barcode,
        food,
        sourceAttribution: food.sourceAttribution,
        message: 'Encontrado nos seus alimentos salvos (com sua correção manual).',
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const safeDigits = BigInt(barcode).toString().padStart(barcode.length, '0');
      const params = new URLSearchParams({
        code: safeDigits,
        fields: 'product_name,product_name_pt,generic_name,brands,nutriments,serving_quantity',
        page_size: '1',
      });
      const res = await fetch(`https://world.openfoodfacts.org/api/v2/search?${params.toString()}`, {
        headers: { 'User-Agent': 'SecondBrain-Athenodora/1.0 (nutrition-lookup)' },
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      if (res.ok) {
        const json = (await res.json()) as { products?: Record<string, unknown>[] };
        const product = json.products?.[0];
        if (product) {
          const food = mapOffProductToFood(barcode, product);
          return {
            found: true,
            barcode,
            food,
            sourceAttribution: food.sourceAttribution,
            message: 'Dados trazidos do Open Food Facts. Confira o rótulo e corrija se precisar.',
          };
        }
      }
    } catch {
      // Sem internet ou timeout no Open Food Facts: permite preenchimento manual
    }

    return {
      found: false,
      barcode,
      food: null,
      sourceAttribution: 'Open Food Facts (não encontrado / sem conexão)',
      message: 'Código não encontrado agora. Você pode cadastrar os valores do rótulo manualmente.',
    };
  }

  /**
   * Interpreta texto livre ("2 ovos e pão") SEM salvar automaticamente (Item 16).
   * Respeita estritamente `health_profiles.privacy.allowHealthAi` (Item 36).
   */
  async parseFreeTextMeal(userId: string | undefined, rawText: string): Promise<ParsedMealDraftResult> {
    const uid = userIdOr(userId);
    const text = rawText.trim();
    if (!text) throw new BadRequestException('Descreva o que você comeu para interpretar.');

    const [profile, catalog] = await Promise.all([
      this.nutrition.getProfile(uid),
      this.combinedCatalog(uid),
    ]);
    const allowAi = profile.privacy.allowHealthAi === true;

    if (allowAi && this.gemini) {
      const aiItems = await this.tryParseWithAi(text, catalog);
      if (aiItems && aiItems.length > 0) {
        return {
          requiresConfirmation: true,
          usedAi: true,
          aiDisabledByPrivacy: false,
          note: 'Interpretado pela IA — revise quantidades e confirme antes de salvar.',
          items: aiItems,
          totals: sumMacros(aiItems.map((i) => i.macros)),
        };
      }
    }

    const items = parseBrazilianMealText(text, catalog);
    return {
      requiresConfirmation: true,
      usedAi: false,
      aiDisabledByPrivacy: !allowAi,
      note: !allowAi
        ? 'IA desligada em Perfil & Privacidade — interpretado localmente pela base TACO. Revise e confirme antes de salvar.'
        : 'Interpretado localmente pela base TACO. Revise quantidades e confirme antes de salvar.',
      items,
      totals: sumMacros(items.map((i) => i.macros)),
    };
  }

  private async tryParseWithAi(
    text: string,
    catalog: readonly FoodReferenceItem[],
  ): Promise<LoggedFoodItemData[] | null> {
    if (!this.gemini) return null;
    try {
      const prompt = buildPrompt('nutrition.parse-meal', text);
      const parsed = await generateValidated(this.gemini, 'nutrition.parse-meal', prompt, {
        responseMimeType: 'application/json',
        temperature: 0.1,
        maxOutputTokens: 700,
      });

      return parsed.slice(0, 12).map((row) => {
        const name = asStr(row.name, 'Alimento').trim();
        const grams = Math.max(1, Math.min(3000, Math.round(asNum(row.grams, 100))));
        const matched = findBestCatalogFood(name, catalog);
        if (matched) {
          return buildLoggedItemFromFood(matched, grams, 1, asStr(row.unitLabel, `${grams} g`));
        }
        return {
          foodId: null,
          name,
          quantity: 1,
          unitLabel: asStr(row.unitLabel, `${grams} g`),
          grams,
          source: 'ai_estimated' as const,
          sourceAttribution: 'Estimativa via IA (confirmada pela pessoa)',
          reliableMicronutrients: false,
          macros: {
            kcal: Math.max(0, Math.round(asNum(row.kcal, 0))),
            proteinG: Math.max(0, Math.round(asNum(row.proteinG, 0) * 10) / 10),
            carbsG: Math.max(0, Math.round(asNum(row.carbsG, 0) * 10) / 10),
            fatG: Math.max(0, Math.round(asNum(row.fatG, 0) * 10) / 10),
            fiberG: Math.max(0, Math.round(asNum(row.fiberG, 0) * 10) / 10),
          },
          micros: { ...EMPTY_MICROS },
        };
      });
    } catch {
      return null;
    }
  }

  async listLogsForDate(userId: string | undefined, dateRaw?: string): Promise<MealLogView[]> {
    const uid = userIdOr(userId);
    const date = dateRaw && isDayKey(dateRaw) ? dateRaw : await localToday(this.ledger, uid);
    const docs = await this.logModel
      .find({ userId: { $eq: uid }, date: { $eq: date } })
      .sort({ createdAt: 1 })
      .lean()
      .exec();
    return docs.map(toMealLogView);
  }

  async createMealLog(userId: string | undefined, dto: CreateMealLogDto): Promise<MealLogView> {
    const uid = userIdOr(userId);
    const date = dto.date && isDayKey(dto.date) ? dto.date : await localToday(this.ledger, uid);
    const weekStart = mondayOfWeek(date);
    const items = normalizeLoggedItems(dto.items);

    const created = await this.logModel.create({
      userId: uid,
      date,
      weekStart,
      slotId: dto.slotId ?? null,
      mealType: dto.mealType ?? 'any',
      title: dto.title.trim() || 'Refeição registrada',
      fromPlannedSlot: dto.fromPlannedSlot === true,
      portionMultiplier: dto.portionMultiplier ?? 1,
      items,
      totals: sumMacros(items.map((i) => i.macros)),
      microTotals: sumMicros(items.map((i) => i.micros)),
      notes: (dto.notes ?? '').trim(),
    });
    return toMealLogView(created.toObject());
  }

  /** Registro em 1 toque quando a pessoa come o planejado (Item 13). */
  async logFromPlannedSlot(userId: string | undefined, dto: LogFromSlotDto): Promise<MealLogView> {
    const uid = userIdOr(userId);
    const date = dto.slotId.slice(0, 10);
    const weekStart = await weekStartFor(this.ledger, uid, dto.weekStart ?? date);
    const plan = await this.nutrition.getWeekPlan(uid, weekStart);
    const slot = plan.slots.find((s) => s.id === dto.slotId);
    if (!slot) throw new NotFoundException('Horário de refeição não encontrado nesta semana.');

    const otherMeal = dto.overrideTitle?.trim();
    const plannedRecipeId = slot.activeChoice === 'planB' ? slot.planBRecipeId : slot.recipeId;
    // comeu outra coisa: os nutrientes saem do que a pessoa escreveu, e não da receita planejada
    const activeRecipeId = otherMeal ? null : plannedRecipeId;
    const baseTitle =
      otherMeal ||
      (slot.activeChoice === 'planB' ? slot.planBTitle || slot.mealTitle : slot.mealTitle) ||
      slot.label;

    const mult = Math.max(0.25, Math.min(5, dto.portionMultiplier ?? 1));
    const catalog = await this.combinedCatalog(uid);
    let items: LoggedFoodItemData[] = [];

    if (activeRecipeId && isValidObjectId(activeRecipeId)) {
      const rec = await this.recipeModel
        .findOne({ _id: { $eq: String(activeRecipeId) }, userId: { $eq: uid } })
        .lean()
        .exec();
      if (rec) {
        const r = asRec(rec);
        items = estimateRecipeServingItems(
          {
            title: asStr(r.title, baseTitle),
            servings: asNum(r.servings, 1),
            ingredients: (r.ingredients as never[]) ?? [],
          },
          mult,
          catalog,
        );
      }
    }
    if (items.length === 0) {
      items = parseBrazilianMealText(baseTitle, catalog);
      if (mult !== 1 && items.length > 0) items = scaleLoggedItems(items, mult);
    }

    const logDate = isDayKey(slot.date) ? slot.date : await localToday(this.ledger, uid);
    const created = await this.logModel.create({
      userId: uid,
      date: logDate,
      weekStart: mondayOfWeek(logDate),
      slotId: slot.id,
      mealType: 'any',
      title: baseTitle,
      fromPlannedSlot: true,
      portionMultiplier: mult,
      items,
      totals: sumMacros(items.map((i) => i.macros)),
      microTotals: sumMicros(items.map((i) => i.micros)),
      notes: '',
    });

    await this.nutrition.updateMealSlot(uid, slot.id, { weekStart, status: 'done' });
    return toMealLogView(created.toObject());
  }

  async updateMealLogPortion(
    userId: string | undefined,
    id: string,
    dto: UpdateMealLogPortionDto,
  ): Promise<MealLogView> {
    const uid = userIdOr(userId);
    if (!isValidObjectId(id)) throw new BadRequestException('Registro alimentar inválido.');
    const doc = await this.logModel.findOne({ _id: { $eq: String(id) }, userId: { $eq: uid } }).exec();
    if (!doc) throw new NotFoundException('Registro alimentar não encontrado.');

    if (typeof dto.portionMultiplier === 'number' && dto.portionMultiplier !== doc.portionMultiplier) {
      const ratio = dto.portionMultiplier / Math.max(0.25, doc.portionMultiplier || 1);
      doc.items = scaleLoggedItems(doc.items, ratio);
      doc.portionMultiplier = dto.portionMultiplier;
      doc.totals = sumMacros(doc.items.map((i) => i.macros));
      doc.microTotals = sumMicros(doc.items.map((i) => i.micros));
    }
    if (dto.title !== undefined && dto.title.trim()) doc.title = dto.title.trim();
    if (dto.notes !== undefined) doc.notes = dto.notes.trim();

    await doc.save();
    return toMealLogView(doc.toObject());
  }

  async removeMealLog(userId: string | undefined, id: string): Promise<{ deleted: true }> {
    const uid = userIdOr(userId);
    if (!isValidObjectId(id)) throw new BadRequestException('Registro alimentar inválido.');
    const removed = await this.logModel
      .findOneAndDelete({ _id: { $eq: String(id) }, userId: { $eq: uid } })
      .exec();
    if (!removed) throw new NotFoundException('Registro alimentar não encontrado.');
    return { deleted: true };
  }

  async getDailySummary(userId: string | undefined, dateRaw?: string): Promise<DailyNutritionSummary> {
    const uid = userIdOr(userId);
    const date = dateRaw && isDayKey(dateRaw) ? dateRaw : await localToday(this.ledger, uid);
    const weekStart = mondayOfWeek(date);

    const [profile, plan, logs, recipesRaw, catalog] = await Promise.all([
      this.nutrition.getProfile(uid),
      this.nutrition.getWeekPlan(uid, weekStart),
      this.listLogsForDate(uid, date),
      this.recipeModel
        .find({ userId: { $eq: uid } })
        .lean()
        .exec(),
      this.combinedCatalog(uid),
    ]);

    const recipeMap = new Map(recipesRaw.map((r) => [asId(asRec(r)._id), asRec(r)]));
    const daySlots = plan.slots.filter((s) => s.date === date);
    const plannedMacrosList: MacroTotals[] = [];

    for (const slot of daySlots) {
      const recId = slot.activeChoice === 'planB' ? slot.planBRecipeId : slot.recipeId;
      const title = slot.activeChoice === 'planB' ? slot.planBTitle || slot.mealTitle : slot.mealTitle;
      const rec = recId ? recipeMap.get(recId) : undefined;
      let items: LoggedFoodItemData[] = [];
      if (rec) {
        items = estimateRecipeServingItems(
          {
            title: asStr(rec.title, title),
            servings: asNum(rec.servings, 1),
            ingredients: (rec.ingredients as never[]) ?? [],
          },
          slot.servings || 1,
          catalog,
        );
      } else if (title.trim()) {
        items = parseBrazilianMealText(title, catalog);
      }
      if (items.length > 0) plannedMacrosList.push(sumMacros(items.map((i) => i.macros)));
    }

    return buildDailyNutritionSummary({
      date,
      plannedSlotsCount: daySlots.length,
      plannedTotals: sumMacros(plannedMacrosList),
      loggedMeals: logs,
      targets: profile.nutritionTargets,
      trainingDays: profile.trainingDays,
    });
  }

  async getWeeklyMicronutrients(
    userId: string | undefined,
    weekStartRaw?: string,
  ): Promise<WeeklyMicronutrientsSummary> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const logs = await this.logModel
      .find({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .lean()
      .exec();
    return buildWeeklyMicronutrientsSummary(weekStart, logs.map(toMealLogView));
  }

  async exportAll(uid: string) {
    const [foods, mealLogs] = await Promise.all([
      this.foodModel
        .find({ userId: { $eq: uid } })
        .lean()
        .exec(),
      this.logModel
        .find({ userId: { $eq: uid } })
        .sort({ date: -1 })
        .lean()
        .exec(),
    ]);
    return { foods, mealLogs };
  }

  async deleteAll(uid: string) {
    const [foods, mealLogs] = await Promise.all([
      this.foodModel.deleteMany({ userId: { $eq: uid } }).exec(),
      this.logModel.deleteMany({ userId: { $eq: uid } }).exec(),
    ]);
    return {
      foods: foods.deletedCount ?? 0,
      mealLogs: mealLogs.deletedCount ?? 0,
    };
  }
}
