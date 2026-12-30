<!--
  O passeio do Foguinho: um balão que acompanha o que a pessoa faz nas telas de verdade (criar uma missão, focar,
  concluir) e um aro no botão da vez. Não bloqueia nada: cada passo pode ser pulado, e o passeio, deixado.
-->
<template>
  <div v-if="view" class="tour">
    <span v-if="ring" class="tour-ring" :style="ring" aria-hidden="true" />
    <aside
      v-show="!formOpen"
      class="tour-card"
      :class="{ 'is-top': onTop }"
      data-tour-card
      aria-live="polite"
    >
      <span class="tour-mascot" :style="mascot" aria-hidden="true" />
      <div class="tour-balloon">
        <p v-if="view.count" class="tour-count">{{ view.count }}</p>
        <p class="tour-text">{{ view.text }}</p>
        <div class="tour-actions">
          <button
            v-if="view.main"
            type="button"
            class="tour-main"
            @click="view.onMain ? view.onMain() : advance()"
          >
            {{ view.main }}
          </button>
          <button v-if="view.goTo" type="button" class="tour-main" @click="router.push(view.goTo)">
            {{ view.goTo === '/tasks' ? 'Ir ao Mural' : 'Ir lá' }}
          </button>
          <button v-if="view.skip" type="button" class="tour-quiet" @click="advance">Pular passo</button>
          <button
            v-if="view.leave"
            type="button"
            class="tour-quiet"
            @click="view.onLeave ? view.onLeave() : endTour()"
          >
            {{ view.leave }}
          </button>
        </div>
      </div>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { CHAPTERS, type Chapter } from '../composables/chapters';
import {
  closeChapter,
  endTour,
  goToStep,
  loadTour,
  openChapter,
  setTour,
  TOUR_STEPS,
  useTour,
} from '../composables/useTour';
import { useGameOn } from '~/composables/useGameSwitch';
import { useRoute, useRouter } from 'vue-router';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { usePomodoro } from '~/composables/usePomodoro';
import { useTaskStore } from '~/stores/task';
import type { Task } from '~/models/Task';

/** As folhas do Foguinho (as mesmas poses do widget): largura e altura de um quadro e quantos são. */
const MOODS = {
  wave: [230, 360, 8],
  read: [265, 360, 8],
  tea: [230, 375, 6],
  party: [375, 365, 8],
} as const;
const HEIGHT = 96;

const { tour, chapters } = useTour();
const gameOn = useGameOn();
const { isPhone } = usePhoneLayout();
const { isIdle, state: timer } = usePomodoro();
const taskStore = useTaskStore();
const route = useRoute();
const router = useRouter();

const idOf = (task: Task) => String(task._id ?? task.id ?? '');
const chosen = computed(() => taskStore.tasks.find((task) => idOf(task) === tour.value?.taskId));

interface View {
  mood: keyof typeof MOODS;
  text: string;
  count?: string;
  main?: string;
  onMain?: () => void;
  onLeave?: () => void;
  goTo?: string;
  skip?: boolean;
  leave?: string;
  /** Onde pôr o aro, em ordem de preferência. */
  targets: string[];
}

