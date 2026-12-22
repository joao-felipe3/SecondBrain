<template>
  <!-- Laboratório do corpo vivo do herói (só em desenvolvimento): julgar o morph, a postura e os gestos -->
  <main class="hero-lab">
    <header class="lab-head">
      <h1>Laboratório do herói</h1>
      <p>
        Boneco do aprendiz com os parâmetros na mão. <code>?grid=1</code> mostra massa × energia;
        <code>?massa=0.5&amp;energia=0.2</code> começa nesses valores.
        <span v-if="synthetic" class="warn"
          >Corpo pesado SINTÉTICO (teste do caminho, não commitar).</span
        >
      </p>
    </header>

    <section v-if="!grid" class="lab-action2d" aria-label="Ação 2D">
      <h2>Ação 2D</h2>
      <div class="lab-buttons">
        <button
          v-for="act in HERO_ACTIONS"
          :key="act"
          type="button"
          :aria-pressed="selectedAction === act"
          :disabled="!hasArt(act)"
          :title="hasArt(act) ? undefined : 'sem animação nesta folha'"
          @click="selectedAction = act"
        >
          {{ act }}
        </button>
      </div>
      <div class="lab-buttons" aria-label="Tier do herói (a roupa)">
        <button
          v-for="tier in HERO_TIERS"
          :key="tier.id"
          type="button"
          :aria-pressed="labLevel === tier.minLevel"
          @click="labLevel = tier.minLevel"
        >
          {{ tier.name }}
        </button>
      </div>
      <div class="lab-buttons">
        <button
          v-for="m in Object.values(MONSTER_ACTORS)"
          :key="m.type"
          type="button"
          :aria-pressed="selectedMonster === m.type"
          @click="selectedMonster = m.type"
        >
          {{ m.emoji }} {{ m.type }}
        </button>
      </div>
      <div class="lab-buttons">
        <ActionSpritePlayer
          :manifest-url="heroSheetUrl"
          :manifest="loopedSheet"
          :action="selectedAction"
          :equipped="equipped"
          :level="labLevel"
          :size="spriteSize"
          force-motion
        />
        <ActionSpritePlayer
          :manifest-url="MONSTER_ACTORS[selectedMonster].manifestUrl"
          action="idle"
          fallback-mode="emoji"
          :fallback-emoji="MONSTER_ACTORS[selectedMonster].emoji"
          :size="spriteSize"
          force-motion
        />
      </div>
    </section>

    <CombatStageLab v-if="!grid" />

    <RegionArtLab v-if="!grid" />

    <section v-if="grid" class="lab-grid" aria-label="Massa × energia">
      <figure v-for="cell in gridCells" :key="cell.key" class="lab-cell">
        <HeroAvatar :level="1" :live="cell.params" />
        <figcaption>massa {{ cell.massa }} · energia {{ cell.energia }}</figcaption>
      </figure>
    </section>

    <section v-else class="lab-main">
      <div class="lab-stage">
        <HeroAvatar
          ref="avatar"
          :level="labLevel"
          :live="params"
          :equipped="equipped"
          :wound="wound"
          :tired="tired"
        />
      </div>

      <div class="lab-controls">
        <label class="lab-field">
          <span
            >Massa <strong>{{ fmt(massa) }}</strong></span
          >
          <v-slider v-model="massa" :min="0" :max="1" :step="0.01" hide-details color="brown" />
        </label>
        <label class="lab-field">
          <span
            >Energia <strong>{{ fmt(energia) }}</strong></span
          >
          <v-slider v-model="energia" :min="0" :max="1" :step="0.01" hide-details color="brown" />
        </label>

        <dl class="lab-derived">
          <dt>cansaço</dt>
          <dd>{{ fmt(params.cansaco) }}</dd>
          <dt>ânimo</dt>
          <dd>{{ fmt(params.animo) }}</dd>
        </dl>

        <div class="lab-buttons">
          <button type="button" @click="avatar?.play('bocejo')">Bocejar</button>
          <button type="button" @click="avatar?.play('animado')">Gesto animado</button>
          <button type="button" @click="preset(0, 0.6)">Repouso</button>
          <button type="button" @click="preset(0, 0.1)">Exausto</button>
          <button type="button" @click="preset(0, 0.95)">Disposto</button>
          <button type="button" @click="preset(1, 0.6)">Pesado</button>
        </div>

        <label class="lab-field">
          <span
            >Foco <strong>{{ focusing ? 'ligado' : 'desligado' }}</strong></span
          >
          <input v-model="focusing" type="checkbox" />
        </label>

        <div class="lab-buttons" role="group" aria-label="Itens equipados">
          <button
            v-for="item in HERO_ITEMS"
            :key="item.id"
            type="button"
            :aria-pressed="equipped[item.slot] === item.id"
            @click="toggleItem(item.slot, item.id)"
          >
            {{ equipped[item.slot] === item.id ? '✓ ' : '' }}{{ item.name }}
          </button>
        </div>

        <div class="lab-buttons" role="group" aria-label="Ferimento">
          <button
            v-for="(name, id) in WOUND_LABELS"
            :key="id"
            type="button"
            :aria-pressed="wound === id"
            @click="wound = id"
          >
            {{ name || 'Sem ferimento' }}
          </button>
          <button type="button" :aria-pressed="tired" @click="tired = !tired">Cansado</button>
        </div>

        <div class="lab-buttons" role="group" aria-label="Reações do ator">
          <button v-for="kind in REACTION_KINDS" :key="kind" type="button" @click="actor.react(kind)">
            {{ kind }}
          </button>
        </div>
        <p class="lab-note">
          O bocejo só tem retalho de rosto depois de gerar <code>rig-yawn</code>; sem ele o gesto é só a
          cabeça e o tronco.
        </p>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import HeroAvatar from '~/features/hero/components/HeroAvatar.vue';
