// O rascunho da ficha de recompensa: de onde a edição parte, o que falta preencher e o que vai para o servidor.
import { computed, reactive, ref } from 'vue';
import type { Reward, RewardInput } from '~/composables/useRewards';
import {
  parseSources,
  sourcesText,
  suggestedPrice,
  type HabitGoal,
} from '~/composables/utils/lockSources';

const between = (n: number | '', min: number, max: number): n is number =>
  Number.isInteger(n) && Number(n) >= min && Number(n) <= max;
export const validPrice = (n: number | ''): n is number => between(n, 1, 100_000);
const validMinutes = (n: number | ''): n is number => between(n, 5, 240);

export function useRewardDraft(saved: Reward | null) {
  const waiting = saved?.pending && !saved.pending.remove ? saved.pending : null;
  /** O combinado de onde a edição parte: o que já está marcado para amanhã conta como feito. */
  const terms = (() => {
    const next = waiting;
    return {
      price: next?.price ?? saved?.price ?? 20,
      weeklyLimit: next?.weeklyLimit ?? saved?.weeklyLimit ?? 0,
      active: next?.active ?? saved?.active ?? true,
      sources: next?.sources ?? saved?.sources ?? [],
      minutes: next?.minutes || saved?.minutes || 30,
    };
  })();

  const draft = reactive({
    name: saved?.name ?? '',
    place: (terms.sources.length ? 'screen' : 'away') as 'away' | 'screen',
    sources: sourcesText(terms.sources),
    minutes: terms.minutes as number | '',
    price: terms.price as number | '',
    // vazio = sem limite
    weeklyLimit: (terms.weeklyLimit || '') as number | '',
    active: terms.active,
  });
  /** Só serve para sugerir o preço: não é salvo na recompensa. */
  const goal = ref<HabitGoal | null>(null);
  const onScreen = computed(() => draft.place === 'screen');
  const sources = computed(() => (onScreen.value ? parseSources(draft.sources) : []));

  /** O que impede de gravar, em uma frase; `null` se está tudo certo. */
  const problem = computed(() => {
    if (!draft.name.trim()) return 'Dê um nome à recompensa.';
    if (onScreen.value && !sources.value.length) return 'Diga qual site ou programa ela abre.';
    if (onScreen.value && !validMinutes(draft.minutes)) return 'Os minutos vão de 5 a 240.';
    if (!validPrice(draft.price)) return 'O preço precisa ser um número inteiro, a partir de 1 moeda.';
    if (!between(draft.weeklyLimit || 0, 0, 50)) return 'O limite vai até 50 vezes por semana.';
    return null;
  });

  const suggestion = computed(() =>
    goal.value && validMinutes(draft.minutes) ? suggestedPrice(draft.minutes, goal.value) : null,
  );

  /** Na edição, só o que mudou. O combinado vai inteiro: o servidor troca a mudança que espera amanhã pela nova. */
  function changes(): Partial<RewardInput> {
    const name = draft.name.trim();
    const sameSources = sourcesText(sources.value) === sourcesText(terms.sources);
    const next = {
      price: Number(draft.price),
      weeklyLimit: Number(draft.weeklyLimit),
      active: draft.active,
      sources: sameSources
        ? terms.sources.map(({ matchType, pattern }) => ({ matchType, pattern }))
        : sources.value,
      ...(sources.value.length ? { minutes: Number(draft.minutes) } : {}),
    };
    const changed =
      !sameSources ||
      next.price !== terms.price ||
      next.weeklyLimit !== terms.weeklyLimit ||
      next.active !== terms.active ||
      (next.minutes !== undefined && next.minutes !== terms.minutes);
    return { ...(name !== saved?.name ? { name } : {}), ...(changed ? next : {}) };
  }

  /** A recompensa nova, como o servidor espera. */
  const created = (): RewardInput => ({
    name: draft.name.trim(),
    price: Number(draft.price),
    weeklyLimit: Number(draft.weeklyLimit),
    ...(sources.value.length ? { sources: sources.value, minutes: Number(draft.minutes) } : {}),
  });

  return { draft, goal, waiting, onScreen, sources, problem, suggestion, changes, created };
}
