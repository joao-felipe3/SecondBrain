<template>
  <!-- "Como o jogo funciona" (itens 21 e 22): cada mecânica, o que ela usa da motivação (Octalysis), se é White Hat ou
       Black Hat e como desligar. Lê o mapa e as regras do servidor; nada aqui é decidido no cliente. -->
  <v-dialog
    :model-value="modelValue"
    max-width="860"
    content-class="game-guide-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="modelValue" class="gg-scroll" role="dialog" aria-label="Como o jogo funciona">
      <ScrollPanel title="Como o jogo funciona" subtitle="regras às claras" @close="close">
        <p v-if="loading && !map" class="gg-empty">Desenrolando o pergaminho…</p>
        <p v-else-if="failed" class="gg-empty">
          Não foi possível carregar as regras agora. Tente de novo em instantes.
        </p>
        <template v-else-if="map">
          <section class="gg-section" aria-label="Princípios">
            <h3>Princípios</h3>
            <ul class="gg-principles">
              <li>Nada aqui usa IA: XP, moedas, vida e conquistas vêm de regras fixas e visíveis.</li>
              <li>Fazer algo difícil e com foco vale mais que muitas tarefas triviais.</li>
              <li>
                Primeiro o que faz bem (progresso, significado, criatividade). O que pressiona (perda,
                surpresa) é pouco, explicado e pode ser desligado.
              </li>
              <li>
                Você pode pausar ou desligar o jogo a qualquer hora nas configurações; nada se perde.
              </li>
            </ul>
            <p class="gg-balance">
              <strong>{{ map.balance.white }}</strong> mecânicas que motivam pelo progresso (White Hat) e
              <strong>{{ map.balance.black }}</strong> que pressionam (Black Hat).
            </p>
          </section>

          <section class="gg-section" aria-label="Mecânicas">
            <h3>Mecânicas</h3>
            <ul class="gg-mechanics">
              <li v-for="mechanic in map.mechanics" :key="mechanic.id" class="gg-mechanic">
                <div class="gg-mechanic-head">
                  <strong>{{ mechanic.name }}</strong>
                  <span class="gg-hat" :class="`is-${mechanic.hat}`">
                    {{ mechanic.hat === 'white' ? 'White Hat' : 'Black Hat' }}
                  </span>
                </div>
                <p>{{ mechanic.description }}</p>
                <p class="gg-meta">
                  <span>Motivação: {{ driveNames(mechanic.drives) }}</span>
                  <span>Intensidade: {{ INTENSITY[mechanic.intensity] }}</span>
                  <span v-if="mechanic.brain && BRAIN[mechanic.brain]">{{ BRAIN[mechanic.brain] }}</span>
                </p>
                <p class="gg-off"><em>Como desligar:</em> {{ mechanic.howToTurnOff }}</p>
              </li>
            </ul>
          </section>

          <section v-if="rules" class="gg-section" aria-label="Tabela das regras">
            <h3>Tabela das regras (versão {{ rules.version }})</h3>
            <ul class="gg-rules">
              <li v-for="row in ruleRows" :key="row.label">
                <span>{{ row.label }}</span>
                <strong>{{ row.value }}</strong>
              </li>
            </ul>
          </section>
        </template>

        <template #footer>
          <button type="button" class="gg-close" @click="close">Fechar</button>
        </template>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import { useApiFetch } from '~/composables/useApiFetch';

interface Mechanic {
  id: string;
  name: string;
  description: string;
  drives: number[];
  hat: 'white' | 'black';
  intensity: 'low' | 'medium' | 'high';
  howToTurnOff: string;
  brain?: 'left' | 'right' | 'both' | 'none';
}
interface MotivationMap {
  version: number;
  coreDrives: Record<string, string>;
  balance: { white: number; black: number };
  mechanics: Mechanic[];
}
interface Rules {
  version: number;
  tuning: Record<string, number>;
}

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const INTENSITY = { low: 'baixa', medium: 'média', high: 'alta' } as const;
/** Octalysis: Left Brain = motivação extrínseca (lógica, posse); Right Brain = intrínseca (criatividade, curiosidade). */
const BRAIN: Record<string, string> = {
  left: 'Left Brain (extrínseca)',
  right: 'Right Brain (intrínseca)',
  both: 'Left e Right Brain',
};