import CombatStageLab from '~/features/hero/components/CombatStageLab.vue';
import RegionArtLab from '~/features/hero/components/RegionArtLab.vue';
import ActionSpritePlayer, {
  type SpriteManifest,
} from '~/features/hero/components/ActionSpritePlayer.vue';
import { heroBodyParams } from '~/features/hero/composables/useWellbeing';
import {
  deriveActorParams,
  HERO_ACTIONS,
  REACTIONS,
  type HeroAction,
  type ReactionKind,
} from '~/features/hero/composables/heroActor';
import { WOUND_LABELS, type HeroWound } from '~/composables/utils/character';
import { MONSTER_ACTORS, type MonsterType } from '~/features/hero/composables/monsterActors';
import {
  HERO_ITEMS,
  HERO_TIERS,
  type HeroEquipped,
  type HeroSlot,
} from '~/features/hero/composables/useHeroAvatar';
const selectedAction = ref<HeroAction>('idle');
const selectedMonster = ref<MonsterType>('goblin');
const labLevel = ref(1);
// /hero-lab?sheet=hero/ybot&size=256 toca uma folha empacotada em public/sprites/
const heroSheetUrl = computed(() => `/sprites/${route.query.sheet || 'synthetic/hero'}/manifest.json`);
const spriteSize = computed(() => num(route.query.size, 96));
// ações que a folha tem: sem isso, botão sem arte volta ao "idle" calado
const loopedSheet = ref<SpriteManifest | null>(null);
const hasArt = (act: string) => !loopedSheet.value || act in loopedSheet.value.actions;
onMounted(async () => {
  try {
    const manifest = (await (await fetch(heroSheetUrl.value)).json()) as SpriteManifest;
    // na bancada tudo repete, inclusive o que no jogo toca uma vez só, para dar tempo de julgar
    for (const spec of Object.values(manifest.actions)) spec.loop = true;
    loopedSheet.value = manifest;
  } catch {
    /* sem folha: o player mostra o avatar */
  }
});
import { useHeroActorStore } from '~/stores/heroActor';

definePageMeta({ layout: false });

if (!import.meta.dev) await navigateTo('/', { replace: true });

const route = useRoute();
const num = (v: unknown, fallback: number) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return v !== undefined && v !== null && v !== '' && Number.isFinite(n) ? n : fallback;
};

