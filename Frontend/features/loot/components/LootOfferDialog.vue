<template>
  <!-- Butim da missão: ao concluir uma tarefa difícil ou de marco, o servidor sorteia o prêmio (item do herói ou XP)
       e esta tela o revela; as moedas são de butins antigos. Guardar o caminho como modelo é opcional, por um link discreto. -->
  <!-- acima da tela de foco (9000): o Vuetify empilha o próximo diálogo a partir deste valor -->
  <v-dialog
    :model-value="Boolean(drop)"
    :z-index="9600"
    max-width="560"
    content-class="loot-offer-dialog-content"
    scrim="rgba(10, 4, 1, 0.78)"
    @update:model-value="!$event && !saving && close()"
  >
    <div
      v-if="drop"
      class="lo-scroll"
      :class="[`is-${rarity.key}`, revealed ? 'is-form' : 'is-reveal']"
      role="dialog"
      aria-label="Butim da missão"
    >
      <span class="lo-corner lo-corner--tl" aria-hidden="true">❦</span>
      <span class="lo-corner lo-corner--tr" aria-hidden="true">❦</span>
      <span class="lo-corner lo-corner--bl" aria-hidden="true">❦</span>
      <span class="lo-corner lo-corner--br" aria-hidden="true">❦</span>

      <button type="button" class="lo-close" aria-label="Fechar" :disabled="saving" @click="close">
        ×
      </button>

      <div class="lo-ribbon" aria-hidden="false">
        <span>{{ drop.prevention ? 'Risco prevenido' : 'Missão cumprida' }}</span>
      </div>

      <!-- 1. a revelação do butim -->
      <section v-if="!revealed" class="lo-reveal">
        <span class="lo-flash" aria-hidden="true"></span>
        <span class="lo-sparks" aria-hidden="true">
          <i v-for="(spark, index) in SPARKS" :key="index" :style="spark">✦</i>
        </span>
        <div class="lo-medal" aria-hidden="true">
          <span class="lo-rays"></span>
          <span class="lo-ring">
            <span class="lo-ring-inner">
              <img v-if="itemArt" :src="itemArt.src" alt="" class="lo-item" />
              <svg v-else-if="drop.kind === 'coins'" viewBox="0 0 64 64" class="lo-tome">
                <ellipse cx="32" cy="44" rx="20" ry="8" />
                <ellipse cx="32" cy="34" rx="20" ry="8" />
                <ellipse cx="32" cy="24" rx="20" ry="8" />
              </svg>
              <svg v-else viewBox="0 0 64 64" class="lo-tome">
                <path d="M32 6l7 17 18 2-14 12 5 18-16-10-16 10 5-18L7 25l18-2z" />
              </svg>
            </span>
          </span>
        </div>
        <p class="lo-found">{{ foundText }}</p>
        <h2 class="lo-relic">{{ prizeTitle }}</h2>
        <p class="lo-rarity">{{ rarity.label }}</p>
        <p class="lo-intro">{{ prizeIntro }}</p>
        <div class="lo-footer">
          <button v-if="itemArt" type="button" class="lo-btn" @click="equipAndClose">
            Equipar agora
          </button>
          <button type="button" class="lo-btn lo-btn--main" @click="close">✦ Pegar ✦</button>
        </div>
        <button v-if="canSaveModel" type="button" class="lo-link" @click="revealed = true">
          Guardar o caminho desta missão como modelo
        </button>
        <LootBurst />
      </section>

      <!-- 2. opcional: guardar o caminho como modelo -->
      <section v-else class="lo-form">
        <h2 class="lo-form-title">Guardar como modelo</h2>
        <label class="lo-field">
          <span>Título</span>
          <input v-model="draft.title" type="text" maxlength="80" />
        </label>
        <label class="lo-field">
          <span>Nota (o que funcionou, o que evitar)</span>
          <textarea v-model="draft.note" rows="2" maxlength="1000" />
        </label>
        <label class="lo-field">
          <span>Passos (um por linha)</span>
          <textarea v-model="stepsText" rows="3" />
        </label>
        <label class="lo-field">
          <span>Etiquetas (separadas por vírgula)</span>
          <input v-model="tagsText" type="text" placeholder="Ex.: chinês, revisão" />
        </label>
        <div class="lo-footer">
          <button type="button" class="lo-btn" :disabled="saving" @click="close">Agora não</button>
          <button type="button" class="lo-btn lo-btn--main" :disabled="!canSave || saving" @click="save">
            {{ saving ? 'Guardando…' : '✦ Guardar modelo ✦' }}
          </button>
        </div>
        <LootBurst v-if="celebrating" />
      </section>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import LootBurst from '~/features/loot/components/LootBurst.vue';
