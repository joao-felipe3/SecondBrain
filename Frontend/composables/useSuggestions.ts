// O painel "Por que o app sugeriu isso?" (Fase 17, item 9): quem está ligado, ligar e desligar, e o pedido de abrir o
// painel vindo de qualquer cartão. O diálogo mora no `app.vue`.
import { ref } from 'vue';
import { scheduleCharacterRefresh } from '~/composables/useCharacter';
import { useMonitoring } from '~/composables/useMonitoring';
import { useSettings } from '~/composables/useSettings';
import {
  interventionSuggestion,
  isSuggestionOn,
  suggestionPatch,
  type SuggestionId,
} from '~/composables/utils/suggestions';
import { getUserId } from '~/composables/utils/userId';

/** `id` nulo: o painel inteiro, sem destaque. `detail`: os fatos desta vez, quando o cartão os conhece. */
const asked = ref<{ id: SuggestionId | null; detail: string } | null>(null);
let queue: Promise<unknown> = Promise.resolve();

export const openWhy = (id: SuggestionId | null = null, detail = '') => {
  asked.value = { id, detail };
};

/** A ficha do herói não fecha com Esc por baixo do painel. */
export const isWhyOpen = () => !!asked.value;

export function useSuggestions() {
  const { effective, updateSettings } = useSettings();

  const isOn = (id: SuggestionId) => isSuggestionOn(effective.value, id);

  /** Um de cada vez: a lista de desligadas vai inteira, e dois toques seguidos perderiam o primeiro. */
  function setOn(id: SuggestionId, on: boolean): Promise<void> {
    const run = queue.then(async () => {
      await updateSettings(getUserId(), suggestionPatch(effective.value, id, on));
      // os avisos do jogo vêm prontos do servidor, junto do personagem
      scheduleCharacterRefresh(0);
      if (!on) await clearCards(id);
    });
    queue = run.catch(() => undefined);
    return run;
  }

  return { asked, isOn, setOn };
}

/** O cartão que já estava na tela sai junto com a sugestão desligada. */
async function clearCards(id: SuggestionId) {
  const { interventions, dismissIntervention } = useMonitoring();
  const pending = interventions.value.filter((log) => interventionSuggestion(log) === id);
  await Promise.all(pending.map((log) => dismissIntervention(log._id).catch(() => undefined)));
}
