// As regras das cinco páginas da Casa no celular (Cardápio, O que comi, Receitas, Revisão e Perfil).
import { DAY_NAMES } from '~/features/training/phoneTraining';
import type { PeriWorkoutMealHint, WeeklyHealthBlocker } from './health-review.types';
import {
  shiftDateKey,
  type DailyNutritionSummary,
  type FoodReferenceItem,
  type HealthProfile,
  type MacroComparisonItem,
  type MacroTargetRanges,
  type MealLogItem,
  type MealPlanSlot,
  type MicronutrientTotals,
  type NumericRange,
  type NutritionRecipe,
  type NutritionTargetSettings,
  type WeeklyMealPlan,
} from './kitchen.types';
import { dayShort, shortLabel } from './phoneKitchen';

export const numberText = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** "2,5" e "2.5" viram 2.5; vazio ou o que não é número, nulo */
export function parseNumber(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(value) && value >= 0 ? value : null;
}

// ------------------------------------------------------------------------------------------------------- os dias

const dayIndex = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

/** "Hoje, sexta 1" e "Sábado 9" */
export function dayTitle(date: string, today: string): string {
  const full = `${DAY_NAMES[dayIndex(date)]} ${Number(date.slice(8))}`;
  const near = dayShort(date, today);
  return near === full ? full : `${near}, ${full.toLowerCase()}`;
}

// ------------------------------------------------------------------------------------------------------- o cardápio

export interface PlanColumn {
  key: string;
  label: string;
}
export interface PlanRow {
  date: string;
  today: boolean;
  past: boolean;
  meals: Array<MealPlanSlot | null>;
}

/** A semana em grade: uma linha por dia e uma coluna por refeição, na ordem do relógio. */
export function planGrid(
  plan: WeeklyMealPlan | null,
  today: string,
): { columns: PlanColumn[]; rows: PlanRow[] } {
  if (!plan) return { columns: [], rows: [] };
  const first = new Map<string, MealPlanSlot>();
  for (const slot of plan.slots) {
    const known = first.get(slot.slotKey);
    if (!known || slot.plannedMinute < known.plannedMinute) first.set(slot.slotKey, slot);
  }
  const columns = [...first.values()]
    .sort((a, b) => a.plannedMinute - b.plannedMinute)
    .map((slot) => ({ key: slot.slotKey, label: shortLabel(slot.label) }));
  const rows = DAY_NAMES.map((_, i) => {
    const date = shiftDateKey(plan.weekStart, i);
    return {
      date,
      today: date === today,
      past: date < today,
      meals: columns.map(
        ({ key }) => plan.slots.find((slot) => slot.date === date && slot.slotKey === key) ?? null,
      ),
    };
  });
  return { columns, rows };
}

// ------------------------------------------------------------------------------------------------------- o que comi

export interface MacroBar {
  key: string;
  label: string;
  /** de 0 a 100, na largura da barra */
  eaten: number;
  band: { from: number; to: number } | null;
  value: string;
  goal: string;
}

const MACROS = [
  { key: 'kcal', label: 'Calorias', unit: '' },
  { key: 'proteinG', label: 'Proteína', unit: ' g' },
  { key: 'carbsG', label: 'Carbo', unit: ' g' },
  { key: 'fatG', label: 'Gordura', unit: ' g' },
  { key: 'fiberG', label: 'Fibra', unit: ' g' },
] as const;

/** O quanto falta para a faixa, sem julgar: depois dela só diz até onde ela ia. */
function goalText(eaten: number, { min, max }: NumericRange): string {
  if (min !== null && eaten < min) return `de ${numberText(min)}`;
  if (max !== null && eaten > max) return `até ${numberText(max)}`;
  return min === null && max === null ? '' : 'na faixa';
}

export function macroBars(comparison: DailyNutritionSummary['comparison']): MacroBar[] {
  return MACROS.map(({ key, label, unit }) => {
    const item: MacroComparisonItem = comparison[key];
    const eaten = item.eaten ?? 0;
    const { min, max } = item.target;
    const top = Math.max(max ?? min ?? item.planned, eaten / 1.1, 1) * 1.16;
    const percent = (value: number) => Math.min(100, (value / top) * 100);
    return {
      key,
      label,
      eaten: percent(eaten),
      band:
        min === null && max === null
          ? null
          : { from: percent(min ?? 0), to: max === null ? 100 : percent(max) },
      value: `${numberText(Math.round(eaten))}${unit}`,
      goal: goalText(eaten, item.target),
    };
  });
}

export type MealRow =
  | { kind: 'slot'; id: string; slot: MealPlanSlot; log: MealLogItem | null }
  | { kind: 'log'; id: string; log: MealLogItem };

