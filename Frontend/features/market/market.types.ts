import type { GroceryAisle } from '~/features/home/kitchen.types';

export type PantryStatus = 'in_stock' | 'low' | 'out';
export type PantryLocation = 'pantry' | 'fridge' | 'freezer';
export type PantryExpiryState = 'expired' | 'expiring_soon' | 'ok' | 'none';
export type PrepPhase = 'mise_en_place' | 'cook' | 'portion' | 'store';
export type KitchenReminderKind = 'thaw' | 'pack_meal' | 'buy_missing' | 'prep_day' | 'custom';
export type KitchenReminderStatus = 'pending' | 'done' | 'dismissed';

export interface PantryItem {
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

export interface ExpiringRecipeSuggestion {
  recipeId: string;
  recipeTitle: string;
  matchedIngredients: string[];
  prepMinutes: number;
}

export interface PantryOverview {
  items: PantryItem[];
  expiringCount: number;
  lowCount: number;
  suggestedRecipes: ExpiringRecipeSuggestion[];
}

export interface ShoppingListItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  aisle: GroceryAisle;
  neededQuantity: number;
  pantryDeducted: number;
  checked: boolean;
  manual: boolean;
  recipeTitles: string[];
  addedToPantry: boolean;
}

export interface ShoppingList {
  id: string | null;
  weekStart: string;
  generatedAt: string;
  totalItems: number;
  checkedItems: number;
  items: ShoppingListItem[];
}

export interface BatchPrepStep {
  id: string;
  order: number;
  recipeId: string | null;
  recipeTitle: string;
  phase: PrepPhase;
  instruction: string;
  estimatedMinutes: number;
  fridgePortions: number;
  freezerPortions: number;
  done: boolean;
}

export interface KitchenReminder {
  id: string;
  kind: KitchenReminderKind;
  title: string;
  detail: string;
  remindDate: string;
  remindMinute: number;
  targetDate: string;
  status: KitchenReminderStatus;
}

export interface BatchPrepPlan {
  id: string | null;
  weekStart: string;
  prepDate: string;
  startMinute: number;
  durationMinutes: number;
  routineCommitmentId: string | null;
  steps: BatchPrepStep[];
  reminders: KitchenReminder[];
}

export const PANTRY_STATUS_LABELS: Record<PantryStatus, string> = {
  in_stock: 'Tem em casa',
  low: 'Acabando',
  out: 'Acabou',
};

export const STORAGE_LABELS: Record<PantryLocation, string> = {
  pantry: '🥫 Despensa',
  fridge: '🧊 Geladeira',
  freezer: '❄️ Congelador',
};

export const PREP_PHASE_LABELS: Record<PrepPhase, string> = {
  mise_en_place: '1. Pré-preparo',
  cook: '2. Cozimento',
  portion: '3. Porcionar',
  store: '4. Guardar',
};

export const REMINDER_KIND_LABELS: Record<KitchenReminderKind, string> = {
  buy_missing: '🛒 Comprar',
  thaw: '🧊 Descongelar',
  pack_meal: '🥡 Marmita',
  prep_day: '🥘 Preparo',
  custom: '🔔 Lembrete',
};
