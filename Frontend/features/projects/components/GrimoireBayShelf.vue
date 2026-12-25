<template>
  <div class="bay-shelf" aria-label="Estante de tomos">
    <!-- Três baias pintadas na sala: cada uma com duas fileiras de três capas -->
    <div
      v-for="(bay, bayIndex) in BAYS"
      :key="bayIndex"
      class="bay"
      :style="{ left: bay.left, width: bay.width, clipPath: ARCH_CLIP }"
    >
      <div
        v-for="(row, rowIndex) in ROWS"
        :key="rowIndex"
        class="bay-row"
        :class="{ 'is-arched': rowIndex === 0 }"
        :style="{ top: row.top, height: row.height }"
      >
        <!-- Só existe slot onde há livro: os tomos ficam juntos e o grupo se centraliza na fileira -->
        <template v-for="cell in SLOTS_PER_ROW" :key="cell">
          <div
            v-if="bookAt(bayIndex, rowIndex, cell - 1)"
            class="book-slot"
            :style="bookVariety(bayIndex, rowIndex, cell - 1)"
          >
            <UiGrimoireBook
              :key="bookKey(bookAt(bayIndex, rowIndex, cell - 1)!)"
              :title="bookAt(bayIndex, rowIndex, cell - 1)!.name"
              :color="bookAt(bayIndex, rowIndex, cell - 1)!.color || '#8b4513'"
              :task-count="bookAt(bayIndex, rowIndex, cell - 1)!.taskCount ?? 0"
              :progress="projectProgress(bookAt(bayIndex, rowIndex, cell - 1)!)"
              :interactive="true"
              class="shelf-book"
              @mouseenter="$emit('project-hover', bookAt(bayIndex, rowIndex, cell - 1)!)"
              @click="onBookClick(bookAt(bayIndex, rowIndex, cell - 1)!, $event)"
            />
          </div>
        </template>
      </div>
    </div>

    <!-- Novo tomo: a placa de latão na base da baia do meio é o botão -->
    <button type="button" class="create-plaque" @click="$emit('create-project')">
      <span class="plaque-text"><span aria-hidden="true">+</span> Novo Projeto</span>
    </button>

    <!-- Paginação quando há mais de 18 tomos -->
    <nav v-if="totalPages > 1" class="pager" aria-label="Páginas da estante">
      <button
        type="button"
        class="pager-arrow"
        :disabled="page === 0"
        aria-label="Página anterior da estante"
        @click="page -= 1"
      >
        ◀
      </button>
      <span class="pager-label" aria-live="polite">Página {{ page + 1 }} de {{ totalPages }}</span>
      <button
        type="button"
        class="pager-arrow"
        :disabled="page >= totalPages - 1"
        aria-label="Próxima página da estante"
        @click="page += 1"
      >
        ▶
      </button>
    </nav>

    <p v-if="projects.length === 0" class="empty-hint">
      Os tomos aparecem aqui. Comece criando o primeiro projeto.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import UiGrimoireBook from '~/components/ui/diegetic/UiGrimoireBook.vue';
import { bayArchClipPath } from '~/composables/scene/useLibraryScene';
import { projectProgress } from '~/features/projects/composables/useProjectList';
import type { Project } from '~/models/Project';

// Os livros ficam atrás do arco entalhado de cada baia: o que passa da abertura é escondido
const ARCH_CLIP = bayArchClipPath();

const props = withDefaults(
  defineProps<{
    projects: Project[];
  }>(),
  { projects: () => [] },
);

const emit = defineEmits<{
  (e: 'select-project', project: Project, origin: DOMRect | null): void;
  (e: 'create-project'): void;
  (e: 'project-hover', project: Project): void;
}>();

// Guarda a posição da capa clicada: o livro sai dela na abertura
function onBookClick(project: Project, event: Event) {
  const el = event.currentTarget as HTMLElement | null;
  emit('select-project', project, el ? el.getBoundingClientRect() : null);
}

// Posições medidas na imagem Projects-expandido.webp (2560×1440), em % do palco 16:9.
// Cada baia tem duas fileiras; a linha de baixo de cada fileira é a prateleira.
const BAYS = [
  { left: '19.5%', width: '18.3%' },
  { left: '41%', width: '18.5%' },
  { left: '62.8%', width: '18%' },
];
// Em % da altura da baia (22,5% a 54,3% do palco). A base de cada fileira cai na emenda entre o
// painel do fundo e a tábua (1ª prateleira em 37,64%, 2ª em 54,3%): é ali que o livro se apoia.
const ROWS = [
  { top: '0%', height: '47.6%' },
  { top: '53.5%', height: '46.5%' },
];
const SLOTS_PER_ROW = 3;
const PER_PAGE = BAYS.length * ROWS.length * SLOTS_PER_ROW;

