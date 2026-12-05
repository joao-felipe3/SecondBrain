<template>
  <!--
    Biblioteca de loot (item 17): o tesouro da guilda. Abre como o interior do baú: veludo escuro, a luz do ouro
    descendo do alto e cada loot como um item de RPG, com raridade, emblema, a nota como texto de lore e os passos.
    Buscar, filtrar por etiqueta e "usar" (cria uma tarefa nova a partir do pacote).
  -->
  <v-dialog
    :model-value="modelValue"
    max-width="1000"
    content-class="loot-library-dialog-content"
    scrim="rgba(6, 2, 2, 0.72)"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="modelValue" class="ll-vault" role="dialog" aria-label="Biblioteca de loot">
      <!-- luz, raios e poeira: só enfeite -->
      <div class="ll-light" aria-hidden="true">
        <div class="ll-rays" />
        <span v-for="(d, i) in DUST" :key="i" class="ll-dust" :style="d" />
      </div>
      <div class="ll-flash" aria-hidden="true" />
      <svg
        v-for="corner in CORNERS"
        :key="corner"
        class="ll-corner"
        :class="`ll-corner--${corner}`"
        viewBox="0 0 64 64"
        aria-hidden="true"
      >
        <path
          d="M4 60 V14 Q4 4 14 4 H60"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
        />
        <path
          d="M11 52 V20 Q11 11 20 11 H52"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          opacity="0.7"
        />
        <path d="M14 14 l7 -3 l3 7 l-7 3 z" fill="currentColor" />
        <circle cx="4" cy="60" r="3" fill="currentColor" />
        <circle cx="60" cy="4" r="3" fill="currentColor" />
      </svg>

      <button type="button" class="ll-close" aria-label="Fechar" @click="close">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M6 6 L18 18 M18 6 L6 18"
            stroke="currentColor"
            stroke-width="2.6"
            stroke-linecap="round"
          />
        </svg>
      </button>

      <header class="ll-header">
        <p class="ll-kicker">Tesouro da guilda</p>
        <h2 class="ll-title">Biblioteca de loot</h2>
        <svg class="ll-divider" viewBox="0 0 320 20" aria-hidden="true">
          <path d="M4 10 H128" stroke="currentColor" stroke-width="1.5" />
          <path d="M192 10 H316" stroke="currentColor" stroke-width="1.5" />
          <path d="M136 10 l12 -7 l12 7 l-12 7 z" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M152 10 l8 -5 l8 5 l-8 5 z" fill="currentColor" />
          <path d="M168 10 l12 -7 l12 7 l-12 7 z" fill="none" stroke="currentColor" stroke-width="1.5" />
          <circle cx="4" cy="10" r="2.5" fill="currentColor" />
          <circle cx="316" cy="10" r="2.5" fill="currentColor" />
        </svg>
        <p class="ll-subtitle">o que você já aprendeu</p>
        <div v-if="items.length" class="ll-stats">
          <span
            ><b>{{ items.length }}</b> {{ items.length === 1 ? 'tesouro' : 'tesouros' }}</span
          >
          <span class="ll-stats-dot" aria-hidden="true">◆</span>
          <span
            ><b>{{ stepsTotal }}</b> {{ stepsTotal === 1 ? 'passo guardado' : 'passos guardados' }}</span
          >
          <span class="ll-stats-dot" aria-hidden="true">◆</span>
          <span
            ><b>{{ tags.length }}</b> {{ tags.length === 1 ? 'etiqueta' : 'etiquetas' }}</span
          >
        </div>
      </header>

      <div class="ll-toolbar">
        <div class="ll-search">
          <label class="ll-field">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2" />
              <path
                d="M15.5 15.5 L21 21"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
              />
            </svg>
            <input
              v-model="query"
              type="search"
              placeholder="Buscar no título, na nota, nos passos…"
              aria-label="Buscar loot"
              @keydown.enter.prevent="load"
            />
          </label>
          <button type="button" class="ll-btn ll-btn--gold" @click="load">Buscar</button>
        </div>
        <div v-if="tags.length" class="ll-tags" role="group" aria-label="Etiquetas">
          <button
            v-for="t in tags"
            :key="t.tag"
            type="button"
            class="ll-tag"
            :class="{ 'is-on': tag === t.tag }"
            :style="{ '--gem': gemHue(t.tag) }"
            :aria-pressed="tag === t.tag"
            @click="toggleTag(t.tag)"
          >
            <i class="ll-gem" aria-hidden="true" />#{{ t.tag }} <small>{{ t.count }}</small>
          </button>
        </div>
      </div>

      <div class="ll-body">
        <p v-if="loading && !items.length" class="ll-loading">
          <i class="ll-gem ll-gem--spin" aria-hidden="true" />Abrindo o baú…
        </p>

        <p v-else-if="!items.length && (query || tag)" class="ll-none">
          Nada encontrado com essa busca. O baú guarda outras coisas.
        </p>

        <div v-else-if="!items.length" class="ll-empty">
          <svg class="ll-empty-chest" viewBox="0 0 200 170" aria-hidden="true">
            <defs>
              <radialGradient id="ll-empty-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#ffe2a0" stop-opacity="0.75" />
                <stop offset="45%" stop-color="#ffb84d" stop-opacity="0.25" />
                <stop offset="100%" stop-color="#ffb84d" stop-opacity="0" />
              </radialGradient>
            </defs>
            <!-- a luz fraca que ainda sobe do fundo vazio -->
            <ellipse class="ll-empty-rays" cx="100" cy="76" rx="90" ry="74" fill="url(#ll-empty-glow)" />
            <!-- tampa aberta, vista por dentro -->
            <path
              d="M38 76 L50 24 Q100 2 150 24 L162 76 Z"
              fill="#6e3322"
              stroke="#2a0c06"
              stroke-width="4"
            />
            <path d="M50 72 L59 32 Q100 15 141 32 L150 72 Z" fill="#2b0f0d" />
            <path d="M44 76 L56 24" stroke="#c98a3a" stroke-width="7" />
            <path d="M156 76 L144 24" stroke="#c98a3a" stroke-width="7" />
            <!-- boca vazia e corpo -->
            <rect x="40" y="70" width="120" height="14" rx="3" fill="#140505" />
            <rect
              x="32"
              y="78"
              width="136"
              height="72"
              rx="4"
              fill="#7c3a24"
              stroke="#2a0c06"
              stroke-width="4"
            />
            <path d="M44 104 H156 M44 124 H156" stroke="#3a140b" stroke-width="2.5" />
            <rect
              x="28"
              y="74"
              width="144"
              height="13"
              rx="2"
              fill="#c98a3a"
              stroke="#2a0c06"
              stroke-width="3.5"
            />
            <rect
              x="28"
              y="138"
              width="144"
              height="13"
              rx="2"
              fill="#c98a3a"
              stroke="#2a0c06"
              stroke-width="3.5"
            />
            <rect
              x="28"
              y="74"
              width="16"
              height="77"
              rx="2"
              fill="#c98a3a"
              stroke="#2a0c06"
              stroke-width="3.5"
            />
            <rect
              x="156"
              y="74"
              width="16"
              height="77"
              rx="2"
              fill="#c98a3a"
              stroke="#2a0c06"
              stroke-width="3.5"
            />
            <path
              d="M90 86 H110 V102 Q110 110 100 110 Q90 110 90 102 Z"
              fill="#e0a64a"
              stroke="#2a0c06"
              stroke-width="3"
            />
            <rect x="98" y="91" width="4" height="11" rx="2" fill="#2a0c06" />
          </svg>
          <h3 class="ll-empty-title">O baú está vazio</h3>
          <p class="ll-empty-text">
            Ao concluir uma missão difícil, a guilda oferece guardar o que ela ensinou.
          </p>
          <ul class="ll-ways">
            <li>
              <span class="ll-way-mark" aria-hidden="true">★★★</span>
              Concluir uma tarefa de dificuldade {{ LOOT_MIN_DIFFICULTY }} ou mais
            </li>
            <li>
              <span class="ll-way-mark" aria-hidden="true">⚑</span>
              Concluir uma tarefa de marco de um projeto
            </li>
          </ul>
        </div>

        <ul v-else class="ll-list">
          <li
            v-for="(loot, i) in items"
            :key="loot._id"
            class="ll-item"
            :class="`is-${rarityOf(loot).key}`"
            :style="{ '--i': Math.min(i, 12) }"
          >
            <div class="ll-item-head">
              <div class="ll-emblem" aria-hidden="true">
                <svg v-if="emblemOf(loot) === 'scroll'" viewBox="0 0 48 48">
                  <rect
                    x="12"
                    y="9"
                    width="24"
                    height="30"
                    rx="1.5"
                    fill="#efd9a8"
                    stroke="#3a1a08"
                    stroke-width="2.2"
                  />
                  <path d="M17 17 H31 M17 22 H31 M17 27 H27" stroke="#8a5a2a" stroke-width="1.8" />
                  <rect
                    x="9"
                    y="5"
                    width="30"
                    height="7"
                    rx="3.5"
                    fill="#c99a5a"
                    stroke="#3a1a08"
                    stroke-width="2.2"
                  />
                  <rect
                    x="9"
                    y="36"
                    width="30"
                    height="7"
                    rx="3.5"
                    fill="#c99a5a"
                    stroke="#3a1a08"
                    stroke-width="2.2"
                  />
                  <circle
                    cx="33"
                    cy="33"
                    r="4"
                    fill="currentColor"
                    stroke="#3a1a08"
                    stroke-width="1.8"
                  />
                </svg>
                <svg v-else-if="emblemOf(loot) === 'tome'" viewBox="0 0 48 48">
                  <rect
                    x="10"
                    y="6"
                    width="28"
                    height="36"
                    rx="3"
                    fill="#6e2620"
                    stroke="#2a0c06"
                    stroke-width="2.2"
                  />
                  <path d="M14 6 V42" stroke="#3a120d" stroke-width="2" />
                  <rect x="31" y="9" width="5" height="30" fill="#efd9a8" />
                  <path
                    d="M10 10 l5 -4 M38 10 l-5 -4 M10 38 l5 4 M38 38 l-5 4"
                    stroke="#e0a64a"
                    stroke-width="2.4"
                  />
                  <path
                    d="M24 16 l6 8 l-6 8 l-6 -8 z"
                    fill="currentColor"
                    stroke="#2a0c06"
                    stroke-width="1.8"
                  />
                </svg>
                <svg v-else viewBox="0 0 48 48">
                  <path
                    d="M14 10 H34 L42 20 L24 42 L6 20 Z"
                    fill="currentColor"
                    stroke="#1d0a06"
                    stroke-width="2.2"
                  />
                  <path
                    d="M6 20 H42 M14 10 L19 20 L24 42 L29 20 L34 10 M19 20 L24 10 L29 20"
                    fill="none"
                    stroke="rgba(255,255,255,0.45)"
                    stroke-width="1.4"
                  />
                  <path d="M14 13 L17 18" stroke="#fff" stroke-width="2" stroke-linecap="round" />
                </svg>
              </div>
              <div class="ll-id">
                <h3 class="ll-name">{{ loot.title }}</h3>
                <p class="ll-rarity">{{ rarityOf(loot).label }} · conhecimento</p>
                <p v-if="loot.sourceTaskName" class="ll-source">De: {{ loot.sourceTaskName }}</p>
              </div>
            </div>

            <p v-if="loot.note" class="ll-note">“{{ loot.note }}”</p>

            <ol v-if="loot.steps.length" class="ll-steps">
              <li v-for="(step, s) in shownSteps(loot)" :key="s">
                <span class="ll-step-n" aria-hidden="true">{{ s + 1 }}</span
                >{{ step }}
              </li>
            </ol>
            <button
              v-if="loot.steps.length > STEPS_PREVIEW"
              type="button"
              class="ll-more"
              @click="toggleSteps(loot._id)"
            >
              {{ expanded.has(loot._id) ? 'Mostrar menos' : `Ver os ${loot.steps.length} passos` }}
            </button>

            <div v-if="loot.tags.length" class="ll-item-tags">
              <span v-for="t in loot.tags" :key="t" :style="{ '--gem': gemHue(t) }">
                <i class="ll-gem" aria-hidden="true" />#{{ t }}
              </span>
            </div>

            <div class="ll-actions">
              <button
                type="button"
                class="ll-btn ll-btn--gold ll-btn--main"
                :disabled="busyId === loot._id"
                @click="use(loot)"
              >
                Usar numa tarefa nova
              </button>
              <button
                type="button"
                class="ll-btn ll-btn--danger"
                :aria-label="`Apagar ${loot.title}`"
                @click="removeLoot(loot)"
              >
                Apagar
              </button>
            </div>
          </li>
        </ul>
      </div>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { LOOT_MIN_DIFFICULTY, lootEmblem, lootRarity, useLoot, type Loot } from '~/composables/useLoot';
