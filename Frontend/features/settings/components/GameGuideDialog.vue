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
              <li v-for="principle in PRINCIPLES" :key="principle.icon">
                <span class="gg-principle-icon" aria-hidden="true">{{ principle.icon }}</span>
                <span>{{ principle.text }}</span>
              </li>
            </ul>
          </section>

          <section class="gg-section" aria-label="Equilíbrio">
            <h3>Equilíbrio do jogo</h3>
            <div class="gg-balance-bar" role="img" :aria-label="balanceLabel">
              <span class="is-white" :style="{ flexGrow: map.balance.white }">
                {{ map.balance.white }}
              </span>
              <span class="is-black" :style="{ flexGrow: map.balance.black }">
                {{ map.balance.black }}
              </span>
            </div>
            <p class="gg-balance">
              <strong>{{ map.balance.white }}</strong> mecânicas que motivam pelo progresso (White Hat) e
              <strong>{{ map.balance.black }}</strong> que pressionam (Black Hat).
            </p>
          </section>

          <section class="gg-section" aria-label="Mapa de motivação">
            <h3>O mapa dos 8 impulsos</h3>
            <p class="gg-hint">Toque num impulso para ver só as mecânicas que o usam.</p>
            <ul class="gg-drives">
              <li v-for="drive in drives" :key="drive.id">
                <button
                  type="button"
                  class="gg-drive"
                  :class="{ 'is-active': activeDrive === drive.id, 'is-empty': !drive.count }"
                  :aria-pressed="activeDrive === drive.id"
                  @click="toggleDrive(drive.id)"
                >
                  <span class="gg-drive-icon" aria-hidden="true">{{ drive.icon }}</span>
                  <span class="gg-drive-name">{{ drive.name }}</span>
                  <span class="gg-drive-count">
                    <i v-for="n in drive.white" :key="`w${n}`" class="is-white" />
                    <i v-for="n in drive.black" :key="`b${n}`" class="is-black" />
                    <em v-if="!drive.count">nenhuma</em>
                  </span>
                </button>
              </li>
            </ul>
          </section>

          <section class="gg-section" aria-label="Mecânicas">
            <h3>
              Mecânicas
              <button v-if="activeDrive" type="button" class="gg-clear" @click="activeDrive = null">
                ver todas
              </button>
            </h3>
            <ul class="gg-mechanics">
              <li
                v-for="mechanic in shownMechanics"
                :key="mechanic.id"
                class="gg-mechanic"
                :class="`is-${mechanic.hat}`"
              >
                <div class="gg-mechanic-head">
                  <strong>{{ mechanic.name }}</strong>
                  <span class="gg-hat" :class="`is-${mechanic.hat}`">
                    {{ mechanic.hat === 'white' ? 'White Hat' : 'Black Hat' }}
                  </span>
                </div>
                <p>{{ mechanic.description }}</p>
                <p class="gg-meta">
                  <span>Motivação: {{ driveNames(mechanic.drives) }}</span>
                  <span class="gg-intensity" :title="`Intensidade ${INTENSITY[mechanic.intensity]}`">
                    Intensidade: {{ INTENSITY[mechanic.intensity] }}
                    <i
                      v-for="n in 3"
                      :key="n"
                      :class="{ 'is-on': n <= INTENSITY_LEVEL[mechanic.intensity] }"
                    />
                  </span>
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
const INTENSITY_LEVEL = { low: 1, medium: 2, high: 3 } as const;

const PRINCIPLES = [
  {
    icon: '🧭',
    text: 'Nada aqui usa IA: XP, moedas, vida e conquistas vêm de regras fixas e visíveis.',
  },
  { icon: '⚔️', text: 'Fazer algo difícil e com foco vale mais que muitas tarefas triviais.' },
  {
    icon: '🌱',
    text: 'Primeiro o que faz bem (progresso, significado, criatividade). O que pressiona (perda, surpresa) é pouco, explicado e pode ser desligado.',
  },
  {
    icon: '⏸️',
    text: 'Você pode pausar ou desligar o jogo a qualquer hora nas configurações; nada se perde.',
  },
];

/** Os 8 Core Drives do Octalysis, na ordem. */
const DRIVE_ICON: Record<number, string> = {
  1: '⚔️',
  2: '🏆',
  3: '🎨',
  4: '💰',
  5: '👥',
  6: '⏳',
  7: '🎲',
  8: '🛡️',
};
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

const activeDrive = ref<number | null>(null);
const toggleDrive = (id: number) => {
  activeDrive.value = activeDrive.value === id ? null : id;
};

const balanceLabel = computed(
  () =>
    `${map.value?.balance.white ?? 0} mecânicas White Hat e ${map.value?.balance.black ?? 0} Black Hat`,
);

/** Cada impulso com quantas mecânicas o usam (verde = progresso, vermelho = pressão). */
const drives = computed(() =>
  Array.from({ length: 8 }, (_, i) => {
    const id = i + 1;
    const using = (map.value?.mechanics ?? []).filter((m) => m.drives.includes(id));
    return {
      id,
      icon: DRIVE_ICON[id],
      name: map.value?.coreDrives?.[String(id)] ?? `Impulso ${id}`,
      count: using.length,
      white: using.filter((m) => m.hat === 'white').length,
      black: using.filter((m) => m.hat === 'black').length,
    };
  }),
);

const shownMechanics = computed(() =>
  (map.value?.mechanics ?? []).filter(
    (m) => activeDrive.value === null || m.drives.includes(activeDrive.value),
  ),
);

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
  add('XP para o nível 2 (cada nível pede mais)', t.levelBaseXp);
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

<style scoped src="./GameGuideDialog.css"></style>
