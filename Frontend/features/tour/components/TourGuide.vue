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
        <p v-if="view.count" class="tour-count">Passo {{ view.count }} de 3</p>
        <p class="tour-text">{{ view.text }}</p>
        <div class="tour-actions">
          <button v-if="view.main" type="button" class="tour-main" @click="advance">
            {{ view.main }}
          </button>
          <button v-if="needsMural" type="button" class="tour-main" @click="router.push('/tasks')">
            Ir ao Mural
          </button>
          <button v-if="view.skip" type="button" class="tour-quiet" @click="advance">Pular passo</button>
          <button v-if="view.leave" type="button" class="tour-quiet" @click="endTour">
            {{ view.leave }}
          </button>
        </div>
      </div>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { endTour, loadTour, setTour, TOUR_STEPS, useTour } from '../composables/useTour';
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

const { tour } = useTour();
const { isPhone } = usePhoneLayout();
const { isIdle, state: timer } = usePomodoro();
const taskStore = useTaskStore();
const route = useRoute();
const router = useRouter();

// no computador não há um atalho em toda sala: os passos acontecem no Mural, e o balão leva até lá
const needsMural = computed(
  () =>
    !isPhone.value &&
    route.path !== '/tasks' &&
    ['create', 'focus', 'conclude'].includes(tour.value?.step ?? ''),
);

const idOf = (task: Task) => String(task._id ?? task.id ?? '');
const chosen = computed(() => taskStore.tasks.find((task) => idOf(task) === tour.value?.taskId));

interface View {
  mood: keyof typeof MOODS;
  text: string;
  count?: number;
  main?: string;
  skip?: boolean;
  leave?: string;
  /** Onde pôr o aro, em ordem de preferência. */
  targets: string[];
}

const view = computed<View | null>(() => {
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
        count: 1,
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
        count: 2,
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
        count: 2,
        text: 'O relógio está andando. Pode trabalhar sossegado: quando o tempo acabar, eu aviso.',
        main: 'Entendi',
        leave: 'Sair',
        targets: [],
      };
    case 'conclude':
      return {
        mood: 'read',
        count: 3,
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
        text: 'É isso! Criar, focar, concluir. Se quiser rever o passeio, ele fica nos Ajustes.',
        main: 'Fechar',
        targets: [],
      };
    default:
      return null;
  }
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

<style scoped>
.tour-ring {
  position: fixed;
  z-index: 5000;
  border: 3px solid #ffb02e;
  border-radius: 12px;
  box-shadow: 0 0 0 3px rgba(60, 25, 5, 0.55);
  pointer-events: none;
  animation: tour-pulse 1.2s ease-in-out infinite;
}
.tour-card {
  position: fixed;
  z-index: 5001;
  left: 16px;
  bottom: 24px;
  display: flex;
  align-items: flex-end;
  gap: 6px;
  width: min(430px, calc(100vw - 32px));
  pointer-events: none;
}
.tour-card.is-top {
  top: 16px;
  bottom: auto;
  align-items: flex-start;
}
:global(html.is-phone .tour-card) {
  left: 8px;
  bottom: calc(88px + env(safe-area-inset-bottom));
  width: calc(100vw - 16px);
}
:global(html.is-phone .tour-card.is-top) {
  top: calc(8px + env(safe-area-inset-top));
  bottom: auto;
}
.tour-mascot {
  flex: none;
  image-rendering: pixelated;
  background-repeat: no-repeat;
  animation-name: tour-frames;
  animation-iteration-count: infinite;
}
.tour-balloon {
  flex: 1;
  min-width: 0;
  padding: 10px 12px;
  background: #fff6e2;
  border: 2px solid #6a4520;
  border-radius: 14px;
  box-shadow: 0 6px 18px rgba(20, 8, 0, 0.45);
  color: #35190a;
  pointer-events: auto;
}
.tour-count {
  margin: 0 0 2px;
  color: #8a5a24;
  font-size: 0.72rem;
  font-weight: 700;
}
.tour-text {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.35;
}
.tour-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-top: 8px;
}
.tour-actions button {
  min-height: 32px;
  border-radius: 8px;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}
.tour-main {
  padding: 4px 16px;
  background: #a8431a;
  border: 1.5px solid #6a2a0c;
  color: #fff6e2;
}
.tour-quiet {
  padding: 4px 2px;
  background: none;
  border: 0;
  color: #6a4520;
  text-decoration: underline;
}
@keyframes tour-frames {
  to {
    background-position-x: var(--tour-end);
  }
}
@keyframes tour-pulse {
  50% {
    transform: scale(1.07);
  }
}
</style>
