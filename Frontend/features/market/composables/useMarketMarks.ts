import { computed, onScopeDispose, reactive, ref } from 'vue';
import { readDeviceFlag, saveDeviceFlag } from '~/composables/ui/deviceFlag';
import type { useMarketPrep } from './useMarketPrep';

const TO_PANTRY = 'sb-market-to-pantry';
/** quanto o item marcado espera no lugar depois do último toque: a linha de baixo não pode fugir do dedo */
const LINGER_MS = 2500;

/**
 * Os vistos da lista e dos passos, que aparecem na hora do toque. Cada mudança regrava a lista inteira no servidor, então
 * elas vão uma por vez: dois toques seguidos não apagam um ao outro, e trocar de semana espera os vistos chegarem.
 */
export function useMarketMarks(market: ReturnType<typeof useMarketPrep>) {
  const marks = reactive(new Map<string, { on: boolean; turn: number }>());
  const lingering = ref(new Set<string>());
  let turn = 0;
  let line: Promise<unknown> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  onScopeDispose(() => clearTimeout(timer));

  function enqueue<T>(action: () => Promise<T>): Promise<T> {
    const next = line.then(action);
    line = next.catch(() => undefined);
    return next;
  }

  async function mark(id: string, on: boolean, action: () => Promise<unknown>) {
    const mine = ++turn;
    marks.set(id, { on, turn: mine });
    await enqueue(action);
    if (marks.get(id)?.turn === mine) marks.delete(id);
  }

  const items = computed(() =>
    (market.shopping.value?.items ?? []).map((item) => ({
      ...item,
      checked: marks.get(item.id)?.on ?? item.checked,
    })),
  );
  const missing = computed(() => items.value.filter((item) => !item.checked).length);
  const steps = computed(() =>
    (market.prepPlan.value?.steps ?? []).map((step) => ({
      ...step,
      done: marks.get(step.id)?.on ?? step.done,
    })),
  );

  const toPantry = ref(readDeviceFlag(TO_PANTRY, true));
  function setToPantry(on: boolean) {
    toPantry.value = on;
    saveDeviceFlag(TO_PANTRY, on);
  }

  function check(id: string, on: boolean) {
    if (on) lingering.value.add(id);
    clearTimeout(timer);
    timer = setTimeout(() => lingering.value.clear(), LINGER_MS);
    return mark(id, on, async () => {
      await market.toggleShoppingItem(id, on, on && toPantry.value);
      // um aviso por item encheria a tela de quem está com o carrinho na mão
      market.notice.value = null;
    });
  }
  const checkStep = (id: string, on: boolean) => mark(id, on, () => market.togglePrepStep(id, on));

  return { items, missing, steps, lingering, toPantry, setToPantry, check, checkStep, enqueue };
}
