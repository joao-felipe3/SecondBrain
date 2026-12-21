import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

export type CombatFsmState = 'IDLE' | 'CHARGING' | 'FLOW_STATE' | 'INTERRUPTED';

export interface CombatEntitySnapshot {
  id: string;
  taskId: string;
  narrativeTitle: string;
  kind: string;
  monsterType: string;
  maxHp: number;
  currentHp: number;
  status: string;
}

export interface CombatSnapshot {
  userId: string;
  taskId: string | null;
  projectId: string | null;
  entityId: string | null;
  state: CombatFsmState;
  dps: number;
  flowThresholdMinutes: number;
  energyLevel: number;
  energyRisk: string;
  focusedSeconds: number;
  damageDealt: number;
  interruptionCount: number;
  shieldUsedDay?: string | null;
  shieldUses?: number;
  focusKind: 'focus' | 'maker' | 'sprint' | null;
  startedAt: string | null;
  interruptedAt: string | null;
  gate?: { locked: boolean; reasons: string[] };
  entity: CombatEntitySnapshot | null;
}

export interface CriticalStrikeEvent {
  userId: string;
  entityId: string;
  taskId: string;
  source: 'checklist-step' | 'maker-clean' | 'github-push';
  damage: number;
  currentHp: number;
  maxHp: number;
  defeated: boolean;
}

export interface CombatInterruptedEvent {
  userId: string;
  taskId: string | null;
  entityId: string | null;
  reason: string;
  interruptionCount: number;
  at: string;
}

export const useCombatStore = defineStore('combat', () => {
  const connected = ref(false);
  const state = ref<CombatFsmState>('IDLE');
  const taskId = ref<string | null>(null);
  const projectId = ref<string | null>(null);
  const entity = ref<CombatEntitySnapshot | null>(null);
  const dps = ref(0);
  const flowThresholdMinutes = ref(16);
  const energyLevel = ref(60);
  const energyRisk = ref('normal');
  const focusedSeconds = ref(0);
  const damageDealt = ref(0);
  const interruptionCount = ref(0);
  const shieldUsedDay = ref<string | null>(null);
  /** quantas vezes o Escudo segurou nesta tela; o palco mostra o momento a cada uma */
  const shieldHolds = ref(0);
  let shieldLoaded = false;
  let shieldUses = 0;
  const gateReasons = ref<string[]>([]);
  const lastCriticalStrike = ref<CriticalStrikeEvent | null>(null);
  const lastInterrupted = ref<CombatInterruptedEvent | null>(null);

  const bossHpPercent = computed(() => {
    if (!entity.value || entity.value.maxHp <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((entity.value.currentHp / entity.value.maxHp) * 100)));
  });

  /** O Escudo segurou uma interrupção: o dia mudou depois da primeira leitura (ela só marca o que já existia). */
  function noteShield(day: string | null, uses = 0) {
    const again = day !== shieldUsedDay.value || uses > shieldUses;
    if (shieldLoaded && day && again) shieldHolds.value += 1;
    shieldUses = uses;
    shieldUsedDay.value = day;
    shieldLoaded = true;
  }

  function applySnapshot(snapshot: CombatSnapshot) {
    // resposta sem estado (erro do servidor, corpo vazio) não apaga o que está na tela
    if (!snapshot?.state) return;
    state.value = snapshot.state;
    taskId.value = snapshot.taskId;
    projectId.value = snapshot.projectId;
    entity.value = snapshot.entity;
    dps.value = snapshot.dps;
    flowThresholdMinutes.value = snapshot.flowThresholdMinutes;
    energyLevel.value = snapshot.energyLevel;
    energyRisk.value = snapshot.energyRisk;
    focusedSeconds.value = snapshot.focusedSeconds;
    damageDealt.value = snapshot.damageDealt;
    interruptionCount.value = snapshot.interruptionCount;
    noteShield(snapshot.shieldUsedDay ?? null, snapshot.shieldUses ?? 0);
    gateReasons.value = snapshot.gate?.locked ? snapshot.gate.reasons : [];
  }

  function applyDamage(payload: {
    damage: number;
    dps: number;
    state: CombatFsmState;
    currentHp: number | null;
    maxHp: number | null;
  }) {
    state.value = payload.state;
    dps.value = payload.dps;
    damageDealt.value += payload.damage;
    if (entity.value && payload.currentHp !== null) {
      entity.value = {
        ...entity.value,
        currentHp: payload.currentHp,
        status: payload.currentHp === 0 ? 'defeated' : entity.value.status,
      };
    }
  }

  function applyCriticalStrike(payload: CriticalStrikeEvent) {
    lastCriticalStrike.value = payload;
    if (entity.value && entity.value.id === payload.entityId) {
      entity.value = {
        ...entity.value,
        currentHp: payload.currentHp,
        status: payload.defeated ? 'defeated' : entity.value.status,
      };
    }
  }

  function applyInterrupted(payload: CombatInterruptedEvent) {
    lastInterrupted.value = payload;
    state.value = 'INTERRUPTED';
    dps.value = 0;
    interruptionCount.value = payload.interruptionCount;
  }

  function setConnected(value: boolean) {
    connected.value = value;
  }

  function reset() {
    connected.value = false;
    state.value = 'IDLE';
    taskId.value = null;
    projectId.value = null;
    entity.value = null;
    dps.value = 0;
    flowThresholdMinutes.value = 16;
    energyLevel.value = 60;
    energyRisk.value = 'normal';
    focusedSeconds.value = 0;
    damageDealt.value = 0;
    interruptionCount.value = 0;
    gateReasons.value = [];
    lastCriticalStrike.value = null;
    lastInterrupted.value = null;
  }

  return {
    connected,
    state,
    taskId,
    projectId,
    entity,
    dps,
    flowThresholdMinutes,
    energyLevel,
    energyRisk,
    focusedSeconds,
    damageDealt,
    interruptionCount,
    shieldUsedDay,
    shieldHolds,
    noteShield,
    gateReasons,
    lastCriticalStrike,
    lastInterrupted,
    bossHpPercent,
    applySnapshot,
    applyDamage,
    applyCriticalStrike,
    applyInterrupted,
    setConnected,
    reset,
  };
});
