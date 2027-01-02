<template>
  <Teleport to="body">
    <!-- Mesma moldura do livro de edição (BookModal): overlay, contêiner, sprite e livro -->
    <div
      v-if="isOpen && project"
      ref="overlayEl"
      class="book-modal-overlay grimoire-viewer"
      @click.self="close"
    >
      <div
        ref="containerEl"
        class="container"
        role="dialog"
        aria-modal="true"
        aria-labelledby="grimoire-viewer-title"
        @keydown="onDialogKeydown"
      >
        <h2 id="grimoire-viewer-title" class="sr-only">{{ project.name }}</h2>

        <button
          ref="closeBtn"
          type="button"
          class="icon-floating-close"
          aria-label="Fechar livro"
          @click="close"
        >
          ✕
        </button>

        <button
          type="button"
          class="nav-arrow nav-prev"
          :disabled="isFirst || !hasPlanning"
          aria-label="Página anterior"
          @click="prev"
        >
          ◀
        </button>

        <div ref="spriteEl" class="sprite-wrapper">
          <div class="book">
            <!-- Quadro do sprite correspondente à etapa atual (sem a animação de virar páginas) -->
            <div
              class="sprite"
              aria-hidden="true"
              :style="{ backgroundPosition: spriteFramePosition, animation: 'none' }"
            ></div>
            <div class="carousel" :style="{ '--slides': TOTAL_CHAPTERS }">
              <div ref="contentEl" class="carousel-item active">
                <!-- Estado vazio: projeto sem planejamento -->
                <div v-if="!hasPlanning" class="book-empty">
                  <span class="empty-icon" aria-hidden="true">📜</span>
                  <h3 class="empty-title">Este tomo ainda está em branco</h3>
                  <p class="empty-text">
                    Defina o objetivo SMART, monte a EAP e cadastre as primeiras missões. Cada etapa do
                    planejamento ganha uma página neste livro.
                  </p>
                  <button type="button" class="action-btn primary" @click="openEditor(1)">
                    Começar planejamento
                  </button>
                </div>

                <component
                  :is="activeComponent"
                  v-else
                  :key="displayedChapter.id"
                  :project="project"
                  :editing="false"
                  @go-to="goToChapter"
                />
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="nav-arrow nav-next"
          :disabled="isLast || !hasPlanning"
          aria-label="Próxima página"
          @click="next"
        >
          ▶
        </button>

        <nav v-if="hasPlanning" class="chapter-ribbons" aria-label="Etapas do planejamento">
          <button
            v-for="(chapter, index) in GRIMOIRE_CHAPTERS"
            :key="chapter.id"
            type="button"
            class="chapter-ribbon"
            :class="{ 'is-active': index === current }"
            :aria-current="index === current ? 'page' : undefined"
            :aria-label="`Ir para a etapa ${index + 1}: ${chapter.title}`"
            @click="goTo(index)"
          >
            <span aria-hidden="true">{{ chapter.icon }}</span>
            <span class="ribbon-label">{{ chapter.title }}</span>
          </button>
        </nav>

        <div v-if="hasPlanning" class="actions-bar">
          <span class="page-indicator" aria-live="polite">
            Etapa {{ current + 1 }} de {{ TOTAL_CHAPTERS }} · {{ activeChapter.title }}
          </span>
          <button
            type="button"
            class="action-btn"
            :aria-label="`Editar ${project.name}`"
            @click="openEditor(current)"
          >
            Editar projeto
          </button>
        </div>
      </div>
    </div>

    <!-- Abertura: o tomo sai da estante, vira de frente, abre a capa e folheia até virar o livro real.
       Fica fora do overlay: o fundo aparece com fade e deixaria o tomo transparente junto -->
    <div
      v-if="opening && isOpen && project"
      ref="openingEl"
      class="book-opening"
      :style="{ '--leather': coverLeather }"
      aria-hidden="true"
    >
      <div class="bo-shadow"></div>
      <div class="bo-book">
        <div class="bo-block"></div>
        <div v-for="n in OPEN_LEAVES" :key="n" class="bo-leaf"></div>
        <div class="bo-cover">
          <div class="bo-face bo-cover-front">
            <span class="bo-emblem"
              ><span>{{ coverInitial }}</span></span
            >
            <span class="bo-title">{{ project.name }}</span>
          </div>
          <div class="bo-face bo-cover-back"></div>
        </div>
      </div>
      <div class="bo-glint"></div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch, type Component } from 'vue';
