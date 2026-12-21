import { onBeforeUnmount, ref, watch } from 'vue';
import type { CombatFsmState } from '~/stores/combat';
import { useCombatStore } from '~/stores/combat';

/**
 * Os momentos do foco (protótipo, ver o ADR da direção de arte): coisas que o app já calcula e que agora se
 * veem de relance, sem pedir resposta. Poucos por sessão, cada um com causa real, e nenhum tem botão.
 */
export type FocusMoment = 'flow' | 'shield' | 'crit' | 'opening';

export const MOMENT_LINES: Record<FocusMoment, string> = {
  flow: 'Fluxo',
  shield: 'O escudo segurou',
  crit: '',
  opening: 'Abertura',
};

/** as folhas dos efeitos (`scripts/action-sprites/focus_moments.py`): quadros, lado do quadro e duração em segundos */
export const MOMENT_SHEETS: Record<FocusMoment, Record<string, string | number>> = {
  flow: { '--frames': 14, '--size': 98, '--dur': '1.17s' },
  shield: { '--frames': 22, '--size': 130, '--dur': '1.22s' },
  crit: { '--frames': 8, '--size': 72, '--dur': '0.5s' },
  opening: { '--frames': 14, '--size': 248, '--dur': '0.7s' },
};

/** quanto o momento fica na tela, em ms */
export const MOMENT_MS = 2000;

/** O Fluxo é a passagem do aquecimento para o Flow; voltar de uma interrupção direto ao Flow não conta. */
export function flowMoment(
  previous: CombatFsmState | undefined,
  next: CombatFsmState,
): FocusMoment | null {
  return previous === 'CHARGING' && next === 'FLOW_STATE' ? 'flow' : null;
}

export function useFocusMoments() {
  const combat = useCombatStore();
  const moment = ref<FocusMoment | null>(null);
  /** muda a cada momento, para o efeito reiniciar mesmo se o mesmo se repetir */
  const stamp = ref(0);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function show(kind: FocusMoment) {
    moment.value = kind;
    stamp.value += 1;
    clearTimeout(timer);
    timer = setTimeout(() => (moment.value = null), MOMENT_MS);
  }

  watch(
    () => combat.state,
    (next, previous) => {
      const found = flowMoment(previous, next);
      if (found) show(found);
    },
  );
  watch(
    () => combat.shieldHolds,
    () => show('shield'),
  );
  onBeforeUnmount(() => clearTimeout(timer));

  return { moment, stamp, show };
}
