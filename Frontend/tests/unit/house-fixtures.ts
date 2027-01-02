// O que a API da Cozinha responde nos testes das páginas da Casa.
import { shiftDateKey, type MealPlanSlot } from '~/features/home/kitchen.types';

export type Body = Record<string, unknown>;
export const DAY = '2026-12-30';
export const MONDAY = '2026-12-28';
export const meal = (slotKey: string, label: string, plannedMinute: number, over = {}) =>
  ({
    id: `${DAY}:${slotKey}`,
    date: DAY,
    dayOfWeek: 3,
    slotKey,
    label,
    plannedMinute,
    location: 'home',
    availableMinutes: 30,
    canReheat: true,
    routineHint: null,
    recipeId: null,
    mealTitle: '',
    servings: 1,
    planBRecipeId: null,
    planBTitle: '',
    activeChoice: 'primary',
    status: 'planned',
    notes: '',
    warnings: [],
    ...over,
  }) as MealPlanSlot;
export const recipe = {
  id: 'r1',
  title: 'Frango com arroz',
  description: '',
  mealTypes: ['lunch', 'dinner'],
  ingredients: [{ name: 'Peito de frango', quantity: 300, unit: 'g', aisle: 'meat' }],
  servings: 2,
  prepMinutes: 25,
  estimatedCostBrl: 18,
  shelfLifeDays: 3,
  freezerDays: null,
  canFreeze: false,
  portable: true,
  needsReheat: true,
  isPlanB: false,
  tags: [],
  instructions: 'Grelhe o frango.',
  archived: false,
};
export const kcalOnly = (kcal: number) => ({ kcal, proteinG: 1, carbsG: 2, fatG: 3, fiberG: 4 });
export const food = {
  id: 'f1',
  name: 'Feijão carioca',
  category: 'x',
  per100g: kcalOnly(76),
  microsPer100g: {},
  householdMeasures: [{ label: '1 concha', grams: 80 }],
  reliableMicronutrients: true,
  source: 'taco',
  sourceAttribution: 'TACO',
};
export const micros = {
  ironMg: 1,
  calciumMg: 2,
  potassiumMg: 3,
  vitaminCMg: 4,
  vitaminDMcg: 5,
  vitaminB12Mcg: 6,
  magnesiumMg: 7,
  sodiumMg: 8,
};

export const planOf = (slots: MealPlanSlot[], weekStart = MONDAY) => ({
  id: 'p',
  weekStart,
  weekEnd: shiftDateKey(weekStart, 6),
  persisted: true,
  isTemplate: false,
  templateName: null,
  notes: '',
  routineSyncedAt: null,
  slots:
    weekStart === MONDAY
      ? slots
      : slots.map((item) => ({
          ...item,
          id: `${weekStart}:${item.slotKey}`,
          date: weekStart,
          mealTitle: '',
          status: 'planned',
        })),
});
export const summary = (date: string) => {
  const item = (eaten: number, min: number | null, max: number | null) => ({
    eaten,
    planned: 0,
    target: { min, max },
  });
  return {
    date,
    dayMode: 'default',
    targetSettings: null,
    comparison: {
      kcal: item(520, 2000, 2500),
      proteinG: item(20, 130, 160),
      carbsG: item(1, null, null),
      fatG: item(1, null, null),
      fiberG: item(1, null, null),
    },
  };
};
export const week = {
  weekStart: MONDAY,
  weekEnd: '2027-01-03',
  daysWithLogs: 1,
  dailyLogCounts: Array.from({ length: 7 }, (_, i) => ({
    date: shiftDateKey(MONDAY, i),
    count: i === 2 ? 1 : 0,
  })),
  averageMicrosPerActiveDay: micros,
  reliableCoveragePercent: 80,
  summaryText: '',
};
export const sync = {
  weekStart: MONDAY,
  nextWeekStart: '2027-01-04',
  prepRecommendation: { level: 'boost', extraPortions: 2, message: 'Semana pesada.' },
  periWorkoutHints: [
    {
      sessionId: 's1',
      date: DAY,
      sessionTitle: 'Força',
      sessionMinute: 1110,
      hasPreWorkoutMeal: true,
      hasPostWorkoutMeal: false,
      suggestedSlotId: `${DAY}:dinner`,
      suggestedMinute: 1200,
    },
  ],
  summary: '',
};
export const impact = {
  date: DAY,
  hasTraining: false,
  isRecoveryOrRestDay: true,
  workCapacityFactor: 1,
  reservedMinutes: 0,
  energyCost: 0,
  avoidDeepFocusWindow: null,
  sessions: [],
};
export const overview = (entries: Body[]) => ({
  numberlessMode: false,
  remindersEnabled: false,
  entries,
  trends: [
    {
      field: 'weightKg',
      label: 'Peso',
      unit: 'kg',
      sampleCount: entries.length,
      latestValue: 74,
      movingAverage: 74.2,
      direction: 'stable',
    },
  ],
});

export interface HouseState {
  profile: Body;
  logs: Body[];
  slots: MealPlanSlot[];
  reviews: Body[];
  entries: Body[];
}
export function answer(url: string, now: HouseState): unknown {
  if (url === '/nutrition/profile') return { ...now.profile };
  if (url === '/nutrition/recipes') return [recipe];
  if (url === '/nutrition/meal-plans/templates')
    return [{ id: 't1', templateName: 'Escritório', plannedMealsCount: 19, planBCount: 1 }];
  if (url.startsWith('/nutrition/meal-plans/week')) return planOf(now.slots, url.split('weekStart=')[1]);
  if (url.startsWith('/nutrition/logs')) return [...now.logs];
  if (url.startsWith('/nutrition/summary/day')) return summary(url.split('date=')[1]!);
  if (url.startsWith('/nutrition/summary/week')) return week;
  if (url.startsWith('/nutrition/foods/barcode'))
    return { barcode: '7891000', found: false, message: 'Não achei.', sourceAttribution: 'OFF' };
  if (url.startsWith('/nutrition/foods')) return { foods: [food], attribution: 'TACO' };
  if (url.startsWith('/nutrition/cycle-sync')) return sync;
  if (url.startsWith('/training/day-impact')) return impact;
  if (url === '/nutrition/weekly-reviews') return [...now.reviews];
  if (url === '/nutrition/measurements') return overview(now.entries);
  return {};
}
