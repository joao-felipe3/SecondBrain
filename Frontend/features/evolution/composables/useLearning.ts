// Os painéis que ainda não têm o que mostrar. No celular eles viram linhas de um painel só (`LearningPanel.vue`), em
// vez de uma pilha de caixas "Ainda não sei". No computador ninguém fornece a lista, e cada painel segue no lugar.
import {
  computed,
  inject,
  onUnmounted,
  provide,
  shallowReactive,
  watchEffect,
  type InjectionKey,
} from 'vue';

export interface Progress {
  have: number;
  need: number;
  /** o que se conta: "tarefas", "respostas" */
  label: string;
}

export interface WaitingPanel {
  title: string;
  unknown: string;
  progress: Progress | null;
}

interface Registry {
  items: Map<string, WaitingPanel>;
  /** só no celular; lido na hora porque o tamanho da tela só se sabe depois de montar */
  active: () => boolean;
}
const KEY: InjectionKey<Registry> = Symbol('evolution-learning');

export function provideLearning(active: () => boolean): Map<string, WaitingPanel> {
  const items = shallowReactive(new Map<string, WaitingPanel>());
  provide(KEY, { items, active });
  return items;
}

/** `true`: este painel está na lista e não se mostra. */
export function useWaitingPanel(id: string, read: () => WaitingPanel | null) {
  const registry = inject(KEY, null);
  const entry = computed(() => (registry?.active() ? read() : null));
  watchEffect(() => {
    if (!registry) return;
    if (entry.value) registry.items.set(id, entry.value);
    else registry.items.delete(id);
  });
  onUnmounted(() => registry?.items.delete(id));
  return computed(() => entry.value !== null);
}
