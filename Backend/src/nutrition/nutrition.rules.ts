import { addDays, isDayKey, type RoutineBlockData } from '../routine/routine.util';
import type {
  DefaultMealSlot,
  MealLocation,
  MealPlanSlotData,
  RecipeIngredient,
  SlotCompatibilityWarning,
} from './nutrition.types';

export const STANDARD_MEAL_SLOTS: readonly DefaultMealSlot[] = [
  {
    slotKey: 'breakfast',
    label: 'Café da manhã',
    minuteOfDay: 7 * 60 + 30,
    defaultLocation: 'home',
    defaultCanReheat: true,
    defaultDurationMinutes: 20,
  },
  {
    slotKey: 'lunch',
    label: 'Almoço',
    minuteOfDay: 12 * 60 + 30,
    defaultLocation: 'home',
    defaultCanReheat: true,
    defaultDurationMinutes: 45,
  },
  {
    slotKey: 'snack',
    label: 'Lanche',
    minuteOfDay: 16 * 60 + 30,
    defaultLocation: 'work',
    defaultCanReheat: false,
    defaultDurationMinutes: 15,
  },
  {
    slotKey: 'dinner',
    label: 'Jantar',
    minuteOfDay: 20 * 60,
    defaultLocation: 'home',
    defaultCanReheat: true,
    defaultDurationMinutes: 40,
  },
];

export function defaultMealSlotsTemplate(): DefaultMealSlot[] {
  return STANDARD_MEAL_SLOTS.map((slot) => ({ ...slot }));
}

