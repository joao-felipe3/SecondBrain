// O que a campanha muda no combate do foco: com quest na tarefa, o palco é a floresta (coleta ou caça).
import { computed, onMounted, watch } from 'vue';
import { useAdventure, type QuestKind } from '~/features/adventure/composables/useAdventure';
import type { MonsterType } from '~/features/hero/composables/monsterActors';

export interface ForestStage {
  quest: QuestKind;
  /** o monstro da região naquele ponto da história: goblins a partir do terceiro foco, o chefe no sétimo */
  monster: MonsterType;
}

// o foco do chefe, como no roteiro do servidor
const CHIEF_FOCUS = 7;

function regionMonster(focus: number): MonsterType {
  if (focus === CHIEF_FOCUS) return 'chief';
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
    return { quest: quest.kind, monster: regionMonster(focus) };
  });
}
