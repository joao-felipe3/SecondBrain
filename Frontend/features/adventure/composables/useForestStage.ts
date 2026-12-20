// O que a campanha muda no combate do foco: com quest na tarefa, o palco é a floresta (coleta ou caça).
import { computed, onMounted, watch } from 'vue';
import { useAdventure, type QuestKind } from '~/features/adventure/composables/useAdventure';
import type { MonsterType } from '~/features/hero/composables/monsterActors';

export interface ForestStage {
  quest: QuestKind;
  /** o monstro da região naquele ponto da história: goblins a partir do terceiro foco, o chefe no penúltimo */
  monster: MonsterType;
}

// nas duas versões do roteiro, o chefe é o penúltimo foco da região
function regionMonster(focus: number, length: number): MonsterType {
  if (focus === length - 1) return 'chief';
  return focus >= 3 ? 'goblin' : 'slime';
}

/** A floresta vale só para a tarefa que recebeu a quest; em qualquer outra, o combate segue como antes. */
export function useForestStage(taskId: () => string | null | undefined) {
  const { view, load } = useAdventure();

  onMounted(() => {
    // depois de recarregar a página no meio do foco, a campanha ainda não foi lida
    watch(taskId, (id) => id && !view.value && void load(), { immediate: true });
  });

  return computed<ForestStage | null>(() => {
    const quest = view.value?.quest;
    if (!quest || quest.taskId !== taskId()) return null;
    const focus = view.value!.focusDone + 1;
    return { quest: quest.kind, monster: regionMonster(focus, view.value!.length) };
  });
}
