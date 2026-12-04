import { defineStore } from 'pinia';
import {
  HERO_MOODS,
  HERO_SLOTS,
  itemById,
  xpToNextLevel,
  type HeroEquipped,
  type HeroMood,
} from '~/features/hero/composables/useHeroAvatar';

/**
 * Estado do herói do jogador. Por enquanto local (valores de exemplo): o backend da fase 6 deve entregar o
 * contrato abaixo e `hydrate()` passa a recebê-lo da API.
 *
 *   PlayerAvatar { level, xp, xpForNext, mood, equipped: { arma?, capa?, familiar? } }
 *
 * `xp` é o XP dentro do nível atual; os itens são os `id` do manifesto da arte (hero-avatar.json).
 */
export interface PlayerAvatar {
  level: number;
  xp: number;
  xpForNext: number;
  mood: HeroMood;
  equipped: HeroEquipped;
}

type DebugQuery = Record<string, unknown>;

const first = (v: unknown): string | undefined =>
  Array.isArray(v) ? (typeof v[0] === 'string' ? v[0] : undefined) : typeof v === 'string' ? v : undefined;

export const usePlayerStore = defineStore('player', {
  state: () => ({
    level: 1,
    xp: 0,
    xpForNext: xpToNextLevel(1),
    mood: 'neutro' as HeroMood,
    equipped: {} as HeroEquipped,
    isSheetOpen: false,
    /** nível do último level up, para a animação tocar uma vez */
    leveledUpTo: null as number | null,
  }),

  actions: {
    hydrate(data: Partial<PlayerAvatar>) {
      if (typeof data.level === 'number') this.level = Math.max(1, Math.floor(data.level));
      if (typeof data.xp === 'number') this.xp = Math.max(0, data.xp);
      this.xpForNext = typeof data.xpForNext === 'number' ? data.xpForNext : xpToNextLevel(this.level);
      if (data.mood && HERO_MOODS.includes(data.mood)) this.mood = data.mood;
      if (data.equipped) this.equipped = { ...data.equipped };
    },

    /** Soma XP e sobe de nível quantas vezes couber (sobra vai para o nível seguinte). */
    gainXp(amount: number) {
      if (!(amount > 0)) return;
      this.xp += amount;
      while (this.xp >= this.xpForNext) {
        this.xp -= this.xpForNext;
        this.level += 1;
        this.xpForNext = xpToNextLevel(this.level);
        this.leveledUpTo = this.level;
      }
    },

    equip(itemId: string) {
      const item = itemById(itemId);
      if (item) this.equipped = { ...this.equipped, [item.slot]: item.id };
    },

    unequip(slot: (typeof HERO_SLOTS)[number]) {
      this.equipped = { ...this.equipped, [slot]: null };
    },

    setMood(mood: HeroMood) {
      if (HERO_MOODS.includes(mood)) this.mood = mood;
    },

    openSheet() {
      this.isSheetOpen = true;
    },

    closeSheet() {
      this.isSheetOpen = false;
    },

    clearLevelUp() {
      this.leveledUpTo = null;
    },

    /**
     * Inspeção pela URL, na convenção do `?puppetT=` do saguão:
     * `?heroLevel=12&heroXp=300&heroEquip=arma:espada-curta,capa:manto-azul&heroMood=produtivo&heroSheet=1`
     */
    applyDebugQuery(query: DebugQuery) {
      const level = Number(first(query.heroLevel));
      if (Number.isFinite(level) && level >= 1) {
        this.level = Math.floor(level);
        this.xpForNext = xpToNextLevel(this.level);
        this.xp = Math.min(this.xp, this.xpForNext - 1);
      }
      const xp = Number(first(query.heroXp));
      if (Number.isFinite(xp) && xp >= 0) this.xp = Math.min(xp, this.xpForNext - 1);
      const equip = first(query.heroEquip);
      if (equip !== undefined) {
        const next: HeroEquipped = {};
        for (const pair of equip.split(',')) {
          const id = pair.split(':').pop()?.trim();
          const item = itemById(id);
          if (item) next[item.slot] = item.id;
        }
        this.equipped = next;
      }
      const mood = first(query.heroMood);
      if (mood && (HERO_MOODS as readonly string[]).includes(mood)) this.mood = mood as HeroMood;
      if (first(query.heroSheet) === '1') this.isSheetOpen = true;
    },
  },
});