const core = computed<View | null>(() => {
  const step = tour.value?.step;
  const phone = isPhone.value;
  const row = tour.value?.taskId ? `[data-task-id="${tour.value.taskId}"]` : null;
  switch (step) {
    case 'welcome':
      return {
        mood: 'wave',
        text: 'Oi! Eu sou o Foguinho. Quer dar uma volta comigo? Você cria uma missão, foca nela e conclui. Pode ser uma de verdade, bem pequena.',
        main: 'Vamos',
        leave: 'Agora não',
        targets: [],
      };
    case 'create':
      return {
        mood: 'read',
        count: 'Passo 1 de 3',
        text: phone
          ? 'Toque no + e em Nova Missão. Um nome já basta: preencha e salve.'
          : 'No Mural, clique em Novo Contrato. Um nome já basta: preencha e salve.',
        skip: true,
        leave: 'Sair',
        targets: [
          '[data-tour="nova-missao"]',
          '[data-tour="novo-contrato"]',
          '[data-tour="criar"]',
          'a[href="/tasks"]',
        ],
      };
    case 'focus':
      return {
        mood: 'wave',
        count: 'Passo 2 de 3',
        text: phone
          ? 'Missão no mural! Agora comece um foco nela: é só o relógio e a tarefa, sem mais nada.'
          : 'Missão no mural! Arraste para Em Andamento e toque no botão de foco do cartão.',
        skip: true,
        leave: 'Sair',
        targets: row ? [`${row} [data-tour="focar"]`, row, 'a[href="/tasks"]'] : [],
      };
    case 'running':
      return {
        mood: 'tea',
        count: 'Passo 2 de 3',
        text: 'O relógio está andando. Pode trabalhar sossegado: quando o tempo acabar, eu aviso.',
        main: 'Entendi',
        leave: 'Sair',
        targets: [],
      };
    case 'conclude':
      return {
        mood: 'read',
        count: 'Passo 3 de 3',
        text: phone
          ? 'Terminou? No Mural, toque nos três pontinhos da missão e em Cumprida.'
          : 'Terminou? No Mural, arraste a missão para a coluna das cumpridas.',
        skip: true,
        leave: 'Sair',
        targets: [
          '[data-tour="concluir"]',
          ...(row ? [`${row} [data-tour="mover"]`, row] : []),
          'a[href="/tasks"]',
        ],
      };
    case 'finale':
      return {
        mood: 'party',
        text: 'É isso! Criar, focar, concluir. Nas outras salas eu ofereço mostrar o resto, e tudo fica nos Ajustes.',
        main: 'Fechar',
        targets: [],
      };
    default:
      return null;
  }
});

/** Na ficha do herói não há rota: ela abre por cima de qualquer sala. */
const heroOpen = ref(false);
/** A sala onde o primeiro passeio acabou: ali o Foguinho não emenda outra oferta. */
const quietPath = ref('');
watch(
  () => tour.value?.step,
  (step, before) => {
    if (step === 'done' && before) quietPath.value = route.path;
  },
);

const active = computed(() => CHAPTERS.find((chapter) => chapter.id === chapters.value.active));

const offered = computed(() => {
  // só com o app carregado (sem a tela da senha) e sem o primeiro passeio no meio
  if (route.path === quietPath.value) return undefined;
  if (!taskStore.lastLoadedAt || (tour.value && tour.value.step !== 'done')) return undefined;
  if (!tour.value && !taskStore.tasks.length) return undefined;
  const here = (chapter: Chapter) => {
    if (chapter.when === 'focus') return !isIdle.value;
    if (chapter.when === 'hero') return heroOpen.value;
    if (chapter.id === 'jogo' && !gameOn.value) return false;
    return !!chapter.rooms?.includes(route.path);
  };
  return CHAPTERS.find((chapter) => !chapters.value.seen.includes(chapter.id) && here(chapter));
});

const view = computed<View | null>(() => {
  if (core.value) {
    const onBoard = ['create', 'focus', 'conclude'].includes(tour.value?.step ?? '');
    // no computador não há um atalho em toda sala: os passos acontecem no Mural, e o balão leva até lá
    return !isPhone.value && onBoard && route.path !== '/tasks'
      ? { ...core.value, goTo: '/tasks' }
      : core.value;
  }
  const chapter = active.value;
  if (chapter) {
    const index = Math.min(chapters.value.index, chapter.steps.length - 1);
    const step = chapter.steps[index]!;
    const last = index === chapter.steps.length - 1;
    return {
      mood: chapter.mood,
      count: `${chapter.title}: ${index + 1} de ${chapter.steps.length}`,
      text: (!isPhone.value && step.desktop) || step.text,
      main: last ? 'Fechar' : 'Próximo',
      onMain: () => (last ? closeChapter(chapter.id) : goToStep(index + 1)),
      leave: last ? undefined : 'Sair',
      onLeave: () => closeChapter(chapter.id),
      goTo: step.route && step.route !== route.path ? step.route : undefined,
      targets: step.targets ?? [],
    };
  }
  const offer = offered.value;
  if (!offer) return null;
  return {
    mood: 'wave',
    text: `Quer que eu mostre “${offer.title}”? São ${offer.steps.length} dicas rápidas.`,
    main: 'Mostrar',
    onMain: () => openChapter(offer.id),
    leave: 'Agora não',
    onLeave: () => closeChapter(offer.id),
    targets: [],
  };
});