import { useTaskStore } from '~/stores/task';
import { notify } from '~/composables/ui/useNotice';
import { askConfirm } from '~/composables/ui/useConfirm';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

/** passos à vista antes do "ver todos" */
const STEPS_PREVIEW = 4;
const CORNERS = ['tl', 'tr', 'bl', 'br'] as const;

/** poeira dourada flutuando na luz do baú: posições fixas (a mesma em toda abertura) */
const DUST = Array.from({ length: 16 }, (_, i) => {
  const r = (n: number) => {
    const x = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    left: `${8 + r(1) * 84}%`,
    top: `${4 + r(2) * 46}%`,
    '--size': `${2 + r(3) * 3}px`,
    '--drift': `${(r(4) - 0.5) * 60}px`,
    animationDuration: `${7 + r(5) * 8}s`,
    animationDelay: `${-r(6) * 12}s`,
  };
});

const { fetchLoot, fetchTags, deleteLoot } = useLoot();
const items = ref<Loot[]>([]);
const tags = ref<Array<{ tag: string; count: number }>>([]);
const query = ref('');
const tag = ref('');
const loading = ref(false);
const busyId = ref<string | null>(null);
const expanded = reactive(new Set<string>());

const stepsTotal = computed(() => items.value.reduce((sum, l) => sum + l.steps.length, 0));
const rarityOf = (loot: Loot) => lootRarity(loot);
const emblemOf = (loot: Loot) => lootEmblem(loot);
const shownSteps = (loot: Loot) =>
  expanded.has(loot._id) ? loot.steps : loot.steps.slice(0, STEPS_PREVIEW);