import GeneralInfoPage from '~/features/projects/components/pages/GeneralInfoPage.vue';
import SmartObjectivesPage from '~/features/projects/components/pages/SmartObjectivesPage.vue';
import WBSPage from '~/features/projects/components/pages/WBSPage.vue';
import CriticalPathPage from '~/features/projects/components/pages/CriticalPathPage.vue';
import RTMPage from '~/features/projects/components/pages/RTMPage.vue';
import RiskPage from '~/features/projects/components/pages/RiskPage.vue';
import WaveSchedulePage from '~/features/projects/components/pages/WaveSchedulePage.vue';
import DependencyMapPage from '~/features/projects/components/pages/DependencyMapPage.vue';
import YearlyGoalsPage from '~/features/projects/components/pages/YearlyGoalsPage.vue';
import MaterialsPage from '~/features/projects/components/pages/MaterialsPage.vue';
import ProjectChatPage from '~/features/projects/components/pages/ProjectChatPage.vue';
import {
  GRIMOIRE_CHAPTERS,
  chapterIndex,
  clampChapter,
  grimoireKeyAction,
  hasProjectPlanning,
  useGrimoireBook,
} from '~/features/projects/composables/useGrimoireBook';
import type { Project } from '~/models/Project';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { leatherTone } from '~/composables/scene/useLibraryScene';

const TOTAL_CHAPTERS = GRIMOIRE_CHAPTERS.length;

// Componente de cada etapa, pela mesma ordem de GRIMOIRE_CHAPTERS
const CHAPTER_COMPONENTS: Record<string, Component> = {
  geral: GeneralInfoPage,
  smart: SmartObjectivesPage,
  eap: WBSPage,
  'caminho-critico': CriticalPathPage,
  rtm: RTMPage,
  riscos: RiskPage,
  gantt: WaveSchedulePage,
  pert: DependencyMapPage,
  'x-matrix': YearlyGoalsPage,
  materiais: MaterialsPage,
  conversa: ProjectChatPage,
};

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const props = withDefaults(
  defineProps<{
    isOpen: boolean;
    project: Project | null;
    initialChapter?: number;
    /** Posição da capa clicada: o livro sai dela na abertura */
    origin?: DOMRect | null;
  }>(),
  { initialChapter: 0, origin: null },
);

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'open-editor', chapter: number): void;
}>();

const containerEl = ref<HTMLElement | null>(null);
const spriteEl = ref<HTMLElement | null>(null);
const overlayEl = ref<HTMLElement | null>(null);
const closeBtn = ref<HTMLButtonElement | null>(null);
let returnFocusEl: HTMLElement | null = null;

// ---------------------------------------------------------------------------
// Abertura do tomo
// ---------------------------------------------------------------------------
// Feita em CSS 3D (sem spritesheet): o livro fechado sai da capa clicada na estante, vira de
// frente enquanto cresce, a capa abre pela lombada, algumas folhas viram em sequência e um brilho
// dourado passa antes de o livro real aparecer no mesmo lugar.
const OPEN_LEAVES = 3;
const T = {
  fly: 520,
  coverAt: 440,
  cover: 500,
  leavesAt: 660,
  leafGap: 75,
  leaf: 380,
  fadeAt: 1100,
  fade: 260,
};
const OPEN_TOTAL = T.fadeAt + T.fade;

const opening = ref(false);
const openingEl = ref<HTMLElement | null>(null);
const timers: number[] = [];
const { playPaperFlipSound } = useGuildAudio();

const coverLeather = computed(() => leatherTone(props.project?.color || '#8b4513'));
const coverInitial = computed(() => (props.project?.name || '?').trim().charAt(0).toUpperCase());

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const px = (b: Box) => ({
  left: `${b.left}px`,
  top: `${b.top}px`,
  width: `${b.width}px`,
  height: `${b.height}px`,
});

function stopOpening() {
  while (timers.length) window.clearTimeout(timers.pop());
  opening.value = false;
}

function later(ms: number, fn: () => void) {
  timers.push(window.setTimeout(fn, ms));
}

