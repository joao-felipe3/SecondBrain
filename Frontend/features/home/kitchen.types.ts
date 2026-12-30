export type HealthGoal = 'maintain' | 'gain_muscle' | 'lose_fat' | 'performance' | 'energy' | 'custom';
export type MealLocation = 'home' | 'work' | 'street' | 'transit' | 'gym' | 'other';
export type MealType = 'breakfast' | 'lunch' | 'snack' | 'dinner' | 'any';
export type GroceryAisle = 'produce' | 'meat' | 'dairy' | 'pantry' | 'frozen' | 'bakery' | 'other';
export type MealSlotStatus = 'planned' | 'prepared' | 'done' | 'skipped';
export type MealChoice = 'primary' | 'planB';

export interface DefaultMealSlot {
  slotKey: string;
  label: string;
  minuteOfDay: number;
  defaultLocation: MealLocation;
  defaultCanReheat: boolean;
  defaultDurationMinutes: number;
}

export interface HealthProfile {
  id: string | null;
  goal: HealthGoal;
  goalNote: string;
  allergies: string[];
  restrictions: string[];
  dislikes: string[];
  equipment: string[];
  trainingDays: number[];
  defaultMealSlots: DefaultMealSlot[];
  privacy: { allowHealthAi: boolean };
  numberlessMode: boolean;
}

export interface RecipeIngredient {
  name: string;
  quantity: number;
  unit: string;
  aisle: GroceryAisle;
  optional?: boolean;
}

export interface NutritionRecipe {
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

export interface SlotCompatibilityWarning {
  code: 'allergy' | 'restriction' | 'dislike' | 'needs_reheat' | 'not_portable' | 'prep_time';
  message: string;
}

export interface MealPlanSlot {
  id: string;
  date: string;
  dayOfWeek: number;
  slotKey: string;
  label: string;
  plannedMinute: number;
  location: MealLocation;
  availableMinutes: number;
  canReheat: boolean;
  routineHint: string | null;
  recipeId: string | null;
  mealTitle: string;
  servings: number;
  planBRecipeId: string | null;
  planBTitle: string;
  activeChoice: MealChoice;
  status: MealSlotStatus;
  notes: string;
  warnings: SlotCompatibilityWarning[];
}

export interface WeeklyMealPlan {
  id: string | null;
  weekStart: string;
  weekEnd: string;
  persisted: boolean;
  isTemplate: boolean;
  templateName: string | null;
  notes: string;
  routineSyncedAt: string | null;
  slots: MealPlanSlot[];
}

export interface MealPlanTemplateSummary {
  id: string;
  templateName: string;
  notes: string;
  weekStart: string;
  plannedMealsCount: number;
  planBCount: number;
}

export const GOAL_LABELS: Record<HealthGoal, string> = {
  maintain: 'Manter rotina e energia',
  gain_muscle: 'Ganho de massa / força',
  lose_fat: 'Redução gradual de gordura',
  performance: 'Desempenho físico',
  energy: 'Mais disposição no dia',
  custom: 'Objetivo próprio',
};

export const LOCATION_LABELS: Record<MealLocation, string> = {
  home: '🏠 Casa',
  work: '💼 Trabalho / Aula',
  street: '🚶 Rua',
  transit: '🚌 Deslocamento',
  gym: '🏋️ Academia',
  other: '📍 Outro',
};

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  breakfast: 'Café',
  lunch: 'Almoço',
  snack: 'Lanche',
  dinner: 'Jantar',
  any: 'Qualquer',
};

export const AISLE_LABELS: Record<GroceryAisle, string> = {
  produce: 'Hortifrúti',
  meat: 'Açougue / Proteínas',
  dairy: 'Laticínios / Ovos',
  pantry: 'Mercearia / Grãos',
  frozen: 'Congelados',
  bakery: 'Padaria',
  other: 'Outros',
};

export const STATUS_LABELS: Record<MealSlotStatus, string> = {
  planned: 'Planejada',
  prepared: 'Pronta / Marmita',
  done: 'Feita',
  skipped: 'Mudei o plano',
};

export const WEEKDAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

export function formatMinuteOfDay(minute: number): string {
  const safe = Math.max(0, Math.min(1439, Math.round(minute)));
  const hh = String(Math.floor(safe / 60)).padStart(2, '0');
  const mm = String(safe % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

export function shiftDateKey(dateKey: string, days: number): string {
  const ms = Date.parse(`${dateKey}T12:00:00.000Z`);
  if (!Number.isFinite(ms)) return dateKey;
  return new Date(ms + days * 86_400_000).toISOString().slice(0, 10);
}

export function todayMondayKey(): string {
  const now = new Date();
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const dow = new Date(`${key}T12:00:00.000Z`).getUTCDay();
  const offset = dow === 0 ? -6 : 1 - dow;
  return shiftDateKey(key, offset);
}