/** As refeições do dia e, depois delas, o que foi registrado por fora do cardápio. */
export function mealRows(slots: MealPlanSlot[], logs: MealLogItem[]): MealRow[] {
  const planned = slots.map((slot) => ({
    kind: 'slot' as const,
    id: slot.id,
    slot,
    log: logs.find((log) => log.slotId === slot.id) ?? null,
  }));
  const ids = new Set(slots.map((slot) => slot.id));
  const extra = logs.filter((log) => !log.slotId || !ids.has(log.slotId));
  return [...planned, ...extra.map((log) => ({ kind: 'log' as const, id: log.id, log }))];
}

export function portionText(portion: number): string {
  const names: Record<string, string> = { '0.5': 'metade', '1': 'uma porção', '1.5': 'uma e meia' };
  return names[String(portion)] ?? `${numberText(portion)} porções`;
}

const NO_MICROS: MicronutrientTotals = {
  ironMg: 0,
  calciumMg: 0,
  potassiumMg: 0,
  vitaminCMg: 0,
  vitaminDMcg: 0,
  vitaminB12Mcg: 0,
  magnesiumMg: 0,
  sodiumMg: 0,
};

/** O produto do código de barras com o que a pessoa corrigiu à mão. */
export function packagedFood(
  base: FoodReferenceItem | null,
  barcode: string,
  attribution: string,
  edit: { name: string; grams: number; per100g: FoodReferenceItem['per100g'] },
): FoodReferenceItem {
  return {
    id: base?.id ?? `off:${barcode}`,
    name: edit.name.trim(),
    category: 'Código de barras',
    barcode,
    source: base ? 'open_food_facts' : 'manual',
    sourceAttribution: attribution,
    reliableMicronutrients: false,
    per100g: edit.per100g,
    microsPer100g: NO_MICROS,
    householdMeasures: [{ label: `${edit.grams} g`, grams: edit.grams }],
  };
}

// ------------------------------------------------------------------------------------------------------- as receitas

export const RECIPE_FILTERS = [
  { id: 'all', label: 'Todas', fits: () => true },
  { id: 'planB', label: 'Plano B', fits: (r: NutritionRecipe) => r.isPlanB },
  { id: 'portable', label: 'Marmita', fits: (r: NutritionRecipe) => r.portable },
  { id: 'freeze', label: 'Congela', fits: (r: NutritionRecipe) => r.canFreeze },
] as const;
export type RecipeFilter = (typeof RECIPE_FILTERS)[number]['id'];

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function findRecipes(
  recipes: NutritionRecipe[],
  text: string,
  filter: RecipeFilter,
): NutritionRecipe[] {
  const query = plain(text);
  const { fits } = RECIPE_FILTERS.find((item) => item.id === filter)!;
  return recipes.filter(
    (recipe) =>
      fits(recipe) &&
      [recipe.title, ...recipe.ingredients.map((item) => item.name), ...recipe.tags].some((word) =>
        plain(word).includes(query),
      ),
  );
}

/** Um passo por linha, sem o número que a pessoa tenha escrito na frente. */
export const recipeSteps = (instructions: string): string[] =>
  instructions
    .split('\n')
    .map((line) => line.trim().replace(/^\d+\s*[.)-]\s+/, ''))
    .filter(Boolean);

const days = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

export function recipeTags(recipe: NutritionRecipe): string[] {
  return [
    ...(recipe.isPlanB ? ['Plano B'] : []),
    ...(recipe.portable ? ['Marmita'] : []),
    ...(recipe.needsReheat ? ['Precisa esquentar'] : []),
    ...(recipe.shelfLifeDays ? [`Geladeira: ${days(recipe.shelfLifeDays)}`] : []),
    ...(recipe.canFreeze
      ? [recipe.freezerDays ? `Congelador: ${days(recipe.freezerDays)}` : 'Congela']
      : []),
  ];
}

// ------------------------------------------------------------------------------------------------------- a revisão

export const BLOCKERS: Array<{ id: WeeklyHealthBlocker; label: string }> = [
  { id: 'planning', label: 'Planejar a semana' },
  { id: 'shopping', label: 'Comprar' },
  { id: 'cooking', label: 'Cozinhar' },
  { id: 'outside_home', label: 'Comer fora de casa' },
  { id: 'training_fit', label: 'Encaixar o treino' },
  { id: 'recovery', label: 'Descansar' },
];

/** O que falta de comida perto do treino. Vazio quando está tudo previsto. */
export function missingMeal(hint: PeriWorkoutMealHint): string {
  const { hasPreWorkoutMeal: before, hasPostWorkoutMeal: after } = hint;
  if (before && after) return '';
  if (!before && !after) return 'falta comida antes e depois';
  return before ? 'falta comida depois' : 'falta comida antes';
}