import { LOOT_RARITIES, parseTags, useLoot, type LootDraft } from '~/composables/useLoot';
import { dismissDrop, useLootDrops } from '~/features/loot/composables/useLootDrops';
import { itemById } from '~/features/hero/composables/useHeroAvatar';
import { usePlayerStore } from '~/stores/player';

/** Faíscas que sobem em volta do medalhão: posições e tempos fixos (sem sorteio). */
const SPARKS = Array.from({ length: 14 }, (_, i) => ({
  '--sx': `${8 + ((i * 37) % 84)}%`,
  '--sd': `${2.6 + (i % 4) * 0.7}s`,
  '--sdelay': `${(i * 0.31) % 2.4}s`,
  '--ss': `${0.7 + (i % 3) * 0.35}rem`,
})) as Array<Record<string, string>>;

/** Tempo da chuva de moedas antes de fechar. */
const CELEBRATION_MS = 1400;

const { pendingDrop: drop } = useLootDrops();
const { offer, dismissOffer, saveLoot } = useLoot();
const player = usePlayerStore();

const draft = reactive<LootDraft>({
  title: '',
  note: '',
  steps: [],
  tags: [],
  sourceTaskId: null,
  sourceTaskName: '',
  projectId: null,
});
const stepsText = ref('');
const tagsText = ref('');
const saving = ref(false);
const celebrating = ref(false);
/** false = tela do butim; true = o formulário opcional do modelo */
const revealed = ref(false);

watch(
  offer,
  (next) => {
    if (!next) return;
    Object.assign(draft, next);
    stepsText.value = next.steps.join('\n');
    tagsText.value = next.tags.join(', ');
    celebrating.value = false;
  },
  { immediate: true },
);
// um butim novo começa sempre pela revelação
watch(drop, () => {
  revealed.value = false;
});

const rarity = computed(
  () => LOOT_RARITIES.find((r) => r.key === drop.value?.rarity) ?? LOOT_RARITIES[0]!,
);
const itemArt = computed(() => (drop.value?.kind === 'item' ? itemById(drop.value.itemId) : undefined));

const foundText = computed(() =>
  itemArt.value
    ? 'Você encontrou um item'
    : drop.value?.kind === 'coins'
      ? 'Você encontrou moedas'
      : 'Você encontrou experiência',
);
const prizeTitle = computed(() => {
  if (itemArt.value) return itemArt.value.name;
  if (drop.value?.kind === 'coins') return `+${drop.value.coins} moedas`;
  return `+${drop.value?.xp ?? 0} XP`;
});
const prizeIntro = computed(() => {
  const task = drop.value?.taskName ? `“${drop.value.taskName}” rendeu um butim. ` : '';
  if (itemArt.value) return `${task}O item já está no seu inventário.`;
  return `${task}O prêmio já entrou na sua conta.`;
});

/** O modelo só é oferecido quando o rascunho é da mesma missão do butim. */
const canSaveModel = computed(
  () => Boolean(offer.value) && offer.value?.sourceTaskName === drop.value?.taskName,
);
const canSave = computed(() => draft.title.trim().length > 0);

function close() {
  dismissOffer();
  dismissDrop();
}

async function equipAndClose() {
  const id = drop.value?.itemId;
  if (id) await player.equip(id);
  close();
}

async function save() {
  if (!canSave.value || saving.value) return;
  saving.value = true;
  try {
    const saved = await saveLoot({
      ...draft,
      title: draft.title.trim(),
      steps: stepsText.value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10),
      tags: parseTags(tagsText.value),
    });
    if (saved) {
      celebrating.value = true;
      await new Promise((resolve) => setTimeout(resolve, CELEBRATION_MS));
      close();
    }
  } finally {
    saving.value = false;
    celebrating.value = false;
  }
}
</script>

<style>
.loot-offer-dialog-content {
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}

@media (max-width: 600px) {
  .loot-offer-dialog-content {
    margin: 8px !important;
    max-width: calc(100vw - 16px) !important;
  }
}
</style>

