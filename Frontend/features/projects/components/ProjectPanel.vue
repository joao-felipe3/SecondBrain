<template>
  <!-- Lista de tomos: um rolo de pergaminho velho, escrito à tinta, com selos de cera -->
  <div class="tome-panel">
    <div class="scroll-rod is-top" aria-hidden="true"></div>

    <div class="tome-paper">
      <button type="button" class="tome-close" aria-label="Fechar lista de tomos" @click="emit('close')">
        ✕
      </button>

      <header class="tome-head">
        <h2 class="tome-title">Lista de Tomos</h2>
        <div class="tome-rule" aria-hidden="true"><span>❦</span></div>
        <p class="tome-count">{{ countText }} nos arquivos da guilda</p>
      </header>

      <input
        v-if="projects.length >= SEARCH_FROM"
        v-model="query"
        type="search"
        class="tome-search"
        placeholder="✒ Procurar pelo nome…"
        aria-label="Procurar tomo pelo nome"
      />

      <AreaPicker v-model="area" :projects="projects" />

      <ul v-if="items.length" class="tome-list">
        <li
          v-for="item in items"
          :key="item.id"
          class="tome"
          :class="{ 'is-closed': item.closed }"
          :style="{ '--wax': item.color }"
        >
          <button type="button" class="tome-open" @click="emit('project-click', item.project)">
            <span class="tome-seal" aria-hidden="true">{{ item.name.trim().charAt(0) }}</span>
            <span class="tome-text">
              <span class="tome-name">{{ item.name }}</span>
              <span class="tome-tags">
                <span class="tome-chip">{{ item.status }}</span>
                <span v-if="areaName(areas, item.project.areaId)" class="tome-chip">
                  {{ areaName(areas, item.project.areaId) }}
                </span>
                <span v-if="item.deadline" class="tome-deadline" :class="{ 'is-late': item.overdue }">
                  {{ item.overdue ? 'Prazo vencido' : 'Prazo' }} {{ item.deadline }}
                </span>
                <span v-else class="tome-deadline">Sem prazo</span>
              </span>
              <span class="tome-progress">
                <span
                  class="tome-bar"
                  role="progressbar"
                  :aria-valuenow="Math.round(item.progress)"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  :aria-label="`Trabalho feito em ${item.name}`"
                >
                  <span class="tome-fill" :style="{ width: `${item.progress}%` }" />
                </span>
                <span class="tome-percent">{{ progressText(item.progress) }}</span>
              </span>
              <span class="tome-foot">
                <span>{{ item.hours }}</span>
              </span>
            </span>
          </button>
          <button
            type="button"
            class="tome-delete"
            :aria-label="`Excluir o projeto ${item.name}`"
            title="Excluir projeto"
            @click="emit('request-delete', item.project)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16M9 7V4h6v3M6 7l1.2 13h9.6L18 7M10 11v6M14 11v6" />
            </svg>
          </button>
        </li>
      </ul>
      <p v-else class="tome-empty">
        {{
          projects.length
            ? area
              ? 'Nenhum tomo nesta área.'
              : 'Nenhum tomo com esse nome.'
            : 'Nenhum tomo na estante ainda. Crie o primeiro projeto.'
        }}
      </p>

      <button type="button" class="tome-create" @click="emit('create-project')">✦ Novo projeto ✦</button>
    </div>

    <div class="scroll-rod is-bottom" aria-hidden="true"></div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { buildProjectList, progressText } from '~/features/projects/composables/useProjectList';
import AreaPicker from '~/features/projects/components/AreaPicker.vue';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { areaName } from '~/composables/utils/lifeAreas';
import type { Project } from '~/models/Project';

/** Com poucos projetos a busca só ocuparia espaço */
const SEARCH_FROM = 6;

const props = withDefaults(defineProps<{ projects?: Project[] }>(), { projects: () => [] });

const emit = defineEmits<{
  'project-click': [project: Project];
  'create-project': [];
  'request-delete': [project: Project];
  close: [];
}>();

const query = ref('');
const area = ref('');
const { areas } = useLifeAreas();
const items = computed(() => buildProjectList(props.projects, query.value, new Date(), area.value));
const countText = computed(() => {
  const n = props.projects.length;
  return n === 1 ? '1 projeto' : `${n} projetos`;
});
</script>

<style scoped>
/* os algarismos da IM Fell são "de caixa baixa" e confundem em datas e horas: só os números vêm
   de uma serifada com algarismos alinhados */