/** Livro aberto na tela: a área das páginas do sprite mais a borda de couro */
function spreadBox(): Box | null {
  const pages = spriteEl.value?.querySelector<HTMLElement>('.carousel') ?? spriteEl.value;
  const r = pages?.getBoundingClientRect();
  if (!r || r.width === 0 || r.height === 0) return null;
  const padX = r.width * 0.018;
  const padY = r.height * 0.025;
  return {
    left: r.left - padX,
    top: r.top - padY,
    width: r.width + padX * 2,
    height: r.height + padY * 2,
  };
}

async function playOpenAnimation() {
  if (typeof window === 'undefined' || !spriteEl.value || !overlayEl.value) return;
  if (typeof spriteEl.value.animate !== 'function') return;
  // Mesma decisão da virada de página: a abertura toca mesmo com movimento reduzido (é a resposta
  // ao clique), mas sem o voo da estante até o centro: o tomo surge no lugar e só abre e folheia
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const spread = spreadBox();
  if (!spread) return;

  stopOpening();
  opening.value = true;
  await nextTick();
  const stage = openingEl.value;
  const tome = stage?.querySelector<HTMLElement>('.bo-book');
  const cover = stage?.querySelector<HTMLElement>('.bo-cover');
  const shadow = stage?.querySelector<HTMLElement>('.bo-shadow');
  const glint = stage?.querySelector<HTMLElement>('.bo-glint');
  if (!stage || !tome || !cover || !shadow || !glint || !spriteEl.value || !overlayEl.value) {
    opening.value = false;
    return;
  }

  // Fechado, o livro ocupa a metade direita do livro aberto: a capa, ao abrir, cobre a esquerda
  const closed: Box = { ...spread, left: spread.left + spread.width / 2, width: spread.width / 2 };
  Object.assign(tome.style, px(closed));
  stage.style.setProperty('--cover-w', `${closed.width}px`);
  Object.assign(shadow.style, px({ ...spread, top: spread.top + spread.height * 0.06 }));
  Object.assign(glint.style, px(spread));
  stage.style.perspectiveOrigin = `${closed.left}px ${spread.top + spread.height / 2}px`;

  // Fundo escurece; o livro real só aparece quando o tomo termina de abrir
  overlayEl.value.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
  spriteEl.value.animate(
    [{ opacity: 0 }, { opacity: 0, offset: T.fadeAt / OPEN_TOTAL }, { opacity: 1 }],
    { duration: OPEN_TOTAL, easing: 'ease-out' },
  );

  // 1) Sai da estante: da capa clicada (lombada estreita) até a frente, crescendo e girando
  const from =
    !reduced && props.origin && props.origin.width > 0 && props.origin.height > 0 ? props.origin : null;
  const start = from
    ? `translate(${from.left + from.width / 2 - (closed.left + closed.width / 2)}px, ${
        from.top + from.height / 2 - (closed.top + closed.height / 2)
      }px) scale(${from.width / closed.width}, ${from.height / closed.height}) rotateY(40deg) rotateZ(-5deg)`
    : reduced
      ? 'scale(0.97)'
      : 'translateY(30px) scale(0.85) rotateY(18deg)';
  tome.animate(
    [
      { transform: start, opacity: from ? 1 : 0 },
      { transform: 'translateY(-12px) scale(1.03) rotateY(8deg)', opacity: 1, offset: 0.72 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: T.fly, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)', fill: 'backwards' },
  );

  // 2) A capa abre pela lombada; a face de couro escurece ao virar e a guarda clareia ao assentar
  const turn = (z: number, mid: string) => [
    { transform: `rotateY(0deg) translateZ(${z}px)` },
    { transform: `rotateY(-95deg) ${mid} translateZ(${z}px)`, offset: 0.5 },
    { transform: `rotateY(-180deg) translateZ(${z}px)` },
  ];
  const coverTiming = {
    duration: T.cover,
    delay: T.coverAt,
    easing: 'cubic-bezier(0.5, 0.05, 0.25, 1)',
    fill: 'both' as FillMode,
  };
  cover.animate(turn(4, ''), coverTiming);
  cover
    .querySelector<HTMLElement>('.bo-cover-front')
    ?.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(0.55)' }], coverTiming);
  cover
    .querySelector<HTMLElement>('.bo-cover-back')
    ?.animate([{ filter: 'brightness(0.5)' }, { filter: 'brightness(1)' }], coverTiming);
  shadow.animate(
    [
      { opacity: 0, transform: 'scaleX(0.5)' },
      { opacity: 1, transform: 'scaleX(1)' },
    ],
    { ...coverTiming, easing: 'ease-out' },
  );
  later(T.coverAt + 80, playPaperFlipSound);

  // 3) Folhas viram em sequência (curvam um pouco no meio da volta)
  stage.querySelectorAll<HTMLElement>('.bo-leaf').forEach((leaf, i) => {
    const timing = {
      duration: T.leaf,
      delay: T.leavesAt + i * T.leafGap,
      easing: 'cubic-bezier(0.45, 0.05, 0.3, 1)',
      fill: 'both' as FillMode,
    };
    leaf.animate(turn(3 - i * 0.8, 'skewY(-5deg)'), timing);
    leaf.animate(
      [
        { filter: 'brightness(1)' },
        { filter: 'brightness(0.86)', offset: 0.5 },
        { filter: 'brightness(0.97)' },
      ],
      timing,
    );
  });
  later(T.leavesAt + T.leafGap + 60, playPaperFlipSound);

  // 4) Brilho dourado atravessa as páginas e o tomo se funde ao livro real
  glint.animate(
    [
      { opacity: 0, backgroundPosition: '130% 0' },
      { opacity: 1, offset: 0.35 },
      { opacity: 0, backgroundPosition: '-30% 0' },
    ],
    { duration: 520, delay: T.fadeAt - 260, easing: 'ease-in-out', fill: 'both' },
  );
  // O tomo sai de cena quando termina de se fundir (cancelado se o livro fechar antes)
  const fusion = stage.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: T.fade,
    delay: T.fadeAt,
    easing: 'ease-in',
    fill: 'forwards',
  });
  fusion.onfinish = () => {
    opening.value = false;
  };
}