const mascot = computed(() => {
  const mood = view.value?.mood ?? 'wave';
  const [width, height, frames] = MOODS[mood];
  const shown = Math.round((width / height) * HEIGHT);
  return {
    width: `${shown}px`,
    height: `${HEIGHT}px`,
    backgroundImage: `url(/sprites/tour/${mood}.webp)`,
    backgroundSize: `${shown * frames}px ${HEIGHT}px`,
    '--tour-end': `-${shown * frames}px`,
    animationTimingFunction: `steps(${frames})`,
    animationDuration: `${frames / 8}s`,
  };
});

function advance() {
  const current = tour.value;
  if (!current || current.step === 'done') return;
  const next = TOUR_STEPS[TOUR_STEPS.indexOf(current.step) + 1];
  // sem missão (o passo de criar foi pulado) não há o que focar nem concluir
  if (!next || (current.step === 'create' && !current.taskId)) {
    setTour({ step: next ? 'finale' : 'done' });
    return;
  }
  setTour({ ...current, step: next });
}

// Nunca visto e sem nenhuma missão (app novo, ou depois de recomeçar): o Foguinho se oferece.
watch(
  () => taskStore.lastLoadedAt,
  (loadedAt) => {
    if (loadedAt && !tour.value && taskStore.tasks.length === 0) setTour({ step: 'welcome' });
  },
);

// o passo de criar anota o que já existe, para reconhecer a missão nova
watch(
  () => tour.value?.step,
  async (step) => {
    if (step !== 'create' || tour.value?.known) return;
    await taskStore.loadTasks();
    if (tour.value?.step === 'create') setTour({ step, known: taskStore.tasks.map(idOf) });
  },
  { immediate: true },
);

// cada passo avança sozinho quando a pessoa faz o que ele pede
watch(
  () => {
    const current = tour.value;
    if (current?.step === 'create' && current.known) {
      const created = taskStore.tasks.find((task) => !current.known!.includes(idOf(task)));
      return created ? idOf(created) : '';
    }
    if (current?.step === 'focus') return isIdle.value ? '' : (timer.value.taskId ?? '');
    if (current?.step === 'running' || current?.step === 'conclude')
      return chosen.value?.isConcluded ? 'concluded' : '';
    return '';
  },
  (done) => {
    const step = tour.value?.step;
    if (!done) return;
    if (step === 'create') setTour({ step: 'focus', taskId: done });
    else if (step === 'focus') setTour({ step: 'running', taskId: done });
    else setTour({ step: 'finale' });
  },
);

const ring = ref<Record<string, string> | null>(null);
const onTop = ref(false);
/** Com o formulário da missão aberto o Foguinho sai da frente. */
const formOpen = ref(false);

/** O primeiro alvo que está à vista e sem nada por cima (um diálogo aberto esconde o aro). */
function findTarget(selectors: string[]) {
  for (const selector of selectors) {
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      const box = element.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const front = document.elementsFromPoint?.(x, y).find((hit) => !hit.closest('[data-tour-card]'));
      if (!front || element.contains(front)) return box;
    }
  }
  return null;
}

function place() {
  heroOpen.value = !!document.querySelector('.hero-sheet');
  if (!view.value) return;
  formOpen.value = !!document.querySelector('.contract-folio, .mural-stage.is-zoomed');
  const box = formOpen.value ? null : findTarget(view.value.targets);
  ring.value = box && {
    left: `${box.left - 5}px`,
    top: `${box.top - 5}px`,
    width: `${box.width + 10}px`,
    height: `${box.height + 10}px`,
  };
  // o balão fica do lado oposto ao do botão; com um formulário aberto, em cima, para não cobrir o Salvar
  onTop.value = box
    ? box.top > window.innerHeight * 0.55
    : !!document.querySelector('dialog[open], .v-overlay--active [role="dialog"]');
}

let timerId: ReturnType<typeof setInterval> | undefined;

onMounted(() => {
  loadTour();
  if (!tour.value) void taskStore.loadTasks();
  timerId = setInterval(place, 300);
});
onBeforeUnmount(() => clearInterval(timerId));
</script>

<style scoped src="./TourGuide.css"></style>