@font-face {
  font-family: 'Tome Digits';
  src: local('Times New Roman'), local('Liberation Serif'), local('Tinos');
  unicode-range: U+0030-0039;
}

.tome-panel {
  --ink: #241002;
  --ink-soft: #3f220a;
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  font-family: 'Tome Digits', 'IM Fell English', Georgia, serif;
  color: var(--ink);
  --seal-red: #8e1408;
}

/* ---------- rolos de cima e de baixo, com pomos de madeira ---------- */
.scroll-rod {
  position: relative;
  z-index: 2;
  flex: none;
  height: 24px;
  margin: 0 12px;
  border: 2px solid #3f1d05;
  border-radius: 12px;
  background:
    repeating-linear-gradient(90deg, transparent 0 37px, rgba(90, 46, 12, 0.16) 37px 39px),
    linear-gradient(180deg, #a87c42 0%, #f4e1b0 26%, #dcb876 55%, #9a6a30 82%, #5a3612 100%);
  box-shadow: 0 6px 10px rgba(0, 0, 0, 0.55);
}

.scroll-rod::before,
.scroll-rod::after {
  content: '';
  position: absolute;
  top: -5px;
  width: 18px;
  height: 30px;
  border: 2px solid #26100a;
  border-radius: 45%;
  background: radial-gradient(circle at 35% 30%, #b4743a, #6b3616 55%, #341507);
  box-shadow: 0 3px 6px rgba(0, 0, 0, 0.5);
}

.scroll-rod::before {
  left: -13px;
}

.scroll-rod::after {
  right: -13px;
}

/* ---------- folha ---------- */
.tome-paper {
  position: relative;
  isolation: isolate;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.45rem;
  min-height: 0;
  margin: -10px 14px;
  padding: 24px 26px 24px;
}

.tome-paper::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  background: url('/svg/parchment-aged.svg') center / 100% 100% no-repeat;
  filter: drop-shadow(0 12px 18px rgba(0, 0, 0, 0.6));
}

.tome-head {
  text-align: center;
}

.tome-title {
  margin: 0;
  /* espaço do selo de fechar, mantendo o título centrado */
  padding: 0 2.2rem;
  font-family: 'Tome Digits', 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.75rem;
  font-weight: 400;
  line-height: 1.15;
  text-shadow: 0 1px 0 rgba(255, 243, 210, 0.7);
}

.tome-rule {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--ink-soft);
}

.tome-rule::before,
.tome-rule::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--ink-soft));
}

.tome-rule::after {
  transform: scaleX(-1);
}

.tome-count {
  margin: 0;
  font-size: 1.08rem;
  font-style: italic;
  color: var(--ink-soft);
}

