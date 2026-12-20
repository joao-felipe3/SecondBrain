// O que a campanha muda no combate do foco: com quest na tarefa, o palco é a floresta (coleta ou caça).
import { computed, onMounted, watch } from 'vue';
import {
  useAdventure,
  type QuestKind,
  type RegionId,
} from '~/features/adventure/composables/useAdventure';
import { regionOf } from '~/features/adventure/composables/regions';
import type { MonsterType } from '~/features/hero/composables/monsterActors';

export interface ForestStage {
  quest: QuestKind;
  region: RegionId;
  /** o foco é o do chefe: o palco é a arena dele */
  boss: boolean;
  /** o monstro da região naquele ponto da história: goblins a partir do terceiro foco, o chefe no penúltimo */
  monster: MonsterType;
}

function foeAt(region: RegionId, focus: number, length: number): MonsterType {
  const { foes, bossBefore } = regionOf(region);
  if (focus === length - bossBefore) return foes.boss;
  return focus >= foes.turn ? foes.late : foes.early;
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
    const { region = 'forest', length } = view.value!;
    const monster = foeAt(region, focus, length);
    return { quest: quest.kind, region, boss: monster === regionOf(region).foes.boss, monster };
  });
}