/** cada etiqueta tem a sua gema, sempre da mesma cor */
function gemHue(text: string): string {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return String(h);
}

function toggleSteps(id: string) {
  if (expanded.has(id)) expanded.delete(id);
  else expanded.add(id);
}

const close = () => emit('update:modelValue', false);

async function load() {
  loading.value = true;
  try {
    const [list, allTags] = await Promise.all([
      fetchLoot({ q: query.value, tag: tag.value }),
      fetchTags(),
    ]);
    items.value = list;
    tags.value = allTags;
  } finally {
    loading.value = false;
  }
}

function toggleTag(value: string) {
  tag.value = tag.value === value ? '' : value;
  void load();
}

/** "Usar": cria uma tarefa nova com o título, a nota e os passos do loot. */
async function use(loot: Loot) {
  busyId.value = loot._id;
  try {
    const created = await useTaskStore().createTask({
      name: loot.title,
      description: loot.note || undefined,
      checklist: loot.steps.map((item, order) => ({ item, completed: false, order })),
      ...(loot.projectId ? { project: loot.projectId } : {}),
    } as never);
    if (created) notify(`Tarefa criada a partir do loot: ${loot.title}`, 'success');
    else notify('Não foi possível criar a tarefa agora.', 'error');
  } finally {
    busyId.value = null;
  }
}