const page = ref(0);
const totalPages = computed(() => Math.max(1, Math.ceil(props.projects.length / PER_PAGE)));

// Se a lista diminuir, volta para uma página que ainda existe
watch(totalPages, (total) => {
  if (page.value > total - 1) page.value = total - 1;
});

const pageProjects = computed(() =>
  props.projects.slice(page.value * PER_PAGE, (page.value + 1) * PER_PAGE),
);

// Ordem: baia 1 (fileira de cima, depois de baixo), baia 2, baia 3
function bookAt(bayIndex: number, rowIndex: number, cellIndex: number) {
  const index = bayIndex * ROWS.length * SLOTS_PER_ROW + rowIndex * SLOTS_PER_ROW + cellIndex;
  return pageProjects.value[index];
}

// Tomos de alturas um pouco diferentes, como numa estante de verdade (padrão fixo por posição)
const HEIGHT_VARIETY = [1, 0.94, 0.98, 0.95, 1, 0.92, 0.97, 0.93, 0.99];
// Giro de cada tomo (graus): livros quase de lado na prateleira, mostrando a lombada (com o título) e a
// capa em escorço. A variação é por fileira, não por livro: livros vizinhos ficam paralelos e se encostam,
// como numa estante de verdade (ângulos diferentes entre vizinhos abriam uma cunha vazia entre eles).
const BAY_TURN = [60, 60, 60];
const ROW_TURN_JITTER = [0, 4, -3, 2, -4, 3];
function bookVariety(bayIndex: number, rowIndex: number, cellIndex: number) {
  const slot = bayIndex * ROWS.length * SLOTS_PER_ROW + rowIndex * SLOTS_PER_ROW + cellIndex;
  const row = bayIndex * ROWS.length + rowIndex;
  const turn = (BAY_TURN[bayIndex] ?? 0) + (ROW_TURN_JITTER[row % ROW_TURN_JITTER.length] ?? 0);
  return {
    '--book-k': String(HEIGHT_VARIETY[slot % HEIGHT_VARIETY.length]),
    '--book-turn': `${turn}deg`,
    '--book-lean': '5deg',
  };
}

function bookKey(project: Project) {
  return project._id || project.id || project.name;
}
</script>

<style scoped>
.bay-shelf {
  position: absolute;
  inset: 0;
  /* Capas dimensionadas pela altura do palco (cqh), para acompanhar a imagem */
  container-type: size;
  --shelf-book-h: 13.6cqh;
  /* largura do livro em relação à altura (as capas da arte são 519×720, mas na prateleira ficam mais estreitas) */
  --book-aspect: 0.495;
  /* fração da largura do livro que ele ocupa na prateleira, girado (define o encosto entre vizinhos) */
  --book-fit: 0.46;
  /* cobre o palco todo: o mouse atravessa para os objetos da sala, e só os controles o recebem */
  pointer-events: none;
}

.shelf-book,
.create-plaque,
.pager {
  pointer-events: auto;
}

/* Telas maiores: capas um pouco maiores (limite: a altura do compartimento pintado, ~15%) */
@media (min-width: 1600px) {
  .bay-shelf {
    --shelf-book-h: 14.6cqh;
  }
}

.bay {
  position: absolute;
  top: 22.5%;
  height: 31.8%;
}

/* Os livros ficam juntos, encostados na borda esquerda da prateleira, como numa estante real. */
.bay-row {
  position: absolute;
  left: 0;
  right: 0;
  display: flex;
  align-items: flex-end;
  justify-content: flex-start;
  /* O livro é mais largo que o slot (eles se sobrepõem) e transborda para os dois lados: compensa à esquerda. */
  --book-overhang: calc(var(--shelf-book-h) * var(--book-aspect) * (1 - var(--book-fit)) / 2);
  padding: 0 4% 0 calc(5% + var(--book-overhang));
  box-sizing: border-box;
}

.bay-row.is-arched {
  padding: 0 7% 0 calc(13% + var(--book-overhang));
}