const { get } = useApiFetch();
const map = ref<MotivationMap | null>(null);
const rules = ref<Rules | null>(null);
const loading = ref(false);
const failed = ref(false);

const close = () => emit('update:modelValue', false);

const driveNames = (drives: number[]) =>
  drives.map((d) => map.value?.coreDrives?.[String(d)] ?? `Core Drive ${d}`).join(', ');

/** As regras em linguagem de gente (só as que o usuário sente no dia a dia). */
const ruleRows = computed(() => {
  const t = rules.value?.tuning ?? {};
  const rows: Array<{ label: string; value: string }> = [];
  const add = (label: string, value: unknown, suffix = '') => {
    if (typeof value === 'number') rows.push({ label, value: `${value}${suffix}` });
  };
  add('XP de qualquer tarefa concluída', t.taskBaseXp);
  add('XP a mais por ponto de dificuldade', t.xpPerDifficulty);
  add('XP a mais por ponto de prioridade', t.xpPerPriority);
  add('XP a mais por pomodoro feito na tarefa', t.xpPerPomodoroDone);
  if (typeof t.keyTaskBonus === 'number') {
    rows.push({
      label: 'Bônus de tarefa-chave (marco ou onda)',
      value: `+${Math.round(t.keyTaskBonus * 100)}%`,
    });
  }
  add('Tarefas triviais por dia com valor cheio', t.trivialFreePerDay);
  add('XP por minuto de foco completo', t.focusXpPerMinute);
  add('XP para o nível 2 (cada nível pede mais)', t.levelStepXp);
  add('Vida máxima', t.maxHp, ' HP');
  return rows;
});

const load = async () => {
  loading.value = true;
  failed.value = false;
  try {
    const [m, r] = await Promise.all([
      get<MotivationMap>('/game/motivation-map'),
      get<Rules>('/game/rules'),
    ]);
    map.value = m;
    rules.value = r;
  } catch (error) {
    failed.value = true;
    console.error('Falha ao carregar as regras do jogo:', error);
  } finally {
    loading.value = false;
  }
};

watch(
  () => props.modelValue,
  (open) => {
    if (open && !map.value) void load();
  },
  { immediate: true },
);
</script>

<style>
.game-guide-dialog-content {
  height: min(90vh, 900px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}

@media (max-width: 600px) {
  .game-guide-dialog-content {
    margin: 8px !important;
    max-width: calc(100vw - 16px) !important;
    height: calc(100dvh - 16px);
  }
}
</style>

<style scoped>
.gg-scroll {
  height: 100%;
}

.gg-empty {
  margin: 2rem 0;
  text-align: center;
  font-style: italic;
}

.gg-section {
  margin-bottom: 1.4rem;
}

.gg-section h3 {
  margin: 0 0 0.6rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.15rem;
}

.gg-principles {
  margin: 0;
  padding-left: 1.2rem;
  line-height: 1.6;
}

.gg-balance {
  margin: 0.6rem 0 0;
}

.gg-mechanics {
  display: grid;
  gap: 0.8rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gg-mechanic {
  padding: 0.7rem 0.9rem;
  border-left: 3px solid rgba(120, 70, 20, 0.45);
  background: rgba(120, 70, 20, 0.06);
}

.gg-mechanic p {
  margin: 0.25rem 0 0;
  line-height: 1.5;
}

.gg-mechanic-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}

.gg-hat {
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.gg-hat.is-white {
  color: hsl(145, 45%, 22%);
  background: hsla(145, 45%, 40%, 0.16);
}

.gg-hat.is-black {
  color: hsl(355, 55%, 28%);
  background: hsla(355, 55%, 40%, 0.14);
}

.gg-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1.2rem;
  font-size: 0.9rem;
  opacity: 0.85;
}

.gg-off {
  font-size: 0.92rem;
}

.gg-rules {
  margin: 0;
  padding: 0;
  list-style: none;
}

.gg-rules li {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.35rem 0;
  border-bottom: 1px dotted rgba(92, 58, 30, 0.35);
}

.gg-close {
  padding: 0.45rem 1.1rem;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 6px;
  background: transparent;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
  cursor: pointer;
}
</style>
