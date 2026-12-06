// Liga o que o app já sabe (nível novo, ganhos de XP, foco em andamento) ao ator do herói. Sem eventos novos: só lê o
// que as stores e o pomodoro já guardam. Montado uma vez em `app.vue`.
import { watch } from 'vue';
import { usePomodoro } from '~/composables/usePomodoro';
import { reactionForGain, type ReactionKind } from '~/features/hero/composables/heroActor';
import { useHeroActorStore } from '~/stores/heroActor';
import { usePlayerStore } from '~/stores/player';

const gainKey = (g: { source: string; sourceId: string }) => `${g.source}:${g.sourceId}`;

export function useHeroReactions() {
  const player = usePlayerStore();
  const actor = useHeroActorStore();
  const pomodoro = usePomodoro();

  // nível novo
  const stopLevel = watch(
    () => player.leveledUpTo,
    (level) => {
      if (level !== null) actor.react('level-up');
    },
  );

  // ganhos novos: a primeira leitura do servidor só marca o que já existia (não é conquista de agora)
  let known = new Set(player.recent.map(gainKey));
  let primed = player.synced;
  const stopRecent = watch(
    () => player.recent,
    (recent) => {
      const fresh = recent.filter((g) => !known.has(gainKey(g)));
      known = new Set(recent.map(gainKey));
      if (!primed) return;
      // um evento por vez: o mais forte ganha (nível já tem a própria reação)
      const kinds = fresh
        .map((g) => reactionForGain(g.source))
        .filter((k): k is ReactionKind => k !== null);
      const kind = kinds.find((k) => k === 'task-done') ?? kinds[0];
      if (kind) actor.react(kind);
    },
    { flush: 'sync' },
  );
  const stopSynced = watch(
    () => player.synced,
    (synced) => {
      if (synced) primed = true;
    },
    { flush: 'sync' },
  );

  // foco em andamento: o herói fica concentrado
  const stopFocus = watch(
    () => pomodoro.isRunning.value && ['focus', 'sprint'].includes(pomodoro.state.value.kind),
    (on) => actor.setFocusing(on),
    { immediate: true },
  );

  return () => {
    stopLevel();
    stopRecent();
    stopSynced();
    stopFocus();
  };
}