export function normalizeTagList(items: readonly string[] | undefined, maxItems = 30): string[] {
  if (!items?.length) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = String(raw ?? '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean.slice(0, 60));
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizeTrainingDays(days: readonly number[] | undefined): number[] {
  if (!days?.length) return [];
  return [...new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
}

/** Retorna a chave AAAA-MM-DD da segunda-feira da semana que contém `dateKey`. */
export function mondayOfWeek(dateKey?: string): string {
  const todayKey = new Date().toISOString().slice(0, 10);
  const safe = dateKey && isDayKey(dateKey) ? dateKey : todayKey;
  const dow = new Date(`${safe}T12:00:00.000Z`).getUTCDay();
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  return addDays(safe, offsetToMonday);
}

export function dayOfWeekOf(dateKey: string): number {
  return new Date(`${dateKey}T12:00:00.000Z`).getUTCDay();
}

export function formatMinute(minute: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minute)));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export interface DayRoutineSpan {
  name: string;
  kind: RoutineBlockData['kind'];
  start: number;
  end: number;
}

function spansForDate(
  date: string,
  blocks: readonly RoutineBlockData[],
  commitments: readonly { name: string; date: string; startMinute: number; durationMinutes: number }[],
): DayRoutineSpan[] {
  const dow = dayOfWeekOf(date);
  const spans: DayRoutineSpan[] = [];
  for (const b of blocks) {
    const active = b.onlyOn ? b.onlyOn === date : b.daysOfWeek.includes(dow);
    if (!active || b.exceptions?.includes(date)) continue;
    spans.push({
      name: b.name,
      kind: b.kind,
      start: b.startMinute,
      end: b.startMinute + b.durationMinutes,
    });
  }
  for (const c of commitments) {
    if (c.date !== date) continue;
    spans.push({
      name: c.name,
      kind: 'other',
      start: c.startMinute,
      end: c.startMinute + c.durationMinutes,
    });
  }
  return spans.sort((a, b) => a.start - b.start);
}

function inferLocationFromSpan(span: DayRoutineSpan | undefined, fallback: MealLocation): MealLocation {
  if (!span) return fallback;
  if (span.kind === 'work' || span.kind === 'class') return 'work';
  if (span.kind === 'commute') return 'transit';
  if (span.kind === 'workout') return 'gym';
  return fallback;
}

function inferCanReheat(location: MealLocation, fallback: boolean): boolean {
  if (location === 'home') return true;
  if (location === 'street' || location === 'transit' || location === 'gym') return false;
  return fallback;
}

interface InferredSlotContext {
  plannedMinute: number;
  location: MealLocation;
  availableMinutes: number;
  canReheat: boolean;
  routineHint: string | null;
}

function inferSlotContext(
  template: DefaultMealSlot,
  spans: readonly DayRoutineSpan[],
): InferredSlotContext {
  const target = template.minuteOfDay;
  const mealBlock = spans.find((s) => s.kind === 'meal' && Math.abs(s.start - target) <= 90);
  const plannedMinute = mealBlock ? mealBlock.start : target;

  // Prefere o bloco não-refeição mais específico (menor duração) que cobre exatamente o horário;
  // caso nenhum cubra, usa o bloco próximo (até 60 min antes ou 30 min depois).
  const nonMeal = spans.filter((s) => s.kind !== 'meal' && s.kind !== 'sleep');
  const exactMatches = nonMeal
    .filter((s) => s.start <= plannedMinute && s.end > plannedMinute)
    .sort((a, b) => a.end - a.start - (b.end - b.start));
  const surrounding =
    exactMatches[0] ?? nonMeal.find((s) => s.start <= plannedMinute + 30 && s.end >= plannedMinute - 60);
  const nextBusy = spans.find((s) => s.kind !== 'meal' && s.start > plannedMinute);

  const location = inferLocationFromSpan(surrounding, template.defaultLocation);
  const canReheat = inferCanReheat(location, template.defaultCanReheat);

  let availableMinutes = template.defaultDurationMinutes;
  let routineHint: string | null = null;

  if (mealBlock) {
    availableMinutes = Math.max(10, Math.min(120, mealBlock.end - mealBlock.start));
    routineHint = `Bloco "${mealBlock.name}" (${availableMinutes} min)`;
  } else if (nextBusy && nextBusy.start - plannedMinute <= 90) {
    availableMinutes = Math.max(10, Math.min(90, nextBusy.start - plannedMinute));
    routineHint = `Antes de "${nextBusy.name}" às ${formatMinute(nextBusy.start)} (${availableMinutes} min)`;
  } else if (surrounding) {
    routineHint = `Perto de "${surrounding.name}" (${formatMinute(surrounding.start)}–${formatMinute(surrounding.end)})`;
  }

  return { plannedMinute, location, availableMinutes, canReheat, routineHint };
}

/**
 * Monta os slots do cardápio semanal (segunda a domingo) diretamente sobre a Rotina Invisível (Item 5).
 */
export function deriveWeekMealSlotsFromRoutine(
  weekStart: string,
  defaultSlots: readonly DefaultMealSlot[],
  routineBlocks: readonly RoutineBlockData[],
  commitments: readonly { name: string; date: string; startMinute: number; durationMinutes: number }[],
): MealPlanSlotData[] {
  const templates = defaultSlots.length > 0 ? defaultSlots : STANDARD_MEAL_SLOTS;
  const slots: MealPlanSlotData[] = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(weekStart, offset);
    const dow = dayOfWeekOf(date);
    const spans = spansForDate(date, routineBlocks, commitments);

    for (const tpl of templates) {
      const ctx = inferSlotContext(tpl, spans);
      slots.push({
        id: `${date}_${tpl.slotKey}`,
        date,
        dayOfWeek: dow,
        slotKey: tpl.slotKey,
        label: tpl.label,
        plannedMinute: ctx.plannedMinute,
        location: ctx.location,
        availableMinutes: ctx.availableMinutes,
        canReheat: ctx.canReheat,
        routineHint: ctx.routineHint,
        recipeId: null,
        mealTitle: '',
        servings: 1,
        planBRecipeId: null,
        planBTitle: '',
        activeChoice: 'primary',
        status: 'planned',
        notes: '',
      });
    }
  }
  return slots;
}

/**
 * Atualiza o contexto de rotina de um cardápio já salvo sem apagar receitas, Planos B ou status escolhidos.
 */
export function mergeRoutineIntoMealSlots(
  existingSlots: readonly MealPlanSlotData[],
  derivedSlots: readonly MealPlanSlotData[],
): MealPlanSlotData[] {
  const byId = new Map(existingSlots.map((slot) => [slot.id, slot]));
  const merged: MealPlanSlotData[] = [];

  for (const fresh of derivedSlots) {
    const prev = byId.get(fresh.id);
    if (!prev) {
      merged.push(fresh);
      continue;
    }
    merged.push({
      ...prev,
      plannedMinute: fresh.plannedMinute,
      location: fresh.location,
      availableMinutes: fresh.availableMinutes,
      canReheat: fresh.canReheat,
      routineHint: fresh.routineHint,
    });
    byId.delete(fresh.id);
  }

  // Preserva eventuais slots extras adicionados manualmente pelo usuário
  for (const extra of byId.values()) {
    merged.push(extra);
  }
  return merged.sort((a, b) => a.date.localeCompare(b.date) || a.plannedMinute - b.plannedMinute);
}

