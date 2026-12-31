import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { CommitmentsService } from '../routine/commitments/commitments.service';
import { addDays, isDayKey } from '../routine/routine.util';
import { DomainEventBus, DomainEvents, HealthPlanActionEvent } from '../shared/events';
import { userIdOr } from '../shared/user/default-user';
import type {
  AddKitchenReminderDto,
  AddShoppingItemDto,
  CreatePantryItemDto,
  GenerateBatchPrepDto,
  ReservePrepBlockDto,
  UpdatePantryItemDto,
  UpdateShoppingItemDto,
} from './market-prep.dto';
import {
  buildBatchPrepSequence,
  buildEveLogisticsReminders,
  buildShoppingListFromMealPlan,
  classifyPantryExpiry,
  suggestRecipesForExpiringPantry,
  type ExpiringRecipeSuggestion,
  type PantryExpiryState,
} from './market-prep.rules';
import { localToday, weekStartFor } from './nutrition-today';
import { NutritionService } from './nutrition.service';
import type { GroceryAisle } from './nutrition.types';
import {
  BatchPrepPlan,
  type BatchPrepStepData,
  type KitchenReminderData,
  type KitchenReminderStatus,
} from './schemas/batch-prep-plan.schema';
import { PantryItem, type PantryLocation, type PantryStatus } from './schemas/pantry-item.schema';
import { ShoppingList, type ShoppingListItemData } from './schemas/shopping-list.schema';

export interface PantryItemView {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  aisle: GroceryAisle;
  status: PantryStatus;
  storageLocation: PantryLocation;
  expiresOn: string | null;
  expiryState: PantryExpiryState;
  daysLeft: number | null;
  notes: string;
}

export interface PantryOverview {
  items: PantryItemView[];
  expiringCount: number;
  lowCount: number;
  suggestedRecipes: ExpiringRecipeSuggestion[];
}

export interface ShoppingListView {
  id: string | null;
  weekStart: string;
  generatedAt: string;
  totalItems: number;
  checkedItems: number;
  items: ShoppingListItemData[];
}

export interface BatchPrepPlanView {
  id: string | null;
  weekStart: string;
  prepDate: string;
  startMinute: number;
  durationMinutes: number;
  routineCommitmentId: string | null;
  steps: BatchPrepStepData[];
  reminders: KitchenReminderData[];
}