const { current, isFirst, isLast, goTo, next, prev } = useGrimoireBook();

/** Atalho de uma página para outra (ex.: "Corrigir" na capa) */
const goToChapter = (id: string) => {
  const index = chapterIndex(id);
  if (index >= 0) goTo(index);
};

const hasPlanning = computed(() => hasProjectPlanning(props.project));
const activeChapter = computed(() => GRIMOIRE_CHAPTERS[current.value]!);

// Conteúdo exibido: acompanha `current`, mas ao trocar de página só muda no meio da virada
const displayedIndex = ref(0);
const displayedChapter = computed(() => GRIMOIRE_CHAPTERS[displayedIndex.value]!);
const activeComponent = computed(() => CHAPTER_COMPONENTS[displayedChapter.value.id]);
const contentEl = ref<HTMLElement | null>(null);

// A folha do sprite traz quadros da animação de virar página (aba de papel acima do livro).
// Parado, o livro mostra o quadro limpo (o primeiro); a animação só roda ao trocar de página.
const SPRITE_COLUMNS = 5;
const CLEAN_FRAME = 0;
const PAGE_TURN_STEP_MS = 45;
const PAGE_TURN_FRAMES = [0, 1, 2, 3, 4, 5, 6];
const spriteFramePosition = computed(() => '0px 0px');

function spriteFrameAt(frame: number, tw: number, th: number): string {
  return `${-(frame % SPRITE_COLUMNS) * tw}px ${-Math.floor(frame / SPRITE_COLUMNS) * th}px`;
}

/**
 * Vira a página: percorre os quadros da folha de `from` até `to` e volta ao quadro limpo.
 * Devolve a duração em ms (0 se a animação não pôde tocar).
 */
function playPageTurn(from: number, to: number): number {
  if (from === to || typeof window === 'undefined') return 0;
  // Decisão do produto: a virada toca mesmo com movimento reduzido. É curta (0,7 s), só troca
  // quadros do livro (sem deslocamento) e é a resposta visual à ação do usuário.
  const sprite = spriteEl.value?.querySelector<HTMLElement>('.sprite');
  if (!sprite || typeof sprite.animate !== 'function') return 0;

  const tw = sprite.offsetWidth;
  const th = sprite.offsetHeight;
  // A folha tem 7 quadros da virada (0 a 6): avançar percorre de 0 a 6, voltar de 6 a 0
  const frames = to > from ? [...PAGE_TURN_FRAMES] : [...PAGE_TURN_FRAMES].reverse();

  const keyframes: Keyframe[] = frames.map((frame, i) => ({
    backgroundPosition: spriteFrameAt(frame, tw, th),
    offset: i / frames.length,
    easing: 'steps(1, end)',
  }));
  keyframes.push({ backgroundPosition: spriteFrameAt(CLEAN_FRAME, tw, th), offset: 1 });

  const duration = frames.length * PAGE_TURN_STEP_MS;
  sprite.animate(keyframes, { duration, fill: 'none' });
  return duration;
}