const grid = computed(() => route.query.grid === '1');
const massa = ref(num(route.query.massa, 0));
const energia = ref(num(route.query.energia, 0.6));
const actor = useHeroActorStore();
const focusing = computed({
  get: () => actor.focusing,
  set: (on: boolean) => actor.setFocusing(on),
});
const params = computed(() => ({
  ...deriveActorParams(heroBodyParams(massa.value, energia.value), actor.focusing),
}));
const REACTION_KINDS = Object.keys(REACTIONS) as ReactionKind[];
const equipped = ref<HeroEquipped>({});
const wound = ref<HeroWound>('none');
const tired = ref(false);
function toggleItem(slot: HeroSlot, id: string) {
  equipped.value = { ...equipped.value, [slot]: equipped.value[slot] === id ? null : id };
}
const avatar = ref<InstanceType<typeof HeroAvatar> | null>(null);

const gridCells = computed(() =>
  [0, 0.5, 1].flatMap((m) =>
    [0.1, 0.6, 0.9].map((e) => ({
      key: `${m}-${e}`,
      massa: m,
      energia: e,
      params: { ...heroBodyParams(m, e) },
    })),
  ),
);

const synthetic = ref(false);
onMounted(async () => {
  try {
    const p = await (await fetch('/imagens/hero/puppet/aprendiz/puppet.json')).json();
    synthetic.value = !!p.synthetic;
  } catch {
    /* sem boneco: o avatar mostra a pintura */
  }
});

function preset(m: number, e: number) {
  massa.value = m;
  energia.value = e;
}

const fmt = (x: number) => x.toFixed(2);
</script>

<style scoped>
.hero-lab {
  min-height: 100vh;
  padding: 1.5rem;
  color: hsl(38, 60%, 88%);
  font-family: var(--font-guild-body, sans-serif);
  background: radial-gradient(ellipse at 50% 30%, hsl(25, 30%, 18%), hsl(20, 30%, 8%));
}

.lab-head h1 {
  margin: 0;
  font-family: var(--font-guild-title, serif);
}

.lab-head p {
  margin: 0.3rem 0 1rem;
  font-size: 0.85rem;
  opacity: 0.85;
}

.warn {
  display: inline-block;
  margin-left: 0.5rem;
  padding: 0.05rem 0.5rem;
  border-radius: 4px;
  color: hsl(0, 0%, 100%);
  background: hsl(0, 65%, 40%);
}

.lab-main {
  display: grid;
  grid-template-columns: minmax(0, 460px) minmax(0, 340px);
  gap: 2rem;
  align-items: start;
}

.lab-stage,
.lab-cell :deep(.hero-avatar) {
  border: 4px solid hsl(20, 45%, 15%);
  border-radius: 6px;
  box-shadow: 0 0 0 1px hsl(38, 55%, 55%);
  overflow: hidden;
}

.lab-controls {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.lab-field span {
  font-size: 0.9rem;
}

.lab-derived {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.2rem 1rem;
  margin: 0;
  font-size: 0.9rem;
}

.lab-derived dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.lab-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.lab-buttons button {
  padding: 0.35rem 0.8rem;
  border-radius: 6px;
  font: inherit;
  font-size: 0.85rem;
  color: hsl(25, 45%, 16%);
  background: linear-gradient(180deg, hsl(45, 85%, 72%), hsl(40, 75%, 56%));
  border: 1px solid hsl(38, 70%, 30%);
  cursor: pointer;
}

.lab-action2d {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin-bottom: 1.5rem;
}

.lab-action2d h2 {
  margin: 0;
  font-size: 1.1rem;
}

.lab-buttons button[aria-pressed='true'] {
  outline: 2px solid hsl(0, 0%, 100%);
}

.lab-buttons button:disabled {
  opacity: 0.35;
  cursor: default;
}

.lab-note {
  margin: 0;
  font-size: 0.78rem;
  opacity: 0.7;
}

.lab-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 260px));
  gap: 1rem;
}

.lab-cell {
  margin: 0;
}

.lab-cell figcaption {
  margin-top: 0.3rem;
  font-size: 0.8rem;
  text-align: center;
}

@media (max-width: 760px) {
  .lab-main {
    grid-template-columns: 1fr;
  }
}
</style>
