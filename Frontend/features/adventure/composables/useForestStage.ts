// O que a campanha muda no combate do foco: com quest na tarefa, o palco é a floresta (coleta ou caça).
import { computed, onMounted, watch } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import {
  useAdventure,
  type QuestKind,
  type RegionId,
} from '~/features/adventure/composables/useAdventure';
import { regionOf } from '~/features/adventure/composables/regions';
import type { MonsterType } from '~/features/hero/composables/monsterActors';
import type { FamiliarId } from '~/features/hero/composables/storyPeople';

export interface ForestStage {
  quest: QuestKind;
  region: RegionId;
  /** o foco é o do chefe: o palco é a arena dele */
  boss: boolean;
  /** o monstro da região naquele ponto da história: goblins a partir do terceiro foco, o chefe no penúltimo */
  monster: MonsterType;
  /** quem acompanha o herói no foco, pela história da campanha */
  familiar: FamiliarId;
  /** o monstro é um Eco: a versão cinzenta, mais forte na aparência */
  echo: boolean;
}

/** o nível de herói em que os Ecos começam a rondar cada região (AV10) */
const ECHO_LEVEL: Record<Exclude<RegionId, 'salao'>, number> = {
  forest: 5,
  mines: 10,
  swamp: 20,
  ruins: 35,
};

/** No Salão os monstros comuns são sempre Ecos; antes dele, um foco em cada três para quem tem o nível. */
export function echoAt(region: RegionId, focus: number, level: number): boolean {
  if (region === 'salao') return true;
  return level >= ECHO_LEVEL[region] && focus % 3 === 0;
}

function foeAt(region: RegionId, focus: number, length: number): MonsterType {
  const { foes, bossBefore } = regionOf(region);
  if (focus === length - bossBefore) return foes.boss;
  return focus >= foes.turn ? foes.late : foes.early;
}

/** O gato é o da casa; no Pântano vem o fogo de quem seguiu a chama (senão, o sapinho) e nas Ruínas, o livrinho. */
export function familiarFor(region: RegionId, marks: string[] = []): FamiliarId {
  if (region === 'swamp') return marks.includes('chama-seguida') ? 'foguinho' : 'sapinho';
  return region === 'ruins' ? 'livrinho' : 'gato';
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
    const { outing, length } = view.value!;
    // numa visita, o palco é o da região antiga, sem chefe
    const region = outing ?? view.value!.region ?? 'forest';
    const monster = outing ? regionOf(outing).foes.early : foeAt(region, focus, length);
    const boss = monster === regionOf(region).foes.boss;
    const familiar = familiarFor(region, view.value!.marks);
    const echo = !boss && echoAt(region, focus, currentCharacter.value?.level ?? 1);
    return { quest: quest.kind, region, boss, monster, familiar, echo };
  });
}