function asRec(val: unknown): Record<string, unknown> {
  return (val ?? {}) as Record<string, unknown>;
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function assertObjectId(id: string, label: string): void {
  if (!isValidObjectId(id)) {
    throw new BadRequestException(`${label} inválido.`);
  }
}

function toPantryView(raw: unknown, todayKey: string): PantryItemView {
  const doc = asRec(raw);
  const expiresOn = typeof doc.expiresOn === 'string' && isDayKey(doc.expiresOn) ? doc.expiresOn : null;
  const expiry = classifyPantryExpiry(expiresOn, todayKey);
  return {
    id: String(doc._id),
    name: asStr(doc.name),
    quantity: Number(doc.quantity ?? 0),
    unit: asStr(doc.unit, 'un'),
    aisle: (doc.aisle as GroceryAisle) ?? 'pantry',
    status: (doc.status as PantryStatus) ?? 'in_stock',
    storageLocation: (doc.storageLocation as PantryLocation) ?? 'pantry',
    expiresOn,
    expiryState: expiry.state,
    daysLeft: expiry.daysLeft,
    notes: asStr(doc.notes),
  };
}

function asId(val: unknown): string | null {
  if (typeof val === 'string' && val.length > 0) return val;
  if (val && typeof (val as { toString?: () => string }).toString === 'function') {
    const s = (val as { toString: () => string }).toString();
    return s && s !== '[object Object]' ? s : null;
  }
  return null;
}

function toShoppingView(raw: unknown, weekStart: string): ShoppingListView {
  const doc = asRec(raw);
  const items = ((doc.items as ShoppingListItemData[]) ?? []).map((i) => ({ ...i }));
  const gen = doc.generatedAt instanceof Date ? doc.generatedAt : new Date();
  return {
    id: asId(doc._id),
    weekStart: asStr(doc.weekStart, weekStart),
    generatedAt: gen.toISOString(),
    totalItems: items.length,
    checkedItems: items.filter((i) => i.checked).length,
    items,
  };
}

function toPrepView(raw: unknown, weekStart: string): BatchPrepPlanView {
  const doc = asRec(raw);
  const prepDate = asStr(doc.prepDate, addDays(weekStart, -1));
  return {
    id: asId(doc._id),
    weekStart: asStr(doc.weekStart, weekStart),
    prepDate,
    startMinute: Number(doc.startMinute ?? 15 * 60),
    durationMinutes: Number(doc.durationMinutes ?? 90),
    routineCommitmentId: typeof doc.routineCommitmentId === 'string' ? doc.routineCommitmentId : null,
    steps: ((doc.steps as BatchPrepStepData[]) ?? []).map((s) => ({ ...s })),
    reminders: ((doc.reminders as KitchenReminderData[]) ?? []).map((r) => ({ ...r })),
  };
}

/**
 * Serviço do Mercado e Dia de Cozinhar (Fase 19 — Fatia 2, itens 8 a 11):
 * despensa simples, lista de compras automática por setor, sequência de preparo em lote e lembretes na véspera.
 */
@Injectable()
export class MarketPrepService {
  constructor(
    @InjectModel(PantryItem.name) private readonly pantryModel: Model<PantryItem>,
    @InjectModel(ShoppingList.name) private readonly shoppingModel: Model<ShoppingList>,
    @InjectModel(BatchPrepPlan.name) private readonly prepModel: Model<BatchPrepPlan>,
    private readonly nutrition: NutritionService,
    private readonly ledger: GameLedgerService,
    @Optional() private readonly commitments?: CommitmentsService,
    @Optional() private readonly events?: DomainEventBus,
  ) {}

  // -------------------------------------------------------------------------------------------- despensa

  async getPantryOverview(userId: string | undefined): Promise<PantryOverview> {
    const uid = userIdOr(userId);
    const todayKey = await localToday(this.ledger, uid);
    const [rawItems, recipes] = await Promise.all([
      this.pantryModel
        .find({ userId: { $eq: uid } })
        .sort({ aisle: 1, name: 1 })
        .lean()
        .exec(),
      this.nutrition.listRecipes(uid),
    ]);

    const items = rawItems.map((doc) => toPantryView(doc, todayKey));
    const expiringCount = items.filter(
      (i) => i.expiryState === 'expiring_soon' || i.expiryState === 'expired',
    ).length;
    const lowCount = items.filter((i) => i.status === 'low' || i.status === 'out').length;
    const suggestedRecipes = suggestRecipesForExpiringPantry(items, recipes, todayKey);

    return { items, expiringCount, lowCount, suggestedRecipes };
  }

  async addPantryItem(userId: string | undefined, dto: CreatePantryItemDto): Promise<PantryItemView> {
    const uid = userIdOr(userId);
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Informe o nome do item da despensa.');
    const expiresOn = dto.expiresOn && isDayKey(dto.expiresOn) ? dto.expiresOn : null;
    const created = await this.pantryModel.create({
      userId: uid,
      name,
      quantity: Math.max(0, dto.quantity ?? 1),
      unit: (dto.unit ?? 'un').trim() || 'un',
      aisle: dto.aisle ?? 'pantry',
      status: dto.status ?? 'in_stock',
      storageLocation: dto.storageLocation ?? 'pantry',
      expiresOn,
      notes: (dto.notes ?? '').trim(),
    });
    return toPantryView(created.toObject(), await localToday(this.ledger, uid));
  }

  async updatePantryItem(
    userId: string | undefined,
    id: string,
    dto: UpdatePantryItemDto,
  ): Promise<PantryItemView> {
    const uid = userIdOr(userId);
    assertObjectId(id, 'ID do item da despensa');
    const existing = await this.pantryModel
      .findOne({ _id: { $eq: id }, userId: { $eq: uid } })
      .lean()
      .exec();
    if (!existing) throw new NotFoundException('Item da despensa não encontrado.');
    const prev = asRec(existing);

    const nextExpires =
      dto.expiresOn === undefined
        ? (prev.expiresOn as string | null)
        : dto.expiresOn && isDayKey(dto.expiresOn)
          ? dto.expiresOn
          : null;

    const updated = await this.pantryModel
      .findOneAndUpdate(
        { _id: { $eq: id }, userId: { $eq: uid } },
        {
          $set: {
            name: dto.name !== undefined ? dto.name.trim() : asStr(prev.name),
            quantity:
              dto.quantity !== undefined ? Math.max(0, dto.quantity) : Number(prev.quantity ?? 0),
            unit: dto.unit !== undefined ? dto.unit.trim() || 'un' : asStr(prev.unit, 'un'),
            aisle: dto.aisle ?? (prev.aisle as GroceryAisle),
            status: dto.status ?? (prev.status as PantryStatus),
            storageLocation: dto.storageLocation ?? (prev.storageLocation as PantryLocation),
            expiresOn: nextExpires,
            notes: dto.notes !== undefined ? dto.notes.trim() : asStr(prev.notes),
          },
        },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    if (!updated) throw new NotFoundException('Item da despensa não encontrado.');
    return toPantryView(updated, await localToday(this.ledger, uid));
  }

  async removePantryItem(
    userId: string | undefined,
    id: string,
  ): Promise<{ deleted: true; id: string }> {
    const uid = userIdOr(userId);
    assertObjectId(id, 'ID do item da despensa');
    const res = await this.pantryModel.deleteOne({ _id: { $eq: id }, userId: { $eq: uid } }).exec();
    if (!res.deletedCount) throw new NotFoundException('Item da despensa não encontrado.');
    return { deleted: true, id };
  }

  // ------------------------------------------------------------------------------------ lista de compras

  async getShoppingList(userId: string | undefined, weekStartRaw?: string): Promise<ShoppingListView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const existing = await this.shoppingModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .lean()
      .exec();
    if (existing) return toShoppingView(existing, weekStart);
    return this.generateShoppingList(uid, weekStart);
  }

  async generateShoppingList(
    userId: string | undefined,
    weekStartRaw?: string,
  ): Promise<ShoppingListView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const [plan, recipes, pantryOverview, existing] = await Promise.all([
      this.nutrition.getWeekPlan(uid, weekStart),
      this.nutrition.listRecipes(uid, { includeArchived: true }),
      this.getPantryOverview(uid),
      this.shoppingModel
        .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
        .lean()
        .exec(),
    ]);

    const prevItems = existing ? ((asRec(existing).items as ShoppingListItemData[]) ?? []) : [];
    const items = buildShoppingListFromMealPlan(plan.slots, recipes, pantryOverview.items, prevItems);
    const now = new Date();

    const saved = await this.shoppingModel
      .findOneAndUpdate(
        { userId: { $eq: uid }, weekStart: { $eq: weekStart } },
        {
          $set: { items, generatedAt: now },
          $setOnInsert: { userId: uid, weekStart },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();
    return toShoppingView(saved, weekStart);
  }

  async addManualShoppingItem(
    userId: string | undefined,
    dto: AddShoppingItemDto,
  ): Promise<ShoppingListView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, dto.weekStart);
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Informe o nome do item.');

    await this.getShoppingList(uid, weekStart);
    const doc = await this.shoppingModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!doc) throw new NotFoundException('Lista de compras não encontrada.');

    const qty = Math.max(0.01, dto.quantity ?? 1);
    doc.items = [
      ...doc.items,
      {
        id: `manual_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        quantity: qty,
        unit: (dto.unit ?? 'un').trim() || 'un',
        aisle: dto.aisle ?? 'other',
        neededQuantity: qty,
        pantryDeducted: 0,
        checked: false,
        manual: true,
        recipeTitles: [],
        addedToPantry: false,
      },
    ];
    await doc.save();
    return toShoppingView(doc.toObject(), weekStart);
  }

  async updateShoppingItem(
    userId: string | undefined,
    itemId: string,
    dto: UpdateShoppingItemDto,
  ): Promise<ShoppingListView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, dto.weekStart);
    const doc = await this.shoppingModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!doc) throw new NotFoundException('Lista de compras não encontrada.');

    const idx = doc.items.findIndex((i) => i.id === itemId);
    if (idx < 0) throw new NotFoundException('Item da lista de compras não encontrado.');

    const current = doc.items[idx];
    const nextChecked = dto.checked ?? current.checked;
    const nextQty = dto.quantity ?? current.quantity;
    let addedToPantry = current.addedToPantry;

    if (dto.sendToPantry && nextChecked && !current.addedToPantry) {
      await this.addPantryItem(uid, {
        name: current.name,
        quantity: nextQty,
        unit: current.unit,
        aisle: current.aisle,
        status: 'in_stock',
        storageLocation: current.aisle === 'frozen' ? 'freezer' : 'pantry',
      });
      addedToPantry = true;
    }

    doc.items = doc.items.map((item, i) =>
      i === idx ? { ...item, checked: nextChecked, quantity: nextQty, addedToPantry } : item,
    );
    await doc.save();
    return toShoppingView(doc.toObject(), weekStart);
  }

  async removeShoppingItem(
    userId: string | undefined,
    itemId: string,
    weekStartRaw?: string,
  ): Promise<ShoppingListView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const doc = await this.shoppingModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!doc) throw new NotFoundException('Lista de compras não encontrada.');

    doc.items = doc.items.filter((i) => i.id !== itemId);
    await doc.save();
    return toShoppingView(doc.toObject(), weekStart);
  }

  // ------------------------------------------------------------------ dia de cozinhar & lembretes véspera

  async getBatchPrepPlan(userId: string | undefined, weekStartRaw?: string): Promise<BatchPrepPlanView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const existing = await this.prepModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .lean()
      .exec();
    if (existing) return toPrepView(existing, weekStart);
    return this.generateBatchPrepPlan(uid, { weekStart });
  }

  async generateBatchPrepPlan(
    userId: string | undefined,
    dto: GenerateBatchPrepDto,
  ): Promise<BatchPrepPlanView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, dto.weekStart);
    const existing = await this.prepModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .lean()
      .exec();
    const prev = existing ? asRec(existing) : null;

    const prepDate =
      dto.prepDate && isDayKey(dto.prepDate)
        ? dto.prepDate
        : prev && typeof prev.prepDate === 'string'
          ? prev.prepDate
          : addDays(weekStart, -1);
    const startMinute = dto.startMinute ?? Number(prev?.startMinute ?? 15 * 60);

    const [plan, recipes, shopping] = await Promise.all([
      this.nutrition.getWeekPlan(uid, weekStart),
      this.nutrition.listRecipes(uid, { includeArchived: true }),
      this.getShoppingList(uid, weekStart),
    ]);

    const prevSteps = (prev?.steps as BatchPrepStepData[] | undefined) ?? [];
    const prevReminders = (prev?.reminders as KitchenReminderData[] | undefined) ?? [];
    const { steps, suggestedMinutes } = buildBatchPrepSequence(prepDate, plan.slots, recipes, prevSteps);
    const reminders = buildEveLogisticsReminders(
      weekStart,
      prepDate,
      plan.slots,
      recipes,
      shopping.items,
      prevReminders,
    );
    const durationMinutes = dto.durationMinutes ?? suggestedMinutes;

    const saved = await this.prepModel
      .findOneAndUpdate(
        { userId: { $eq: uid }, weekStart: { $eq: weekStart } },
        {
          $set: { prepDate, startMinute, durationMinutes, steps, reminders },
          $setOnInsert: { userId: uid, weekStart, routineCommitmentId: null },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();
    return toPrepView(saved, weekStart);
  }

  /** Reserva o bloco de Dia de Cozinhar na Rotina Invisível como compromisso com hora (Item 10). */
  async reservePrepInRoutine(
    userId: string | undefined,
    dto: ReservePrepBlockDto,
  ): Promise<BatchPrepPlanView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, dto.weekStart);
    await this.getBatchPrepPlan(uid, weekStart);
    const doc = await this.prepModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!doc) throw new NotFoundException('Plano de Dia de Cozinhar não encontrado.');

    const prepDate = dto.prepDate && isDayKey(dto.prepDate) ? dto.prepDate : doc.prepDate;
    const startMinute = dto.startMinute ?? doc.startMinute;
    const durationMinutes = dto.durationMinutes ?? doc.durationMinutes;

    let commitmentId = doc.routineCommitmentId;
    if (this.commitments) {
      const label = `Dia de cozinhar (semana ${weekStart.slice(8, 10)}/${weekStart.slice(5, 7)})`;
      if (commitmentId) {
        try {
          const updated = await this.commitments.update(uid, commitmentId, {
            name: label,
            date: prepDate,
            startMinute,
            durationMinutes,
          });
          commitmentId = updated.id;
        } catch {
          const created = await this.commitments.create(uid, {
            name: label,
            date: prepDate,
            startMinute,
            durationMinutes,
          });
          commitmentId = created.id;
        }
      } else {
        const created = await this.commitments.create(uid, {
          name: label,
          date: prepDate,
          startMinute,
          durationMinutes,
        });
        commitmentId = created.id;
      }
    }

    doc.prepDate = prepDate;
    doc.startMinute = startMinute;
    doc.durationMinutes = durationMinutes;
    doc.routineCommitmentId = commitmentId;
    await doc.save();
    return toPrepView(doc.toObject(), weekStart);
  }

  async togglePrepStep(
    userId: string | undefined,
    stepId: string,
    done: boolean,
    weekStartRaw?: string,
  ): Promise<BatchPrepPlanView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const doc = await this.prepModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!doc) throw new NotFoundException('Plano de Dia de Cozinhar não encontrado.');

    const exists = doc.steps.some((s) => s.id === stepId);
    if (!exists) throw new NotFoundException('Passo do preparo não encontrado.');

    doc.steps = doc.steps.map((s) => (s.id === stepId ? { ...s, done } : s));
    await doc.save();
    if (done && doc.steps.length > 0 && doc.steps.every((s) => s.done)) {
      this.events?.publish(
        DomainEvents.HealthPlanAction,
        new HealthPlanActionEvent(uid, {
          action: 'batch_prep',
          refId: `prep:${weekStart}`,
          date: doc.prepDate,
          label: `Dia de cozinhar concluído para a semana ${weekStart}`,
        }),
      );
    }
    return toPrepView(doc.toObject(), weekStart);
  }

  async updateReminderStatus(
    userId: string | undefined,
    reminderId: string,
    status: KitchenReminderStatus,
    weekStartRaw?: string,
  ): Promise<BatchPrepPlanView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, weekStartRaw);
    const doc = await this.prepModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!doc) throw new NotFoundException('Plano de Dia de Cozinhar não encontrado.');

    const exists = doc.reminders.some((r) => r.id === reminderId);
    if (!exists) throw new NotFoundException('Lembrete de logística não encontrado.');

    doc.reminders = doc.reminders.map((r) => (r.id === reminderId ? { ...r, status } : r));
    await doc.save();
    return toPrepView(doc.toObject(), weekStart);
  }

  async addCustomReminder(
    userId: string | undefined,
    dto: AddKitchenReminderDto,
  ): Promise<BatchPrepPlanView> {
    const uid = userIdOr(userId);
    const weekStart = await weekStartFor(this.ledger, uid, dto.weekStart);
    if (!isDayKey(dto.remindDate)) throw new BadRequestException('Data do lembrete inválida.');
    await this.getBatchPrepPlan(uid, weekStart);
    const doc = await this.prepModel
      .findOne({ userId: { $eq: uid }, weekStart: { $eq: weekStart } })
      .exec();
    if (!doc) throw new NotFoundException('Plano de Dia de Cozinhar não encontrado.');

    doc.reminders = [
      ...doc.reminders,
      {
        id: `rem_custom_${Date.now().toString(36)}`,
        kind: 'custom',
        title: dto.title.trim(),
        detail: (dto.detail ?? '').trim(),
        remindDate: dto.remindDate,
        remindMinute: dto.remindMinute ?? 20 * 60,
        targetDate: addDays(dto.remindDate, 1),
        status: 'pending',
      },
    ];
    await doc.save();
    return toPrepView(doc.toObject(), weekStart);
  }
}