.tome-close {
  position: absolute;
  top: 18px;
  right: 20px;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 47% 53% 45% 55% / 52% 46% 54% 48%;
  background: radial-gradient(circle at 36% 30%, #d25540, #96241a 55%, #5c0f0a);
  box-shadow:
    inset 0 0 0 3px rgba(70, 8, 4, 0.45),
    0 3px 6px rgba(40, 12, 4, 0.55);
  font-size: 0.95rem;
  color: #f6d9a8;
  cursor: pointer;
}

.tome-search {
  padding: 0.25rem 0.2rem;
  border: 0;
  border-bottom: 2px dashed var(--ink-soft);
  background: transparent;
  font: inherit;
  font-size: 1.15rem;
  font-style: italic;
  color: var(--ink);
}

.tome-search::placeholder {
  color: var(--ink-soft);
}

/* ---------- registros escritos à tinta ---------- */
.tome-list {
  flex: 1;
  min-height: 0;
  margin: 0;
  /* o fim da lista esmaece em vez de ser cortado ao meio; a folga deixa o último aparecer inteiro */
  padding: 4px 8px 22px 4px;
  mask-image: linear-gradient(180deg, #000 calc(100% - 22px), transparent);
  overflow-y: auto;
  list-style: none;
  scrollbar-width: thin;
  scrollbar-color: rgba(74, 36, 8, 0.5) transparent;
}

.tome {
  position: relative;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
  transition:
    background-color 0.12s ease,
    border-color 0.12s ease,
    box-shadow 0.12s ease;
}

.tome + .tome {
  margin-top: 0.6rem;
}

.tome:hover,
.tome:has(.tome-open:focus-visible) {
  border-color: var(--seal-red);
  background: #fff6da;
  box-shadow:
    0 0 0 2px var(--seal-red),
    0 6px 12px rgba(50, 20, 4, 0.4);
}

.tome:hover .tome-name,
.tome:has(.tome-open:focus-visible) .tome-name {
  color: var(--seal-red);
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 4px;
}

.tome.is-closed {
  opacity: 0.75;
}

.tome-open {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  width: 100%;
  padding: 0.55rem 0.55rem;
  border: 0;
  background: none;
  font: inherit;
  text-align: left;
  color: inherit;
  cursor: pointer;
}

/* selo de cera na cor do projeto, com a inicial */
.tome-seal {
  display: grid;
  flex: none;
  place-items: center;
  width: 38px;
  height: 38px;
  margin-top: 0.1rem;
  border-radius: 46% 54% 50% 50% / 53% 47% 53% 47%;
  background: radial-gradient(
    circle at 35% 30%,
    color-mix(in srgb, var(--wax) 65%, #fff),
    var(--wax) 48%,
    color-mix(in srgb, var(--wax) 55%, #000)
  );
  box-shadow:
    inset 0 0 0 4px rgba(0, 0, 0, 0.18),
    inset 0 0 0 5px rgba(255, 235, 200, 0.25),
    0 3px 5px rgba(50, 20, 4, 0.45);
  font-family: 'IM Fell English SC', Georgia, serif;
  font-size: 1.3rem;
  color: #fff3d6;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
}

.tome-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.28rem;
  min-width: 0;
}

.tome-name {
  /* espaço do botão de excluir */
  padding-right: 2rem;
  font-family: 'Tome Digits', 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.35rem;
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.tome-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.55rem;
  font-size: 1.05rem;
  color: var(--ink-soft);
  align-items: center;
}

.tome-chip {
  padding: 0 0.5rem;
  border: 1.5px solid rgba(36, 16, 2, 0.5);
  border-radius: 999px;
}

.tome-deadline.is-late {
  font-weight: 700;
  color: var(--seal-red);
}

.tome-progress {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

/* barra traçada à pena, preenchida com hachuras */
.tome-bar {
  flex: 1;
  height: 14px;
  overflow: hidden;
  border: 2px solid var(--ink);
  border-radius: 4px 7px 5px 8px;
  background: #fffaea;
}

.tome-fill {
  display: block;
  height: 100%;
  background: repeating-linear-gradient(-55deg, #5c1206 0 4px, #a5290f 4px 8px);
}

.tome-percent {
  flex: none;
  min-width: 2.6rem;
  text-align: right;
  font-size: 1.2rem;
  font-weight: 700;
}

.tome-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 0.75rem;
  font-size: 1.02rem;
  color: var(--ink-soft);
}

.tome-delete {
  position: absolute;
  top: 0.5rem;
  right: 0.4rem;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1.5px solid rgba(36, 16, 2, 0.45);
  border-radius: 50%;
  background: rgba(255, 250, 234, 0.7);
  color: var(--ink);
  opacity: 1;
  cursor: pointer;
}

.tome-delete svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.tome-delete:hover,
.tome-delete:focus-visible {
  border-color: var(--seal-red);
  background: var(--seal-red);
  color: #fff3d6;
}

/* o tomo em foco já fica contornado pela moldura vermelha */
.tome-open:focus-visible {
  outline: none;
}

.tome-delete:focus-visible,
.tome-close:focus-visible,
.tome-search:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 2px;
}

/* texto marcado com o mouse também precisa aparecer sobre o papel */
.tome-panel ::selection {
  background: var(--seal-red);
  color: #fff3d6;
}

.tome-empty {
  flex: 1;
  margin: 0;
  padding: 2rem 0.5rem;
  text-align: center;
  font-size: 1.15rem;
  font-style: italic;
  color: var(--ink-soft);
}

/* faixa de tecido encerado, com as pontas recortadas */
.tome-create {
  flex: none;
  padding: 0.6rem 1.6rem;
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 95% 50%, 100% 100%, 0 100%, 5% 50%);
  font-family: 'Tome Digits', 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.2rem;
  color: #f8e3b4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  cursor: pointer;
}

.tome-create:hover {
  filter: brightness(1.15);
}

/* o recorte esconderia um contorno: o foco aparece no próprio texto */
.tome-create:focus-visible {
  filter: brightness(1.2);
  outline: none;
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