/** A refeição que resolve a falta: a sugerida pelo servidor ou a mais perto da hora, ainda por comer. */
export function slotForHint(
  hint: PeriWorkoutMealHint,
  plan: WeeklyMealPlan | null,
): MealPlanSlot | null {
  const open = (plan?.slots ?? []).filter(
    (slot) => slot.date === hint.date && slot.status !== 'done' && slot.status !== 'skipped',
  );
  const gap = (slot: MealPlanSlot) => Math.abs(slot.plannedMinute - hint.suggestedMinute);
  return (
    open.find((slot) => slot.id === hint.suggestedSlotId) ??
    [...open].sort((a, b) => gap(a) - gap(b))[0] ??
    null
  );
}

// ------------------------------------------------------------------------------------------------------- o perfil

export type ProfileList = 'allergies' | 'restrictions' | 'dislikes' | 'equipment';

export const PROFILE_LISTS: Record<ProfileList, { title: string; hint: string; example: string }> = {
  allergies: {
    title: 'Alergias',
    hint: 'A Cozinha avisa antes de você escolher um prato com isso.',
    example: 'Ex.: camarão',
  },
  restrictions: {
    title: 'Restrições',
    hint: 'O que você não come por saúde ou por escolha.',
    example: 'Ex.: sem lactose',
  },
  dislikes: {
    title: 'Não gosto',
    hint: 'Receitas com isso ficam fora das sugestões.',
    example: 'Ex.: coentro',
  },
  equipment: {
    title: 'Para treinar',
    hint: 'Os lugares e aparelhos que você tem.',
    example: 'Ex.: academia, halteres',
  },
};

export const listLine = (words: string[]) => (words.length ? words.join(', ') : 'Nada anotado');

/** Junta o que foi escrito (também "a, b") sem repetir. */
export function addWords(words: string[], text: string): string[] {
  const next = [...words];
  for (const word of text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)) {
    if (!next.some((item) => plain(item) === plain(word))) next.push(word);
  }
  return next;
}

export type TargetBucket = 'defaultRanges' | 'trainingDayRanges' | 'restDayRanges';
export const RANGE_FIELDS: Array<{ key: keyof MacroTargetRanges; label: string }> = [
  { key: 'kcal', label: 'Calorias' },
  { key: 'proteinG', label: 'Proteína' },
  { key: 'carbsG', label: 'Carbo' },
  { key: 'fatG', label: 'Gordura' },
  { key: 'fiberG', label: 'Fibra' },
];

export const cloneRanges = (from?: MacroTargetRanges | null): MacroTargetRanges =>
  Object.fromEntries(
    RANGE_FIELDS.map(({ key }) => [
      key,
      { min: from?.[key]?.min ?? null, max: from?.[key]?.max ?? null },
    ]),
  ) as unknown as MacroTargetRanges;

export const hasRange = (ranges?: MacroTargetRanges | null) =>
  RANGE_FIELDS.some(({ key }) => ranges?.[key]?.min != null || ranges?.[key]?.max != null);

/** O dia de treino ou de descanso sem números próprios usa as faixas de todo dia. */
export function buildTargets(
  draft: Record<TargetBucket, MacroTargetRanges> &
    Pick<NutritionTargetSettings, 'effectiveFrom' | 'prescribedBy'>,
): NutritionTargetSettings {
  const own = (bucket: TargetBucket) => (hasRange(draft[bucket]) ? cloneRanges(draft[bucket]) : null);
  const trainingDayRanges = own('trainingDayRanges');
  const restDayRanges = own('restDayRanges');
  return {
    effectiveFrom: draft.effectiveFrom,
    prescribedBy: draft.prescribedBy.trim(),
    defaultRanges: cloneRanges(draft.defaultRanges),
    useTrainingDayTargets: !!(trainingDayRanges || restDayRanges),
    trainingDayRanges,
    restDayRanges,
  };
}

export function targetsLine(profile: HealthProfile | null): string {
  const targets = profile?.nutritionTargets;
  const sets = targets && [targets.defaultRanges, targets.trainingDayRanges, targets.restDayRanges];
  if (!sets?.some(hasRange)) return 'Nenhuma. Só se você quiser';
  const by = targets!.prescribedBy ? ` · ${targets!.prescribedBy}` : '';
  const kcal = targets!.defaultRanges?.kcal;
  if (kcal?.min == null || kcal.max == null) return `Definidas${by}`;
  return `${numberText(kcal.min)} a ${numberText(kcal.max)} kcal${by}`;
}
