// As regras da Casa no celular: a refeição da vez, o que cada prato da prateleira mostra e as receitas que cabem nela.
import { DAY_NAMES, hourText } from '~/features/training/phoneTraining';
import {
  shiftDateKey,
  type HealthProfile,
  type MealLocation,
  type MealPlanSlot,
  type NutritionRecipe,
  type RecipeIngredient,
  type WeeklyMealPlan,
} from './kitchen.types';

export type PlateTone = 'done' | 'skipped' | 'planned' | 'empty';
export type PlateFood = 'eggs' | 'lunch' | 'snack' | 'soup' | 'pasta' | 'sandwich';

/** quanto tempo depois da hora a refeição continua sendo a da vez: com prato escolhido e sem */
const LATE_MIN = 120;
const LATE_BLANK_MIN = 30;

export const minuteOf = (date: Date) => date.getHours() * 60 + date.getMinutes();

export const mealOf = (slot: MealPlanSlot): string =>
  ((slot.activeChoice === 'planB' && slot.planBTitle) || slot.mealTitle).trim();

export const activeRecipe = (slot: MealPlanSlot, recipes: NutritionRecipe[]) => {
  const id = slot.activeChoice === 'planB' ? slot.planBRecipeId : slot.recipeId;
  return recipes.find((recipe) => recipe.id === id) ?? null;
};

export const daySlots = (plan: WeeklyMealPlan | null, date: string): MealPlanSlot[] =>
  (plan?.slots ?? [])
    .filter((slot) => slot.date === date)
    .sort((a, b) => a.plannedMinute - b.plannedMinute);

/** A refeição da vez; no fim do dia, a última que ficou em aberto. Nula quando o dia terminou. */
export function currentSlot(slots: MealPlanSlot[], minute: number): MealPlanSlot | null {
  const open = slots.filter((slot) => slot.status !== 'done' && slot.status !== 'skipped');
  const next = open.find(
    (slot) => minute <= slot.plannedMinute + (mealOf(slot) ? LATE_MIN : LATE_BLANK_MIN),
  );
  return next ?? open.at(-1) ?? null;
}

export function plateTone(slot: MealPlanSlot): PlateTone {
  if (slot.status === 'done' || slot.status === 'skipped') return slot.status;
  return mealOf(slot) ? 'planned' : 'empty';
}

/** o desenho pelo nome do prato; sem uma pista no nome, quem decide é a hora */
const FOOD_WORDS: Array<[PlateFood, RegExp]> = [
  ['soup', /sopa|caldo|creme de|canja/],
  ['pasta', /macarr|massa|lasanha|nhoque|espaguete|talharim|penne/],
  ['eggs', /\bovos?\b|omelete|crepioca/],
  ['sandwich', /sandu|lanche natural|hamb|\bpao\b|paes|torrada|wrap|tapioca|misto/],
  ['lunch', /arroz|feijao|frango|carne|peixe|bife|strogonoff|salada/],
  ['snack', /fruta|maca\b|banana|iogurte|vitamina|castanha|granola/],
];
export function foodOf(title: string): PlateFood | null {
  const text = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return FOOD_WORDS.find(([, words]) => words.test(text))?.[0] ?? null;
}

export function plateFood(slot: MealPlanSlot): PlateFood {
  const named = foodOf(mealOf(slot));
  if (named) return named;
  if (slot.plannedMinute < 630) return 'eggs';
  if (slot.plannedMinute < 900) return 'lunch';
  return slot.plannedMinute < 1080 ? 'snack' : 'soup';
}

/** "Café da manhã" não cabe embaixo do prato */
export const shortLabel = (label: string) => label.replace(/ da (manhã|tarde|noite)$/i, '');

export function whenText(slot: MealPlanSlot, minute: number): string {
  const left = slot.plannedMinute - minute;
  if (left > 0 && left <= 60) return `${slot.label}, daqui a ${left} min`;
  if (left <= 0 && left > -15) return `${slot.label}, agora`;
  return `${slot.label}, às ${hourText(slot.plannedMinute)}`;
}

const PLACES: Record<MealLocation, string> = {
  home: 'em casa',
  work: 'no trabalho',
  street: 'na rua',
  transit: 'no caminho',
  gym: 'na academia',
  other: 'em outro lugar',
};
export const placeText = (slot: MealPlanSlot) => PLACES[slot.location];

/** hoje, ontem, amanhã; mais longe, "Sábado 9" */
export function dayShort(date: string, today: string): string {
  if (date === today) return 'Hoje';
  if (date === shiftDateKey(today, -1)) return 'Ontem';
  if (date === shiftDateKey(today, 1)) return 'Amanhã';
  const at = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  return `${DAY_NAMES[at]} ${Number(date.slice(8))}`;
}

export const amount = (item: Pick<RecipeIngredient, 'quantity' | 'unit'>) =>
  `${item.quantity.toLocaleString('pt-BR')} ${item.unit}`.trim();

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const recipeLine = (recipe: NutritionRecipe) =>
  `${recipe.prepMinutes} min · rende ${count(recipe.servings, 'porção', 'porções')}`;

/** O que, na receita, está nas listas do perfil. O servidor confere de novo ao guardar a refeição. */
export function clashes(recipe: NutritionRecipe, profile: HealthProfile | null): string[] {
  const text = [recipe.title, ...recipe.ingredients.map((item) => item.name), ...recipe.tags]
    .join(' ')
    .toLowerCase();
  const terms = profile ? [...profile.allergies, ...profile.restrictions, ...profile.dislikes] : [];
  return terms.filter((term) => term.trim() && text.includes(term.trim().toLowerCase()));
}

const MEAL_TYPES = ['breakfast', 'lunch', 'snack', 'dinner'];

/** As receitas que servem para este horário: o tempo, o lugar, o micro-ondas e o que a pessoa não come. */
export function fittingRecipes(
  recipes: NutritionRecipe[],
  slot: MealPlanSlot,
  profile: HealthProfile | null,
): NutritionRecipe[] {
  const typed = MEAL_TYPES.includes(slot.slotKey);
  return recipes
    .filter(
      (recipe) =>
        !recipe.archived &&
        (!typed ||
          !recipe.mealTypes.length ||
          recipe.mealTypes.some((type) => type === 'any' || type === slot.slotKey)) &&
        (slot.location === 'home' ? recipe.prepMinutes <= slot.availableMinutes : recipe.portable) &&
        (slot.canReheat || !recipe.needsReheat) &&
        !clashes(recipe, profile).length,
    )
    .sort((a, b) => a.prepMinutes - b.prepMinutes);
}

export function planStatus(plan: WeeklyMealPlan | null): string {
  const total = plan?.slots.length ?? 0;
  const chosen = plan?.slots.filter((slot) => mealOf(slot)).length ?? 0;
  return chosen ? `${chosen} de ${total} pratos` : 'Semana em branco';
}

export const logStatus = (n: number) => (n ? count(n, 'registro hoje', 'registros hoje') : 'Nada hoje');
export const recipeStatus = (n: number) => (n ? count(n, 'guardada', 'guardadas') : 'Nenhuma ainda');
