import { defineStore } from 'pinia';
import { REACTIONS, type ReactionKind } from '~/features/hero/composables/heroActor';

/**
 * O ponto de entrada para mexer no herói animado. Quem sabe o que aconteceu (tarefa, foco, nível, e na Fase 10 o
 * combate) chama `react()` ou `setFocusing()`; o `HeroAvatar` só lê. Não guarda nada no navegador nem no servidor.
 */
export const useHeroActorStore = defineStore('heroActor', {
  state: () => ({
    /** há um foco em andamento: o herói fica concentrado */
    focusing: false,
    /** a última reação; `seq` muda a cada uma, para a mesma reação seguida disparar de novo */
    lastReaction: null as { kind: ReactionKind; gesture: string | null; at: number; seq: number } | null,
    seq: 0,
  }),

  actions: {
    react(kind: ReactionKind) {
      this.seq += 1;
      this.lastReaction = { kind, gesture: REACTIONS[kind].gesture, at: Date.now(), seq: this.seq };
    },

    setFocusing(on: boolean) {
      this.focusing = on;
    },
  },
});