/* Largura do slot = parte da largura do livro que ele ocupa na prateleira depois de girado (o resto é
   escorço). Assim os vizinhos se encostam em vez de deixar vão; o livro, mais largo que o slot, transborda
   centralizado. */
.book-slot {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: calc(var(--shelf-book-h) * var(--book-k, 1) * var(--book-aspect) * var(--book-fit));
  height: 100%;
}

.shelf-book {
  /* altura com a variação do tomo; largura pela proporção do livro na prateleira. O livro não encolhe: a
     largura do slot é menor que a dele de propósito (ele transborda centralizado). */
  --book-h: calc(var(--shelf-book-h) * var(--book-k, 1));
  --book-w: calc(var(--book-h) * var(--book-aspect));
  flex: none;
  cursor: pointer;
}

/*
 * Placa de latão da própria arte (cópia da placa em branco da outra baia), um pouco maior para cobrir a
 * placa pintada do meio, cujo centro fica em x 50,15% / y 70,5% da arte. Texto gravado no metal.
 */
.create-plaque {
  position: absolute;
  left: 50.15%;
  top: 70.5%;
  width: 9.4%;
  aspect-ratio: 150 / 41;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: none;
  color: #3d1700;
  font-family: 'IM Fell English SC', var(--font-guild-title, 'Cinzel', serif);
  font-size: clamp(11px, 0.8cqw, 21px);
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  filter: drop-shadow(0 0.22cqw 0.2cqw rgba(30, 8, 0, 0.7));
  transition:
    transform 0.18s ease,
    filter 0.18s ease;
}

.create-plaque::before,
.create-plaque::after {
  content: '';
  position: absolute;
  inset: 0;
}

.create-plaque::before {
  background: url('/imagens/library/plaque.webp') center / 100% 100% no-repeat;
}

/* reflexo que corre pelo metal, recortado no formato da placa */
.create-plaque::after {
  background: linear-gradient(105deg, transparent 42%, rgba(255, 246, 205, 0.75) 50%, transparent 58%)
    100% 0 / 300% 100% no-repeat;
  -webkit-mask: url('/imagens/library/plaque.webp') center / 100% 100% no-repeat;
  mask: url('/imagens/library/plaque.webp') center / 100% 100% no-repeat;
  mix-blend-mode: screen;
  opacity: 0;
}

.plaque-text {
  position: relative;
  z-index: 1;
  /* gravado: luz na borda de baixo de cada letra */
  text-shadow:
    0 1px 0 rgba(255, 228, 150, 0.85),
    0 -0.5px 0 rgba(40, 10, 0, 0.45);
}

.create-plaque:hover,
.create-plaque:focus-visible {
  transform: translate(-50%, -58%);
  filter: brightness(1.1) drop-shadow(0 0.45cqw 0.35cqw rgba(30, 8, 0, 0.65));
}

.create-plaque:hover::after,
.create-plaque:focus-visible::after {
  opacity: 1;
  background-position: 0 0;
  transition: background-position 0.7s ease;
}

.create-plaque:active {
  transform: translate(-50%, -47%);
  filter: brightness(0.96) drop-shadow(0 0.1cqw 0.1cqw rgba(30, 8, 0, 0.75));
}

.create-plaque:focus-visible {
  outline: 2px solid #fde047;
  outline-offset: 3px;
}

.pager {
  position: absolute;
  left: 50%;
  top: 88%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.35rem 0.75rem;
  border-radius: 6px;
  background: rgba(40, 24, 12, 0.8);
  border: 1px solid hsl(35, 40%, 35%);
  color: hsl(38, 65%, 85%);
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.8rem;
}

.pager-arrow {
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  border: 1px solid hsl(35, 40%, 40%);
  background: hsl(35, 45%, 30%);
  color: #fff;
  cursor: pointer;
}

.pager-arrow:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.empty-hint {
  position: absolute;
  left: 50%;
  top: 40%;
  transform: translate(-50%, -50%);
  width: min(60%, 420px);
  margin: 0;
  padding: 0.9rem 1.1rem;
  box-sizing: border-box;
  border-radius: 6px;
  background: rgba(20, 12, 6, 0.85);
  border: 1px solid hsl(35, 40%, 35%);
  text-align: center;
  color: hsl(38, 65%, 88%);
  font-family: var(--font-guild-title, 'Cinzel', serif);
}

@media (prefers-reduced-motion: reduce) {
  .shelf-book {
    transition: none;
  }
}
</style>
