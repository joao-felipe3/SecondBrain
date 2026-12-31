export const HEALTH_GOALS = [
  'maintain',
  'gain_muscle',
  'lose_fat',
  'performance',
  'energy',
  'custom',
] as const;
export type HealthGoal = (typeof HEALTH_GOALS)[number];

export const MEAL_LOCATIONS = ['home', 'work', 'street', 'transit', 'gym', 'other'] as const;
export type MealLocation = (typeof MEAL_LOCATIONS)[number];

export const MEAL_TYPES = ['breakfast', 'lunch', 'snack', 'dinner', 'any'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const GROCERY_AISLES = [
  'produce',
  'meat',
  'dairy',
  'pantry',
  'frozen',
  'bakery',
  'other',
] as const;
export type GroceryAisle = (typeof GROCERY_AISLES)[number];

export const MEAL_SLOT_STATUSES = ['planned', 'prepared', 'done', 'skipped'] as const;
export type MealSlotStatus = (typeof MEAL_SLOT_STATUSES)[number];

export const MEAL_CHOICES = ['primary', 'planB'] as const;
export type MealChoice = (typeof MEAL_CHOICES)[number];

export interface DefaultMealSlot {
  slotKey: string;
  label: string;
  minuteOfDay: number;
  defaultLocation: MealLocation;
  defaultCanReheat: boolean;
  defaultDurationMinutes: number;
}

export interface HealthPrivacySettings {
  /** Dados de saúde ficam fora da IA por padrão (Fase 19, item 36). */
  allowHealthAi: boolean;
}

export interface RecipeIngredient {
  name: string;
  quantity: number;
  unit: string;
  aisle: GroceryAisle;
  optional?: boolean;
}

export interface MealPlanSlotData {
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
}

export interface SlotCompatibilityWarning {
  code: 'allergy' | 'restriction' | 'dislike' | 'needs_reheat' | 'not_portable' | 'prep_time';
  message: string;
}

// --------------------------------------------------------------------------- Fatia 5 (Itens 2–4, 13–19)

export const FOOD_SOURCES = [
  'taco_unicamp',
  'open_food_facts',
  'open_food_facts_edited',
  'manual',
  'recipe_estimate',
  'ai_estimated',
] as const;
export type FoodSource = (typeof FOOD_SOURCES)[number];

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
  /** Data a partir da qual estas faixas valem (Item 2). O app nunca altera nem reduz sozinho. */
  effectiveFrom: string;
  prescribedBy: string;
  defaultRanges: MacroTargetRanges;
  /** Permite faixas diferentes em dia de treino vs. dia de descanso (Item 3). */
  useTrainingDayTargets: boolean;
  trainingDayRanges: MacroTargetRanges | null;
  restDayRanges: MacroTargetRanges | null;
}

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
  aliases?: string[];
}

export interface LoggedFoodItemData {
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
  /** Item 19: dia sem registro é sempre `'no_data'` ("sem dado"), nunca zero nem falha. */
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

export interface WeeklyMicronutrientAverage {
  key: keyof MicronutrientTotals;
  label: string;
  unit: string;
  dailyAverage: number | null;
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
  averages: WeeklyMicronutrientAverage[];
}