let contentAnimation: Animation | null = null;
let swapTimer: number | null = null;

function cancelContentTransition() {
  if (swapTimer !== null) window.clearTimeout(swapTimer);
  swapTimer = null;
  contentAnimation?.cancel();
  contentAnimation = null;
}

/**
 * Conteúdo da página acompanha a virada: o conteúdo atual some no começo, a página nova
 * entra no meio da virada e aparece até o fim. Sem animação, troca na hora.
 */
function revealPage(to: number, duration: number) {
  cancelContentTransition();
  const el = contentEl.value;
  if (!el || duration <= 0 || typeof el.animate !== 'function') {
    displayedIndex.value = to;
    return;
  }

  const fadeOutMs = duration * 0.3;
  const swapAtMs = duration * 0.45;
  const fadeInMs = duration * 0.55;

  contentAnimation = el.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: fadeOutMs,
    easing: 'ease-in',
    fill: 'forwards',
  });

  swapTimer = window.setTimeout(async () => {
    swapTimer = null;
    displayedIndex.value = to;
    await nextTick();
    contentAnimation?.cancel();
    contentAnimation = el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: fadeInMs,
      easing: 'ease-out',
    });
  }, swapAtMs);
}

// Troca de página (setas, teclado ou fitas): vira a página e revela o conteúdo novo junto.
// Ao abrir o livro, posiciona direto, sem animação.
let skipPageTurn = false;
watch(current, (to, from) => {
  if (skipPageTurn || !props.isOpen) {
    cancelContentTransition();
    displayedIndex.value = to;
    return;
  }
  revealPage(to, playPageTurn(from, to));
});

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

function onWindowKeydown(event: KeyboardEvent) {
  // uma janela aberta por cima (uma nota, por exemplo) trata as teclas dela
  if (document.querySelector('.v-overlay--active')) return;
  const action = grimoireKeyAction(event.key);
  if (!action) return;

  if (action === 'close') {
    event.preventDefault();
    close();
    return;
  }

  // Setas não trocam de página enquanto o usuário digita em um campo
  if (isTypingTarget(event.target)) return;

  event.preventDefault();
  if (action === 'prev') prev();
  else next();
}

// Mantém o foco dentro do livro (dialog modal)
function onDialogKeydown(event: KeyboardEvent) {
  if (event.key !== 'Tab' || !containerEl.value) return;

  const items = Array.from(containerEl.value.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  if (items.length === 0) {
    event.preventDefault();
    return;
  }

  // `items` nunca é vazio aqui (o caso vazio saiu antes)
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const active = document.activeElement;
  const insideDialog = active instanceof HTMLElement && containerEl.value.contains(active);

  if (event.shiftKey && (active === first || !insideDialog)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !insideDialog)) {
    event.preventDefault();
    first.focus();
  }
}

function close() {
  emit('close');
}

function openEditor(chapter: number) {
  emit('open-editor', chapter);
}

watch(
  () => props.isOpen,
  async (open) => {
    if (typeof window === 'undefined') return;

    if (open) {
      returnFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      // Posiciona na etapa inicial sem animar a virada de página
      skipPageTurn = true;
      goTo(clampChapter(props.initialChapter, TOTAL_CHAPTERS));
      cancelContentTransition();
      displayedIndex.value = current.value;
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', onWindowKeydown);
      await nextTick();
      skipPageTurn = false;
      playOpenAnimation();
      closeBtn.value?.focus();
      return;
    }

    stopOpening();
    document.body.style.overflow = '';
    window.removeEventListener('keydown', onWindowKeydown);
    // Esc / botão devolvem o foco ao livro que estava selecionado
    const target = returnFocusEl;
    returnFocusEl = null;
    await nextTick();
    if (target && document.contains(target)) target.focus();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (typeof window === 'undefined') return;
  cancelContentTransition();
  stopOpening();
  window.removeEventListener('keydown', onWindowKeydown);
  document.body.style.overflow = '';
});
</script>

<style scoped src="./GrimoireBookViewer.css"></style>
