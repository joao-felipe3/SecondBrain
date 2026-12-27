<template>
  <!-- Habilidades: um caminho por linha e, embaixo, só a escolhida: o que ela faz, o que falta e o botão -->
  <section aria-labelledby="hero-skills-title">
    <div class="section-head">
      <h3 id="hero-skills-title" class="section-title">Habilidades</h3>
      <span v-if="tree" class="note">
        <template v-if="tree.nodes.every((n) => n.unlocked)">Árvore completa</template>
        <template v-else>
          Pontos disponíveis: <strong>{{ tree.availablePoints }}</strong>
        </template>
      </span>
    </div>
    <p v-if="loading" class="note" role="status">Carregando as habilidades…</p>
    <template v-else-if="tree && selected">
      <div class="branches">
        <div v-for="branch in branches" :key="branch.id" class="branch">
          <h4 class="branch-name">{{ branch.label }}</h4>
          <ol class="path">
            <li v-for="node in branch.nodes" :key="node.id" :class="`is-${stateOf(node)}`">
              <button
                type="button"
                class="skill-node"
                :aria-pressed="selected.id === node.id"
                :aria-label="`${node.name}, ${STATES[stateOf(node)].toLowerCase()}`"
                aria-controls="hero-skill-detail"
                @click="choose(node.id)"
              >
                {{ node.name }}
              </button>
            </li>
          </ol>
        </div>
      </div>

      <div id="hero-skill-detail" ref="detail" class="node-detail" :class="`is-${stateOf(selected)}`">
        <p>
          <strong>{{ selected.name }}</strong>
          <span class="node-status">{{ STATES[stateOf(selected)] }}</span
          ><br />
          {{ selected.description }}
          <small v-if="requirement">{{ requirement }}</small>
        </p>
        <button
          v-if="!selected.unlocked"
          type="button"
          class="btn node-btn"
          :disabled="!selected.canUnlock || unlocking"
          @click="unlock(selected.id)"
        >
          {{ unlocking ? 'Desbloqueando…' : 'Desbloquear (1 pt)' }}
        </button>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { isPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';

export interface SkillNodeView {
  id: string;
  branch: 'focus' | 'execution' | 'consistency';
  branchLabel: string;
  name: string;
  description: string;
  requires?: string;
  evidence: { minDeepQuests?: number; minMakerBlocks?: number; minActiveDays?: number };
  unlocked: boolean;
  prereqMet: boolean;
  evidenceMet: boolean;
  canUnlock: boolean;
}

export interface SkillTreeSnapshot {
  version: number;
  level: number;
  totalPoints: number;
  availablePoints: number;
  unlockedSkillIds: string[];
  evidence: { deepQuests: number; makerBlocks: number; activeDays: number };
  nodes: SkillNodeView[];
}

const STATES = { active: 'Ativa', ready: 'Desbloqueável', locked: 'Bloqueada' };

const props = defineProps<{
  initialTree?: SkillTreeSnapshot | null;
}>();

const { get, post } = useApiFetch();
const tree = ref<SkillTreeSnapshot | null>(props.initialTree ?? null);
const loading = ref(false);
const unlocking = ref(false);
const chosen = ref<string | null>(null);

const branches = computed(() => {
  const order: Array<{ id: SkillNodeView['branch']; label: string }> = [
    { id: 'focus', label: 'Foco' },
    { id: 'execution', label: 'Execução' },
    { id: 'consistency', label: 'Consistência' },
  ];
  return order.map((b) => ({
    ...b,
    nodes: tree.value?.nodes.filter((n) => n.branch === b.id) ?? [],
  }));
});

const stateOf = (node: SkillNodeView): keyof typeof STATES =>
  node.unlocked ? 'active' : node.canUnlock ? 'ready' : 'locked';

/** Sem escolha, a que já dá para desbloquear; senão, a próxima que falta. */
const selected = computed(() => {
  const nodes = tree.value?.nodes ?? [];
  return (
    nodes.find((n) => n.id === chosen.value) ??
    nodes.find((n) => n.canUnlock) ??
    nodes.find((n) => !n.unlocked) ??
    nodes[0]
  );
});

const detail = ref<HTMLElement | null>(null);
/** No celular o detalhe fica abaixo dos doze nós: a escolha leva até ele. */
function choose(id: string) {
  chosen.value = id;
  if (isPhoneLayout()) void nextTick(() => detail.value?.scrollIntoView({ block: 'nearest' }));
}

const requirement = computed(() => {
  const need = selected.value?.evidence;
  const have = tree.value?.evidence;
  if (!need || !have) return '';
  const rows: [string, number, number | undefined][] = [
    ['Tarefas difíceis ou longas', have.deepQuests, need.minDeepQuests],
    ['Blocos Maker', have.makerBlocks, need.minMakerBlocks],
    ['Dias com ação', have.activeDays, need.minActiveDays],
  ];
  return rows
    .filter(([, , min]) => min)
    .map(([label, now, min]) => `${label}: ${Math.min(now, min!)}/${min}`)
    .join(' · ');
});

async function fetchTree() {
  loading.value = true;
  try {
    const userId = encodeURIComponent(getUserId());
    tree.value = await get<SkillTreeSnapshot>(`/character/${userId}/skills`);
  } catch {
    // sem servidor em testes unitários
  } finally {
    loading.value = false;
  }
}

async function unlock(skillId: string) {
  // o botão some ao desbloquear; o detalhe continua na mesma habilidade
  chosen.value = skillId;
  unlocking.value = true;
  try {
    const userId = encodeURIComponent(getUserId());
    tree.value = await post<SkillTreeSnapshot>(`/character/${userId}/skills/unlock`, { skillId });
  } finally {
    unlocking.value = false;
  }
}

onMounted(() => {
  if (!tree.value) void fetchTree();
});
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.branches {
  break-inside: avoid;
}

.branch {
  display: grid;
  grid-template-columns: 6.25rem minmax(0, 1fr);
  gap: 0 0.75rem;
  align-items: center;
}

.branch + .branch {
  margin-top: 0.4rem;
}

.branch-name {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
}

.path {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 0.9rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* o traço que liga cada habilidade à anterior */
.path li {
  position: relative;
}

.path li + li::before {
  content: '';
  position: absolute;
  top: 50%;
  right: 100%;
  width: 0.9rem;
  height: 2px;
  background: var(--line);
}

.path li.is-active + li::before {
  background: hsl(38, 70%, 35%);
}

.skill-node {
  width: 100%;
  height: 100%;
  min-height: 2.6rem;
  padding: 0.2rem 0.35rem;
  font: inherit;
  font-size: 0.8rem;
  line-height: 1.2;
  color: var(--ink-soft);
  background: none;
  border: 1px solid var(--line);
  border-radius: 8px;
  cursor: pointer;
}

.is-ready .skill-node {
  font-weight: 600;
  color: var(--ink);
  background: var(--slip);
  border: 2px solid hsl(38, 70%, 35%);
}

.is-active .skill-node {
  font-weight: 600;
  color: var(--ink);
  background: linear-gradient(180deg, hsl(45, 85%, 74%), hsl(41, 78%, 62%));
  border-color: hsl(38, 70%, 35%);
}

.skill-node:hover {
  background: hsl(45, 90%, 88%);
}

.skill-node[aria-pressed='true'] {
  outline: 2px solid var(--ink);
  outline-offset: 1px;
}

.skill-node:focus-visible {
  outline: 3px solid hsl(38, 80%, 32%);
  outline-offset: 1px;
}

.node-detail {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 4rem;
  margin-top: 0.7rem;
  font-size: 0.875rem;
  line-height: 1.4;
  break-inside: avoid;
}

.node-detail p {
  margin: 0;
}

.node-detail small {
  display: block;
  font-size: 0.8rem;
  color: var(--ink-soft);
}

.node-status {
  margin-left: 0.35rem;
  padding: 0.05rem 0.45rem;
  font-size: 0.72rem;
  color: var(--ink-soft);
  border: 1px solid currentColor;
  border-radius: 999px;
}

.node-detail.is-ready .node-status {
  color: hsl(34, 85%, 26%);
}

.node-detail.is-active .node-status {
  color: hsl(125, 45%, 22%);
}

/* celular: cada caminho em duas colunas, sem os traços */
html.is-phone .branch {
  display: block;
}

html.is-phone .branch + .branch {
  margin-top: 1rem;
}

html.is-phone .path {
  grid-auto-flow: row;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
  margin-top: 0.35rem;
}

html.is-phone .path li::before {
  display: none;
}

html.is-phone .node-detail {
  scroll-margin: 64px 0 20px;
  flex-direction: column;
  align-items: stretch;
}
</style>
