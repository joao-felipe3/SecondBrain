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

export interface NumericRange {
  min: number | null;
  max: number | null;
}

export interface MacroTargetRanges {
  kcal: NumericRange;
  proteinG: NumericRange;
  carbsG: NumericRange;
  fatG: NumericRange;
  fiberG: NumericRange;
}

export interface NutritionTargetSettings {
  effectiveFrom: string;
  prescribedBy: string;
  defaultRanges: MacroTargetRanges;
  useTrainingDayTargets: boolean;
  trainingDayRanges: MacroTargetRanges | null;
  restDayRanges: MacroTargetRanges | null;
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
  measurementRemindersEnabled?: boolean;
  nutritionTargets?: NutritionTargetSettings | null;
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

// --------------------------------------------------------------------------- Fatia 5 (Itens 2–4, 13–19)

export type FoodSource =
  | 'taco_unicamp'
  | 'open_food_facts'
  | 'open_food_facts_edited'
  | 'manual'
  | 'recipe_estimate'
  | 'ai_estimated';

export interface MacroTotals {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface MicronutrientTotals {
  ironMg: number;
  calciumMg: number;
  potassiumMg: number;
  vitaminCMg: number;
  vitaminDMcg: number;
  vitaminB12Mcg: number;
  magnesiumMg: number;
  sodiumMg: number;
}

export interface HouseholdMeasure {
  label: string;
  grams: number;
}

export interface FoodReferenceItem {
  id: string;
  name: string;
  category: string;
  barcode: string | null;
  source: FoodSource;
  sourceAttribution: string;
  reliableMicronutrients: boolean;
  per100g: MacroTotals;
  microsPer100g: MicronutrientTotals;
  householdMeasures: HouseholdMeasure[];
}

export interface LoggedFoodItem {
  foodId: string | null;
  name: string;
  quantity: number;
  unitLabel: string;
  grams: number;
  source: FoodSource;
  sourceAttribution: string;
  reliableMicronutrients: boolean;
  macros: MacroTotals;
  micros: MicronutrientTotals;
}

export interface MealLogItem {
  id: string;
  date: string;
  weekStart: string;
  slotId: string | null;
  mealType: MealType;
  title: string;
  fromPlannedSlot: boolean;
  portionMultiplier: number;
  items: LoggedFoodItem[];
  totals: MacroTotals;
  microTotals: MicronutrientTotals;
  notes: string;
}

export type MacroRangeStatus = 'no_data' | 'no_target' | 'within_range' | 'below_range' | 'above_range';

export interface MacroComparisonItem {
  planned: number;
  eaten: number | null;
  target: NumericRange;
  status: MacroRangeStatus;
}

export interface DailyNutritionSummary {
  date: string;
  weekStart: string;
  status: 'logged' | 'no_data';
  statusLabel: string;
  dayMode: 'default' | 'training' | 'rest';
  effectiveFrom: string | null;
  prescribedBy: string;
  loggedMealsCount: number;
  plannedSlotsCount: number;
  planned: MacroTotals;
  eaten: MacroTotals | null;
  comparison: {
    kcal: MacroComparisonItem;
    proteinG: MacroComparisonItem;
    carbsG: MacroComparisonItem;
    fatG: MacroComparisonItem;
    fiberG: MacroComparisonItem;
  };
}

export interface WeeklyMicronutrientsSummary {
  weekStart: string;
  weekEnd: string;
  loggedDaysCount: number;
  totalDays: number;
  reliableDataPercent: number;
  reliabilityNote: string;
  disclaimer: string;
  days: Array<{ date: string; status: 'logged' | 'no_data'; mealsCount: number }>;
  averages: Array<{
    key: keyof MicronutrientTotals;
    label: string;
    unit: string;
    dailyAverage: number | null;
  }>;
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
  items: LoggedFoodItem[];
  totals: MacroTotals;
}

export const FOOD_SOURCE_LABELS: Record<FoodSource, string> = {
  taco_unicamp: 'TACO (NEPA/UNICAMP)',
  open_food_facts: 'Open Food Facts',
  open_food_facts_edited: 'Open Food Facts (corrigido)',
  manual: 'Cadastro manual',
  recipe_estimate: 'Estimativa de receita',
  ai_estimated: 'Estimativa via IA (confirmada)',
};

export const RANGE_STATUS_LABELS: Record<MacroRangeStatus, string> = {
  no_data: 'Sem dado',
  no_target: 'Sem faixa definida',
  within_range: 'Dentro da faixa',
  below_range: 'Abaixo da faixa',
  above_range: 'Acima da faixa',
};

export function todayDateKeyLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
