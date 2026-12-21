<template>
  <div class="skill-tree">
    <div v-if="loading" class="text-caption">Carregando árvore de habilidades…</div>
    <template v-else-if="tree">
      <div class="skill-header">
        <div>
          <strong v-if="tree.nodes.every((n) => n.unlocked)">Árvore completa</strong>
          <strong v-else>Pontos disponíveis: {{ tree.availablePoints }}</strong>
          <span class="text-caption ml-2">Nível {{ tree.level }} ({{ tree.totalPoints }} pts)</span>
        </div>
        <div class="text-caption">
          Evidência real: {{ tree.evidence.deepQuests }} Quests profundas ·
          {{ tree.evidence.makerBlocks }} Blocos Maker · {{ tree.evidence.activeDays }} dias ativos
        </div>
      </div>

      <div class="skill-branches">
        <section v-for="branch in branches" :key="branch.id" class="skill-branch">
          <h4 class="branch-title">{{ branch.label }}</h4>
          <div
            v-for="node in branch.nodes"
            :key="node.id"
            class="skill-node"
            :class="{
              'is-unlocked': node.unlocked,
              'is-ready': node.canUnlock,
              'is-locked': !node.unlocked && !node.canUnlock,
            }"
          >
            <div class="node-head">
              <strong>{{ node.name }}</strong>
              <span v-if="node.unlocked" class="node-status is-active">Ativa</span>
              <span v-else-if="node.canUnlock" class="node-status is-open">Desbloqueável</span>
              <span v-else class="node-status">Bloqueada</span>
            </div>
            <p class="node-desc">{{ node.description }}</p>
            <p class="node-req">{{ requirementText(node) }}</p>
            <button
              v-if="!node.unlocked"
              type="button"
              class="node-btn"
              :disabled="!node.canUnlock || unlockingId === node.id"
              @click="unlock(node.id)"
            >
              {{ unlockingId === node.id ? 'Desbloqueando…' : 'Desbloquear (1 pt)' }}
            </button>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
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

const props = defineProps<{
  initialTree?: SkillTreeSnapshot | null;
}>();

const { get, post } = useApiFetch();
const tree = ref<SkillTreeSnapshot | null>(props.initialTree ?? null);
const loading = ref(false);
const unlockingId = ref<string | null>(null);

const branches = computed(() => {
  if (!tree.value) return [];
  const order: Array<{ id: SkillNodeView['branch']; label: string }> = [
    { id: 'focus', label: 'Foco' },
    { id: 'execution', label: 'Execução' },
    { id: 'consistency', label: 'Consistência' },
  ];
  return order.map((b) => ({
    ...b,
    nodes: tree.value!.nodes.filter((n) => n.branch === b.id),
  }));
});

function requirementText(node: SkillNodeView): string {
  if (!tree.value) return '';
  const ev = tree.value.evidence;
  const parts: string[] = [];
  if (node.evidence.minDeepQuests) {
    parts.push(
      `Quests profundas: ${Math.min(ev.deepQuests, node.evidence.minDeepQuests)}/${node.evidence.minDeepQuests}`,
    );
  }
  if (node.evidence.minMakerBlocks) {
    parts.push(
      `Blocos Maker: ${Math.min(ev.makerBlocks, node.evidence.minMakerBlocks)}/${node.evidence.minMakerBlocks}`,
    );
  }
  if (node.evidence.minActiveDays) {
    parts.push(
      `Dias ativos: ${Math.min(ev.activeDays, node.evidence.minActiveDays)}/${node.evidence.minActiveDays}`,
    );
  }
  return parts.join(' · ');
}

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
  unlockingId.value = skillId;
  try {
    const userId = encodeURIComponent(getUserId());
    tree.value = await post<SkillTreeSnapshot>(`/character/${userId}/skills/unlock`, { skillId });
  } finally {
    unlockingId.value = null;
  }
}

onMounted(() => {
  if (!tree.value) void fetchTree();
});
</script>

<style scoped>
.skill-header {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
}
.skill-branches {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 12px;
}
.branch-title {
  font-size: 0.9rem;
  font-weight: 700;
  margin-bottom: 8px;
}
.skill-node {
  border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: 8px;
  padding: 10px;
  margin-bottom: 8px;
}
.skill-node.is-unlocked {
  border-color: rgba(34, 197, 94, 0.5);
  background: rgba(34, 197, 94, 0.08);
}
.skill-node.is-ready {
  border-color: rgba(245, 158, 11, 0.6);
}
.node-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.node-status {
  font-size: 0.7rem;
  opacity: 0.85;
}
.node-desc,
.node-req {
  font-size: 0.78rem;
  margin: 4px 0;
  opacity: 0.9;
}
.node-btn {
  margin-top: 4px;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
  background: rgba(245, 158, 11, 0.2);
  border: 1px solid rgba(245, 158, 11, 0.5);
}
.node-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