<style scoped>
.lo-scroll {
  --glow: 176, 120, 20;
  --ink: #2a1405;
  position: relative;
  max-height: 92vh;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 5rem 2.2rem 1.8rem;
  border: 5px solid #5a3410;
  border-radius: 10px;
  background:
    radial-gradient(ellipse at 50% 20%, rgba(255, 244, 205, 0.9), transparent 65%),
    linear-gradient(180deg, #f3dfaa, #e0c17a 70%, #cfa85c);
  color: var(--ink);
  font-family: 'IM Fell English', Georgia, serif;
  box-shadow:
    0 0 0 2px #d9a93a,
    0 0 0 6px #3b1f08,
    0 0 40px rgba(var(--glow), 0.75),
    0 18px 50px rgba(0, 0, 0, 0.7),
    inset 0 0 0 3px rgba(90, 52, 16, 0.35),
    inset 0 0 60px rgba(120, 70, 10, 0.45);
  animation: lo-pop 0.5s cubic-bezier(0.2, 1.3, 0.4, 1) both;
  scrollbar-width: thin;
  scrollbar-color: #8a5a1c transparent;
}

.lo-scroll.is-incomum {
  --glow: 60, 150, 70;
}
.lo-scroll.is-raro {
  --glow: 50, 110, 200;
}
.lo-scroll.is-epico {
  --glow: 140, 70, 200;
}
.lo-scroll.is-lendario {
  --glow: 235, 120, 20;
}

.lo-scroll::-webkit-scrollbar {
  width: 8px;
}
.lo-scroll::-webkit-scrollbar-thumb {
  background: #8a5a1c;
  border-radius: 4px;
}

/* floreios nos cantos, como num manuscrito */
.lo-corner {
  position: absolute;
  font-size: 1.5rem;
  line-height: 1;
  color: #8a5a1c;
  pointer-events: none;
}
.lo-corner--tl {
  top: 0.4rem;
  left: 0.6rem;
}
.lo-corner--tr {
  top: 0.4rem;
  right: 0.6rem;
  transform: scaleX(-1);
}
.lo-corner--bl {
  bottom: 0.4rem;
  left: 0.6rem;
  transform: scaleY(-1);
}
.lo-corner--br {
  bottom: 0.4rem;
  right: 0.6rem;
  transform: scale(-1);
}

.lo-close {
  position: absolute;
  top: 0.7rem;
  right: 2.2rem;
  z-index: 5;
  width: 1.9rem;
  height: 1.9rem;
  border: 2px solid #5a1208;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #d8402a, #8e1408);
  color: #fff3d6;
  font-size: 1.2rem;
  line-height: 1;
  cursor: pointer;
}

/* fita vermelha com as pontas em "V", pendurada no topo */
.lo-ribbon {
  position: absolute;
  top: 0.9rem;
  left: 50%;
  z-index: 4;
  min-width: 15rem;
  white-space: nowrap;
  padding: 0.45rem 2.4rem;
  transform: translateX(-50%);
  background: linear-gradient(180deg, #b3281a, #7c1208);
  clip-path: polygon(0 0, 100% 0, calc(100% - 1.2rem) 50%, 100% 100%, 0 100%, 1.2rem 50%);
  text-align: center;
  filter: drop-shadow(0 3px 2px rgba(0, 0, 0, 0.5));
  animation: lo-drop 0.6s 0.15s cubic-bezier(0.2, 1.2, 0.4, 1) both;
}
.lo-ribbon span {
  font-family: 'IM Fell English SC', Georgia, serif;
  font-size: clamp(0.9rem, 3.6vw, 1.15rem);
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #ffe9a8;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.6);
}

.lo-reveal,
.lo-form {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

/* medalhão com o tomo, no centro de feixes de luz */
.lo-medal {
  position: relative;
  display: grid;
  place-items: center;
  width: 190px;
  height: 190px;
  margin-bottom: 0.4rem;
}
.lo-rays {
  position: absolute;
  inset: -50px;
  background: repeating-conic-gradient(
    from 0deg,
    rgba(var(--glow), 0.4) 0deg 8deg,
    transparent 8deg 24deg
  );
  mask-image: radial-gradient(circle, #000 25%, transparent 70%);
  -webkit-mask-image: radial-gradient(circle, #000 25%, transparent 70%);
  animation: lo-spin 36s linear infinite;
}
.lo-ring {
  position: relative;
  display: grid;
  place-items: center;
  width: 128px;
  height: 128px;
  border-radius: 50%;
  background: conic-gradient(#fff0b0, #c58a1c, #fff0b0, #8a5a1c, #fff0b0);
  box-shadow:
    0 0 24px rgba(var(--glow), 0.9),
    0 4px 10px rgba(0, 0, 0, 0.5);
  animation: lo-float 3s ease-in-out infinite;
}
.lo-ring-inner {
  display: grid;
  place-items: center;
  width: 104px;
  height: 104px;
  border-radius: 50%;
  border: 3px solid #5a3410;
  background: radial-gradient(circle at 35% 30%, rgb(var(--glow)), #2d1606 95%);
}
.lo-tome {
  width: 62px;
  height: 62px;
  fill: #fff0c4;
  stroke: #3b1f08;
  stroke-width: 2;
  stroke-linejoin: round;
  filter: drop-shadow(0 0 6px rgba(255, 230, 150, 0.9));
}
.lo-tome-spine {
  fill: none;
}
.lo-tome-spark {
  fill: #ffe27a;
  stroke: none;
}

.lo-found {
  margin: 0;
  font-family: 'IM Fell English SC', Georgia, serif;
  font-size: 1rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  color: #6b3d10;
}
.lo-relic {
  margin: 0.2rem 0 0.5rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: clamp(1.5rem, 5vw, 2.2rem);
  line-height: 1.1;
  color: #2a1405;
  text-shadow:
    0 1px 0 #fff3cd,
    0 0 16px rgba(var(--glow), 0.6);
}

.lo-rarity {
  margin: 0 0 0.7rem;
  padding: 0.15rem 1.2rem;
  border: 2px solid rgb(var(--glow));
  border-radius: 999px;
  background: rgba(var(--glow), 0.15);
  font-family: 'IM Fell English SC', Georgia, serif;
  font-size: 1.1rem;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: rgb(var(--glow));
  filter: brightness(0.8) saturate(1.4);
}
.lo-rarity--small {
  font-size: 0.85rem;
}

.lo-intro {
  margin: 0 0 1.1rem;
  font-size: 1.1rem;
  font-style: italic;
  color: #4a2a0c;
}

.lo-form-title {
  margin: 0;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.6rem;
  color: #2a1405;
}

.lo-field {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.2rem;
  width: 100%;
  margin-bottom: 0.65rem;
  text-align: left;
  font-size: 1.05rem;
}
.lo-field input,
.lo-field textarea {
  padding: 0.4rem 0.6rem;
  border: 2px solid rgba(90, 52, 16, 0.65);
  border-radius: 5px;
  background: rgba(255, 249, 228, 0.9);
  color: var(--ink);
  font: inherit;
  font-size: 1.05rem;
  resize: vertical;
}
.lo-field input:focus,
.lo-field textarea:focus {
  outline: none;
  border-color: rgb(var(--glow));
  box-shadow: 0 0 8px rgba(var(--glow), 0.7);
}

.lo-footer {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.8rem;
  width: 100%;
  margin-top: 0.3rem;
}
.lo-btn {
  min-height: 2.6rem;
  padding: 0.35rem 1.2rem;
  border: 2px solid #5a3410;
  border-radius: 6px;
  background: rgba(255, 244, 205, 0.5);
  color: var(--ink);
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
  cursor: pointer;
}
.lo-link {
  margin-top: 0.8rem;
  border: none;
  background: none;
  color: #6b3d10;
  font: inherit;
  font-size: 0.95rem;
  font-style: italic;
  text-decoration: underline;
  cursor: pointer;
}

.lo-item {
  width: 78%;
  height: 78%;
  object-fit: contain;
  filter: drop-shadow(0 0 8px rgba(255, 240, 170, 0.9));
}

.lo-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
.lo-btn--main {
  border-color: #3b1f08;
  color: #fff3d6;
  background: linear-gradient(180deg, #a8321f, #6e0f06);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.3),
    0 0 14px rgba(var(--glow), 0.6);
}

@keyframes lo-pop {
  from {
    opacity: 0;
    transform: scale(0.8) translateY(20px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes lo-drop {
  from {
    opacity: 0;
    transform: translate(-50%, -30px);
  }
  to {
    opacity: 1;
    transform: translate(-50%, 0);
  }
}
@keyframes lo-spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes lo-float {
  50% {
    transform: translateY(-6px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .lo-scroll,
  .lo-rays,
  .lo-ring,
  .lo-ribbon {
    animation: none;
  }
}

/* brilho pulsando na moldura */
.lo-scroll {
  animation:
    lo-pop 0.5s cubic-bezier(0.2, 1.3, 0.4, 1) both,
    lo-aura 2.6s ease-in-out 0.5s infinite;
}

/* clarão ao revelar */
.lo-flash {
  position: absolute;
  inset: -4rem -2.2rem;
  background: radial-gradient(circle at 50% 28%, #fff8d8, rgba(255, 220, 120, 0.6) 30%, transparent 65%);
  opacity: 0;
  pointer-events: none;
  animation: lo-flash 1.1s ease-out 0.1s both;
}

/* faíscas subindo */
.lo-sparks {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.lo-sparks i {
  position: absolute;
  bottom: 0;
  left: var(--sx);
  font-style: normal;
  font-size: var(--ss);
  color: #ffd75e;
  text-shadow: 0 0 8px #ffb52e;
  opacity: 0;
  animation: lo-rise var(--sd) ease-in var(--sdelay) infinite;
}

/* medalhão: entra girando e ganha um reflexo que passa */
.lo-ring {
  animation:
    lo-spin-in 0.9s cubic-bezier(0.2, 1.1, 0.3, 1) 0.2s both,
    lo-float 3s ease-in-out 1.1s infinite;
}
.lo-ring::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: linear-gradient(115deg, transparent 38%, rgba(255, 255, 255, 0.85) 50%, transparent 62%);
  background-size: 250% 100%;
  animation: lo-glint 2.8s ease-in-out 1.2s infinite;
  mix-blend-mode: overlay;
}
.lo-tome {
  animation: lo-tome-glow 2s ease-in-out infinite;
}

/* fita com reflexo */
.lo-ribbon::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(105deg, transparent 40%, rgba(255, 235, 170, 0.55) 50%, transparent 60%);
  background-size: 250% 100%;
  animation: lo-glint 3.4s ease-in-out 1.4s infinite;
}

/* nome da relíquia com brilho dourado que corre */
.lo-relic {
  background: linear-gradient(100deg, #2a1405 30%, #b8761a 45%, #fff3b0 50%, #b8761a 55%, #2a1405 70%);
  background-size: 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  text-shadow: none;
  animation: lo-glint 3.2s ease-in-out 1s infinite;
}

/* textos entram em sequência */
.lo-found,
.lo-relic,
.lo-rarity,
.lo-intro,
.lo-reveal .lo-footer {
  opacity: 0;
  animation-fill-mode: both;
}
.lo-found {
  animation: lo-fade-up 0.5s ease-out 0.7s both;
}
.lo-rarity {
  animation: lo-fade-up 0.5s ease-out 1.05s both;
}
.lo-intro {
  animation: lo-fade-up 0.5s ease-out 1.25s both;
}
.lo-reveal .lo-footer {
  animation: lo-fade-up 0.5s ease-out 1.45s both;
}
.lo-btn--main {
  animation: lo-btn-pulse 1.8s ease-in-out infinite;
}
.lo-form > * {
  animation: lo-fade-up 0.35s ease-out both;
}

@keyframes lo-aura {
  50% {
    box-shadow:
      0 0 0 2px #f0c24a,
      0 0 0 6px #3b1f08,
      0 0 72px rgba(var(--glow), 1),
      0 18px 50px rgba(0, 0, 0, 0.7),
      inset 0 0 0 3px rgba(90, 52, 16, 0.35),
      inset 0 0 60px rgba(120, 70, 10, 0.45);
  }
}
@keyframes lo-flash {
  0% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
@keyframes lo-rise {
  0% {
    opacity: 0;
    transform: translateY(0) rotate(0deg) scale(0.6);
  }
  20% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateY(-26rem) rotate(200deg) scale(1.1);
  }
}
@keyframes lo-spin-in {
  from {
    opacity: 0;
    transform: scale(0.1) rotate(-300deg);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes lo-glint {
  from {
    background-position: 130% 0;
  }
  60%,
  to {
    background-position: -30% 0;
  }
}
@keyframes lo-tome-glow {
  50% {
    filter: drop-shadow(0 0 14px rgba(255, 240, 170, 1));
  }
}
@keyframes lo-fade-up {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes lo-btn-pulse {
  50% {
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.3),
      0 0 26px rgba(var(--glow), 1);
    transform: scale(1.04);
  }
}

@media (prefers-reduced-motion: reduce) {
  .lo-scroll,
  .lo-ring,
  .lo-ring::after,
  .lo-ribbon::after,
  .lo-relic,
  .lo-tome,
  .lo-sparks i,
  .lo-flash,
  .lo-btn--main,
  .lo-found,
  .lo-rarity,
  .lo-intro,
  .lo-reveal .lo-footer,
  .lo-form > * {
    animation: none;
    opacity: 1;
  }
  .lo-sparks,
  .lo-flash {
    display: none;
  }
}
</style>
