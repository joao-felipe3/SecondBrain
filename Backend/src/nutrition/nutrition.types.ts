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