async function removeLoot(loot: Loot) {
  const ok = await askConfirm({
    title: 'Apagar loot',
    message: `Apagar "${loot.title}"? O modelo de tarefa criado junto continua nos modelos.`,
    confirmText: 'Apagar',
    danger: true,
  });
  if (ok && (await deleteLoot(loot._id))) {
    items.value = items.value.filter((l) => l._id !== loot._id);
    tags.value = await fetchTags();
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) void load();
  },
  { immediate: true },
);
</script>

<style>
.loot-library-dialog-content {
  height: min(90vh, 900px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}

@media (max-width: 600px) {
  .loot-library-dialog-content {
    margin: 8px !important;
    max-width: calc(100vw - 16px) !important;
    height: calc(100dvh - 16px);
  }
}
</style>

<style scoped>
/* ---------- o cofre: veludo, moldura de madeira e latão, a luz do ouro descendo do alto ---------- */
.ll-vault {
  --gold-hi: #fff3c8;
  --gold: #f2c25e;
  --gold-lo: #a8681f;
  --ink: #f3e4c4;
  --ink-soft: rgba(243, 228, 196, 0.72);
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 1.6rem 1.8rem 1.2rem;
  overflow: hidden;
  border-radius: 16px;
  color: var(--ink);
  font-family: 'IM Fell English', Georgia, serif;
  background:
    radial-gradient(70% 38% at 50% 0%, rgba(255, 196, 104, 0.34), transparent 70%),
    repeating-linear-gradient(115deg, rgba(255, 255, 255, 0.012) 0 2px, transparent 2px 5px),
    radial-gradient(140% 100% at 50% 0%, #4d1621 0%, #2c0b13 45%, #14050a 100%);
  box-shadow:
    0 0 0 2px #24100a,
    0 0 0 6px #8c5b22,
    0 0 0 7px #f0c46a,
    0 0 0 10px #3a1c0c,
    0 0 0 11px rgba(240, 196, 106, 0.45),
    0 30px 90px rgba(0, 0, 0, 0.75),
    0 0 120px rgba(255, 170, 60, 0.18),
    inset 0 0 0 1px rgba(255, 214, 140, 0.32),
    inset 0 0 70px rgba(0, 0, 0, 0.65);
  animation: llRise 0.55s cubic-bezier(0.2, 0.9, 0.3, 1.15) both;
}

@keyframes llRise {
  from {
    opacity: 0;
    transform: translateY(26px) scale(0.94);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

/* o clarão do ouro na abertura */
.ll-flash {
  position: absolute;
  inset: 0;
  z-index: 3;
  pointer-events: none;
  background: radial-gradient(
    60% 50% at 50% 12%,
    rgba(255, 236, 180, 0.95),
    rgba(255, 190, 90, 0.4) 45%,
    transparent 75%
  );
  mix-blend-mode: screen;
  animation: llFlash 0.9s ease-out both;
}

@keyframes llFlash {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}

.ll-light {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.ll-rays {
  position: absolute;
  top: -55%;
  left: 50%;
  width: 150%;
  aspect-ratio: 1;
  translate: -50% 0;
  background: repeating-conic-gradient(
    from 0deg,
    rgba(255, 214, 140, 0.13) 0deg 5deg,
    transparent 5deg 17deg
  );
  -webkit-mask-image: radial-gradient(closest-side, #000 0%, rgba(0, 0, 0, 0.5) 35%, transparent 62%);
  mask-image: radial-gradient(closest-side, #000 0%, rgba(0, 0, 0, 0.5) 35%, transparent 62%);
  mix-blend-mode: screen;
  animation: llSpin 90s linear infinite;
}

@keyframes llSpin {
  to {
    rotate: 360deg;
  }
}

.ll-dust {
  position: absolute;
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
  background: #ffe2a0;
  box-shadow: 0 0 6px 1px rgba(255, 200, 110, 0.7);
  opacity: 0;
  animation-name: llDust;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}

@keyframes llDust {
  0% {
    opacity: 0;
    transform: translate(0, 0);
  }
  20%,
  70% {
    opacity: 0.85;
  }
  100% {
    opacity: 0;
    transform: translate(var(--drift), 70px);
  }
}

.ll-corner {
  position: absolute;
  z-index: 2;
  width: 58px;
  height: 58px;
  color: var(--gold);
  filter: drop-shadow(0 0 4px rgba(255, 190, 90, 0.5));
  pointer-events: none;
}

.ll-corner--tl {
  top: 8px;
  left: 8px;
}

.ll-corner--tr {
  top: 8px;
  right: 8px;
  transform: scaleX(-1);
}

.ll-corner--bl {
  bottom: 8px;
  left: 8px;
  transform: scaleY(-1);
}

.ll-corner--br {
  right: 8px;
  bottom: 8px;
  transform: scale(-1);
}

.ll-close {
  position: absolute;
  top: 18px;
  right: 18px;
  z-index: 4;
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  border: 2px solid #f0c46a;
  border-radius: 50%;
  color: #fff1cf;
  background: radial-gradient(circle at 35% 30%, #c0392b, #6e140f 70%);
  box-shadow:
    0 0 0 2px #3a1006,
    0 4px 10px rgba(0, 0, 0, 0.5);
  cursor: pointer;
  transition: transform 0.15s ease;
}

.ll-close svg {
  width: 18px;
  height: 18px;
}

.ll-close:hover {
  transform: rotate(90deg) scale(1.06);
}

.ll-close:focus-visible,
.ll-btn:focus-visible,
.ll-tag:focus-visible,
.ll-more:focus-visible {
  outline: 2px dashed var(--gold);
  outline-offset: 3px;
}

/* ---------- cabeçalho ---------- */
.ll-header {
  position: relative;
  z-index: 1;
  text-align: center;
}

.ll-kicker {
  margin: 0;
  color: var(--gold);
  font-family: 'IM Fell English SC', 'IM Fell English', serif;
  font-size: 0.95rem;
  letter-spacing: 0.32em;
  opacity: 0.85;
}

.ll-title {
  margin: 0.1rem 0 0;
  font-family: 'IM Fell English SC', 'IM Fell English', serif;
  font-size: clamp(2rem, 4.2vw, 3.1rem);
  font-weight: 400;
  line-height: 1.05;
  letter-spacing: 0.02em;
  color: transparent;
  background: linear-gradient(
    100deg,
    #b8752a 0%,
    #f6cf74 22%,
    #fff6d8 32%,
    #f6cf74 42%,
    #c88834 70%,
    #f6cf74 100%
  );
  background-size: 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  filter: drop-shadow(0 2px 0 rgba(30, 8, 4, 0.9)) drop-shadow(0 0 16px rgba(255, 186, 84, 0.45));
  animation: llShine 6s ease-in-out infinite;
}

@keyframes llShine {
  0%,
  100% {
    background-position: 100% 0;
  }
  50% {
    background-position: 0% 0;
  }
}

.ll-divider {
  display: block;
  width: min(320px, 70%);
  margin: 0.35rem auto 0.1rem;
  color: var(--gold);
  filter: drop-shadow(0 0 4px rgba(255, 190, 90, 0.5));
}

.ll-subtitle {
  margin: 0;
  color: var(--ink-soft);
  font-style: italic;
  font-size: 1.05rem;
}

.ll-stats {
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 0.35rem 0.7rem;
  margin-top: 0.7rem;
  padding: 0.3rem 1.1rem;
  border: 1px solid rgba(240, 196, 106, 0.35);
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.28);
  color: var(--ink-soft);
  font-size: 0.95rem;
}

.ll-stats b {
  color: var(--gold-hi);
  font-family: 'Tome Digits', 'IM Fell English', serif;
  font-size: 1.1rem;
  font-weight: 400;
}

.ll-stats-dot {
  color: var(--gold);
  font-size: 0.55rem;
}

/* ---------- busca e etiquetas ---------- */
.ll-toolbar {
  position: relative;
  z-index: 1;
  margin: 1.1rem 0 0.8rem;
}

.ll-search {
  display: flex;
  gap: 0.6rem;
}

.ll-field {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
}

.ll-field svg {
  position: absolute;
  left: 0.8rem;
  width: 18px;
  height: 18px;
  color: var(--gold);
  pointer-events: none;
}

.ll-field input {
  flex: 1;
  min-height: 2.6rem;
  padding: 0.35rem 0.8rem 0.35rem 2.5rem;
  border: 1px solid rgba(240, 196, 106, 0.5);
  border-radius: 8px;
  outline: none;
  color: var(--ink);
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.45), rgba(20, 6, 8, 0.3));
  box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.5);
  font: inherit;
  font-size: 1.05rem;
  transition:
    border-color 0.2s,
    box-shadow 0.2s;
}

.ll-field input::placeholder {
  color: rgba(243, 228, 196, 0.42);
  font-style: italic;
}

.ll-field input:focus {
  border-color: var(--gold);
  box-shadow:
    inset 0 2px 6px rgba(0, 0, 0, 0.5),
    0 0 0 3px rgba(240, 196, 106, 0.18),
    0 0 18px rgba(255, 190, 90, 0.25);
}

.ll-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.7rem;
}

.ll-tag {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.2rem 0.75rem 0.2rem 0.5rem;
  border: 1px solid rgba(240, 196, 106, 0.32);
  border-radius: 999px;
  color: var(--ink);
  background: rgba(0, 0, 0, 0.3);
  font: inherit;
  font-size: 0.92rem;
  cursor: pointer;
  transition:
    transform 0.15s,
    border-color 0.15s,
    background 0.15s;
}

.ll-tag small {
  color: var(--ink-soft);
  font-family: 'Tome Digits', 'IM Fell English', serif;
}

.ll-tag:hover {
  transform: translateY(-1px);
  border-color: hsl(var(--gem), 70%, 62%);
}

.ll-tag.is-on {
  border-color: hsl(var(--gem), 75%, 65%);
  background: hsla(var(--gem), 60%, 35%, 0.45);
  box-shadow: 0 0 12px hsla(var(--gem), 80%, 60%, 0.35);
}

/* a gema de cada etiqueta: um losango facetado na cor dela */
.ll-gem {
  display: inline-block;
  width: 0.62rem;
  height: 0.62rem;
  flex: none;
  rotate: 45deg;
  border: 1px solid rgba(0, 0, 0, 0.55);
  background: linear-gradient(
    135deg,
    hsl(var(--gem, 42), 90%, 82%) 0%,
    hsl(var(--gem, 42), 75%, 55%) 45%,
    hsl(var(--gem, 42), 70%, 32%) 100%
  );
  box-shadow: 0 0 6px hsla(var(--gem, 42), 90%, 60%, 0.55);
}

.ll-gem--spin {
  margin-right: 0.6rem;
  animation: llGemSpin 1.2s ease-in-out infinite;
}

@keyframes llGemSpin {
  50% {
    rotate: 225deg;
    scale: 1.3;
  }
}

/* ---------- conteúdo ---------- */
.ll-body {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  margin: 0 -0.6rem;
  padding: 0.3rem 0.6rem 0.8rem;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  scrollbar-color: rgba(240, 196, 106, 0.55) transparent;
  scrollbar-width: thin;
}

.ll-loading,
.ll-none {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 2.5rem 0;
  color: var(--ink-soft);
  font-size: 1.15rem;
  font-style: italic;
}

/* baú vazio */
.ll-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: auto 0;
  padding: 0.6rem 1rem 1.5rem;
  text-align: center;
}

.ll-empty-chest {
  width: min(230px, 55%);
  filter: drop-shadow(0 12px 18px rgba(0, 0, 0, 0.55));
  animation: llFloat 5s ease-in-out infinite;
}

.ll-empty-rays {
  animation: llRayPulse 3.6s ease-in-out infinite;
}

@keyframes llFloat {
  50% {
    transform: translateY(-6px);
  }
}

@keyframes llRayPulse {
  50% {
    opacity: 0.45;
  }
}

.ll-empty-title {
  margin: 0.8rem 0 0.2rem;
  font-family: 'IM Fell English SC', 'IM Fell English', serif;
  font-size: 1.9rem;
  font-weight: 400;
  color: var(--gold-hi);
  text-shadow: 0 0 18px rgba(255, 186, 84, 0.45);
}

.ll-empty-text {
  max-width: 34rem;
  margin: 0 0 1.1rem;
  color: var(--ink-soft);
  font-size: 1.1rem;
  font-style: italic;
}

.ll-ways {
  display: grid;
  gap: 0.55rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ll-ways li {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.55rem 1.1rem;
  border: 1px solid rgba(240, 196, 106, 0.3);
  border-radius: 10px;
  background: linear-gradient(90deg, rgba(240, 196, 106, 0.12), rgba(0, 0, 0, 0.25));
  font-size: 1.05rem;
  text-align: left;
}

.ll-way-mark {
  min-width: 3.2rem;
  color: var(--gold);
  text-align: center;
  text-shadow: 0 0 8px rgba(255, 190, 90, 0.6);
}

/* ---------- os loots: cards de item de RPG, na cor da raridade ---------- */
.ll-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ll-item {
  --rar: 38, 20%, 78%;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 0.95rem 1rem 0.9rem;
  overflow: hidden;
  border: 1px solid hsla(var(--rar), 0.6);
  border-radius: 10px;
  background:
    radial-gradient(120% 60% at 0% 0%, hsla(var(--rar), 0.16), transparent 60%),
    linear-gradient(165deg, rgba(34, 16, 12, 0.94), rgba(12, 5, 6, 0.96));
  box-shadow:
    inset 0 0 0 1px rgba(255, 224, 160, 0.06),
    0 6px 18px rgba(0, 0, 0, 0.5),
    0 0 18px hsla(var(--rar), 0.14);
  animation: llCard 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.1) backwards;
  animation-delay: calc(0.25s + var(--i) * 0.07s);
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    border-color 0.2s ease;
}

.ll-item:hover {
  transform: translateY(-3px);
  border-color: hsla(var(--rar), 0.95);
  box-shadow:
    inset 0 0 0 1px rgba(255, 224, 160, 0.1),
    0 12px 26px rgba(0, 0, 0, 0.55),
    0 0 26px hsla(var(--rar), 0.3);
}

@keyframes llCard {
  from {
    opacity: 0;
    transform: translateY(18px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.ll-item.is-comum {
  --rar: 36, 22%, 76%;
}

.ll-item.is-incomum {
  --rar: 126, 55%, 58%;
}

.ll-item.is-raro {
  --rar: 211, 95%, 64%;
}

.ll-item.is-epico {
  --rar: 272, 90%, 72%;
}

.ll-item.is-lendario {
  --rar: 30, 100%, 60%;
}

/* épicos e lendários: um brilho que corre pela borda */
.ll-item.is-epico::before,
.ll-item.is-lendario::before {
  content: '';
  position: absolute;
  inset: -1px;
  padding: 1.5px;
  border-radius: inherit;
  background: conic-gradient(
    from var(--sweep, 0deg),
    transparent 0deg 250deg,
    hsla(var(--rar), 1) 300deg,
    #fff6d6 320deg,
    transparent 340deg
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box exclude,
    linear-gradient(#000 0 0);
  pointer-events: none;
  animation: llSweep 4s linear infinite;
}

@property --sweep {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}

@keyframes llSweep {
  to {
    --sweep: 360deg;
  }
}

.ll-item-head {
  display: flex;
  gap: 0.85rem;
  align-items: flex-start;
}

.ll-emblem {
  display: grid;
  width: 58px;
  height: 58px;
  flex: none;
  place-items: center;
  border: 2px solid hsla(var(--rar), 0.85);
  border-radius: 8px;
  color: hsl(var(--rar));
  background: radial-gradient(circle at 50% 40%, hsla(var(--rar), 0.35), rgba(0, 0, 0, 0.55) 72%);
  box-shadow:
    inset 0 0 12px rgba(0, 0, 0, 0.7),
    0 0 12px hsla(var(--rar), 0.3);
}

.ll-emblem svg {
  width: 42px;
  height: 42px;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.6));
}

.ll-id {
  min-width: 0;
}

.ll-name {
  margin: 0;
  color: hsl(var(--rar));
  font-family: 'IM Fell English SC', 'IM Fell English', serif;
  font-size: 1.3rem;
  font-weight: 400;
  line-height: 1.15;
  text-shadow:
    0 1px 0 rgba(0, 0, 0, 0.9),
    0 0 12px hsla(var(--rar), 0.35);
  overflow-wrap: anywhere;
}

.ll-rarity {
  margin: 0.1rem 0 0;
  color: hsla(var(--rar), 0.85);
  font-size: 0.85rem;
  font-style: italic;
  letter-spacing: 0.04em;
}

.ll-source {
  margin: 0.15rem 0 0;
  color: var(--ink-soft);
  font-size: 0.88rem;
}

/* a nota, como o texto de lore dos itens */
.ll-note {
  margin: 0;
  color: #f1cf86;
  font-style: italic;
  font-size: 1.02rem;
  line-height: 1.35;
}

.ll-steps {
  display: grid;
  gap: 0.3rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ll-steps li {
  display: flex;
  gap: 0.55rem;
  align-items: baseline;
  font-size: 1rem;
  line-height: 1.3;
}

.ll-step-n {
  display: inline-grid;
  width: 1.35rem;
  height: 1.35rem;
  flex: none;
  place-items: center;
  border: 1px solid rgba(240, 196, 106, 0.6);
  border-radius: 50%;
  color: var(--gold-hi);
  background: rgba(240, 196, 106, 0.12);
  font-family: 'Tome Digits', 'IM Fell English', serif;
  font-size: 0.8rem;
  translate: 0 0.1rem;
}

.ll-more {
  align-self: flex-start;
  padding: 0;
  border: 0;
  color: var(--gold);
  background: none;
  font: inherit;
  font-size: 0.92rem;
  font-style: italic;
  text-decoration: underline dotted;
  cursor: pointer;
}

.ll-item-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.7rem;
  color: var(--ink-soft);
  font-size: 0.88rem;
}

.ll-item-tags span {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.ll-item-tags .ll-gem {
  width: 0.5rem;
  height: 0.5rem;
}

.ll-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: auto;
  padding-top: 0.35rem;
  border-top: 1px solid rgba(240, 196, 106, 0.14);
}

/* ---------- botões ---------- */
.ll-btn {
  min-height: 2.4rem;
  padding: 0.3rem 1rem;
  border: 1px solid rgba(240, 196, 106, 0.55);
  border-radius: 8px;
  color: var(--ink);
  background: rgba(0, 0, 0, 0.3);
  font-family: 'IM Fell English SC', 'IM Fell English', serif;
  font-size: 1.02rem;
  cursor: pointer;
  transition:
    filter 0.15s,
    transform 0.15s;
}

.ll-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.ll-btn--gold {
  border-color: #5a3410;
  color: #2a1405;
  background: linear-gradient(180deg, #fbe39a 0%, #f0c25e 40%, #c98a2c 75%, #9a5f18 100%);
  text-shadow: 0 1px 0 rgba(255, 240, 200, 0.6);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.55),
    inset 0 -2px 0 rgba(90, 50, 10, 0.35),
    0 2px 0 #3d2108,
    0 0 14px rgba(255, 190, 80, 0.25);
}

.ll-btn--gold:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.ll-btn--gold:active:not(:disabled) {
  transform: translateY(1px);
}

.ll-btn--danger {
  margin-left: auto;
  min-height: 2rem;
  padding: 0.2rem 0.7rem;
  border-color: rgba(220, 90, 80, 0.35);
  color: #f0a69c;
  background: transparent;
  font-size: 0.92rem;
}

.ll-btn--danger:hover {
  border-color: rgba(240, 110, 100, 0.8);
  background: rgba(150, 30, 20, 0.25);
}

/* ---------- celular ---------- */
@media (max-width: 600px) {
  .ll-vault {
    padding: 1.2rem 1rem 0.9rem;
  }

  .ll-corner {
    width: 40px;
    height: 40px;
  }

  .ll-close {
    top: 12px;
    right: 12px;
  }

  .ll-kicker {
    font-size: 0.8rem;
  }

  /* espaço para o botão de fechar não cobrir o título */
  .ll-header {
    padding: 0 2.4rem;
  }

  .ll-title {
    font-size: 1.75rem;
  }

  .ll-stats {
    gap: 0.2rem 0.8rem;
    border-radius: 14px;
    font-size: 0.85rem;
  }

  .ll-stats-dot {
    display: none;
  }

  .ll-search {
    flex-direction: column;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ll-vault,
  .ll-flash,
  .ll-rays,
  .ll-dust,
  .ll-title,
  .ll-item,
  .ll-item::before,
  .ll-empty-chest,
  .ll-empty-rays,
  .ll-gem--spin {
    animation: none;
  }

  .ll-flash,
  .ll-dust {
    display: none;
  }
}
</style>
