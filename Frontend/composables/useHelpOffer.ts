// Dias ruins: uma oferta de ajuda por vez. Cada tela pergunta aqui se é a vez da dela. Uma ajuda já ligada conta como a
// da vez, então o app não oferece outra por cima. Só ofertas esperam: os controles (emergência, abrir mão da trava,
// dispensar a penalidade, encerrar um modo) ficam sempre à mão.
import { computed } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import { lightWeekOffered, lightWeekOn } from '~/composables/useLightWeek';
import { pendingInterventions } from '~/composables/useMonitoring';
import { useSuggestions } from '~/composables/useSuggestions';
import { todayKey } from '~/composables/utils/dayKeys';
import { lightDayFor } from '~/composables/utils/effort';

export type HelpId = 'vitals' | 'survival' | 'small-wins' | 'light-week';

export function useHelpOffer() {
  const { isOn } = useSuggestions();

  /** A ajuda da vez, ou `null` num dia comum: primeiro o que é urgente, depois o que já está ligado, por fim as ofertas. */
  const help = computed<HelpId | null>(() => {
    const today = todayKey();
    const smallWins = currentCharacter.value?.smallWins;
    if (pendingInterventions.value.some((i) => i.triggerType === 'vital-critical')) return 'vitals';
    if (lightDayFor(currentCharacter.value, today) === 'survival') return 'survival';
    if (smallWins?.active) return 'small-wins';
    if (lightWeekOn(today)) return 'light-week';
    // só existe com o painel de carga aberto, então nunca segura as outras sem a pessoa ver
    if (lightWeekOffered.value && isOn('light-week')) return 'light-week';
    return smallWins?.offered && isOn('small-wins') ? 'small-wins' : null;
  });

  return { help };
}