/**
 * Clona os slots de uma semana anterior ou cardápio salvo para uma nova semana (Item 12).
 */
export function cloneSlotsForWeek(
  sourceSlots: readonly MealPlanSlotData[],
  sourceWeekStart: string,
  targetWeekStart: string,
): MealPlanSlotData[] {
  const baseMs = Date.parse(`${sourceWeekStart}T12:00:00.000Z`);
  return sourceSlots.map((slot) => {
    const slotMs = Date.parse(`${slot.date}T12:00:00.000Z`);
    const offset = Number.isFinite(slotMs - baseMs)
      ? Math.max(0, Math.min(6, Math.round((slotMs - baseMs) / 86_400_000)))
      : 0;
    const date = addDays(targetWeekStart, offset);
    return {
      ...slot,
      id: `${date}_${slot.slotKey}`,
      date,
      dayOfWeek: dayOfWeekOf(date),
      activeChoice: 'primary',
      status: 'planned',
    };
  });
}

export interface CompatibilityRecipeInput {
  title: string;
  ingredients: readonly Pick<RecipeIngredient, 'name'>[];
  prepMinutes: number;
  portable: boolean;
  needsReheat: boolean;
  tags: readonly string[];
}

export interface CompatibilityProfileInput {
  allergies: readonly string[];
  restrictions: readonly string[];
  dislikes: readonly string[];
}

function findMatchingTerms(haystack: string, terms: readonly string[]): string[] {
  const lower = haystack.toLowerCase();
  return terms.filter((term) => term.trim().length > 0 && lower.includes(term.trim().toLowerCase()));
}

/**
 * Checa compatibilidade logística e alimentar entre uma receita e um slot do cardápio.
 * Informativo apenas: avisa sem bloquear nem culpar a pessoa.
 */
export function evaluateRecipeForSlot(
  recipe: CompatibilityRecipeInput,
  slot: Pick<MealPlanSlotData, 'location' | 'canReheat' | 'availableMinutes'>,
  profile: CompatibilityProfileInput,
): SlotCompatibilityWarning[] {
  const warnings: SlotCompatibilityWarning[] = [];
  const text = [recipe.title, ...recipe.ingredients.map((i) => i.name), ...recipe.tags].join(' ');

  const allergyHits = findMatchingTerms(text, profile.allergies);
  if (allergyHits.length > 0) {
    warnings.push({
      code: 'allergy',
      message: `Atenção: contém item da sua lista de alergias (${allergyHits.join(', ')}).`,
    });
  }

  const restrictionHits = findMatchingTerms(text, profile.restrictions);
  if (restrictionHits.length > 0) {
    warnings.push({
      code: 'restriction',
      message: `Conflita com restrição do perfil (${restrictionHits.join(', ')}).`,
    });
  }

  const dislikeHits = findMatchingTerms(text, profile.dislikes);
  if (dislikeHits.length > 0) {
    warnings.push({
      code: 'dislike',
      message: `Contém ingrediente marcado como "não gosto" (${dislikeHits.join(', ')}).`,
    });
  }

  if (recipe.needsReheat && !slot.canReheat) {
    warnings.push({
      code: 'needs_reheat',
      message: 'Esta refeição precisa esquentar, mas o horário está marcado sem micro-ondas.',
    });
  }

  if (slot.location !== 'home' && !recipe.portable) {
    warnings.push({
      code: 'not_portable',
      message: 'Receita marcada como difícil de levar para fora de casa.',
    });
  }

  if (slot.location === 'home' && recipe.prepMinutes > slot.availableMinutes + 10) {
    warnings.push({
      code: 'prep_time',
      message: `Preparo de ${recipe.prepMinutes} min supera a janela de ${slot.availableMinutes} min (considere pré-preparo).`,
    });
  }

  return warnings;
}
