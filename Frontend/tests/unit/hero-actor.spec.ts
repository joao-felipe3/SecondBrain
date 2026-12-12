import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import {
  COMBAT_STATE_MAP,
  REACTIONS,
  actorForCombat,
  actorStateOf,
  deriveActorParams,
  reactionForGain,
  type CombatState,
} from '~/features/hero/composables/heroActor';
import { heroBodyParams } from '~/features/hero/composables/useWellbeing';
import { useHeroActorStore } from '~/stores/heroActor';
import { usePlayerStore } from '~/stores/player';
import { useHeroReactions } from '~/features/hero/composables/useHeroReactions';

// o pomodoro de verdade é um estado reativo compartilhado: o mock também precisa ser reativo
vi.mock('~/composables/usePomodoro', async () => {
  const { ref } = await import('vue');
  const isRunning = ref(false);
  const state = ref({ kind: 'focus' });
  return { usePomodoro: () => ({ isRunning, state }), __pomodoro: { isRunning, state } };
});
const pomodoro = (
  (await import('~/composables/usePomodoro')) as unknown as {
    __pomodoro: { isRunning: { value: boolean }; state: { value: { kind: string } } };
  }
).__pomodoro;

describe('ator do herói', () => {
  it('junta o corpo com o foco, tudo entre 0 e 1', () => {
    const body = heroBodyParams(0.4, 0.2);
    expect(deriveActorParams(body, false)).toEqual({ ...body, foco: 0 });
    expect(deriveActorParams(body, true).foco).toBe(1);
  });

  it('dá nome ao estado: foco primeiro, depois cansaço e ânimo', () => {
    expect(actorStateOf({ cansaco: 0, animo: 0, foco: 0 })).toBe('idle');
    expect(actorStateOf({ cansaco: 0.9, animo: 0, foco: 1 })).toBe('focus');
    expect(actorStateOf({ cansaco: 0.9, animo: 0, foco: 0 })).toBe('tired');
    expect(actorStateOf({ cansaco: 0, animo: 0.8, foco: 0 })).toBe('energized');
  });

  it('cada ganho do razão vira a reação certa, e o que não merece gesto vira nada', () => {
    expect(reactionForGain('task-completed')).toBe('task-done');
    expect(reactionForGain('task')).toBe('task-done');
    expect(reactionForGain('focus-session')).toBe('focus-done');
    expect(reactionForGain('achievement')).toBe('cheer');
    expect(reactionForGain('adjustment')).toBeNull();
  });

  it('toda reação tem entrada na tabela', () => {
    for (const kind of ['task-done', 'focus-done', 'level-up', 'cheer'] as const)
      expect(REACTIONS[kind]).toBeDefined();
  });

  it('os estados de combate da Fase 10 já têm tradução; os sem arte avisam e caem num estado existente', () => {
    const states: CombatState[] = ['IDLE', 'CHARGING', 'FLOW_STATE', 'INTERRUPTED'];
    expect(Object.keys(COMBAT_STATE_MAP).sort()).toEqual([...states].sort());
    expect(actorForCombat('CHARGING').actor).toBe('focus');
    expect(actorForCombat('FLOW_STATE').gesture).toBe('animado');
    const interrupted = actorForCombat('INTERRUPTED');
    expect(interrupted.pendingArt).toBe(false);
    expect(interrupted.gesture).toBeNull();
    expect(interrupted.actor).toBe('tired');
  });
});

describe('store do ator', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('a mesma reação seguida dispara de novo (o seq muda)', () => {
    const actor = useHeroActorStore();
    actor.react('task-done');
    const first = actor.lastReaction!.seq;
    actor.react('task-done');
    expect(actor.lastReaction!.seq).toBe(first + 1);
    expect(actor.lastReaction!.gesture).toBe('animado');
  });
});

describe('reações do app', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    pomodoro.isRunning.value = false;
    pomodoro.state.value = { kind: 'focus' };
  });

  const gain = (source: string, id: string) => ({ source, sourceId: id, amount: 10, label: '', at: '' });

  it('a primeira leitura do servidor não dispara; os ganhos novos depois dela, uma vez só', async () => {
    const player = usePlayerStore();
    const actor = useHeroActorStore();
    const stop = useHeroReactions();

    player.applyView({
      level: 1,
      xp: 0,
      xpForNext: 100,
      totalXp: 0,
      recent: [gain('task-completed', 'a')],
    } as never);
    await nextTick();
    expect(actor.lastReaction).toBeNull();

    player.applyView({
      level: 1,
      xp: 10,
      xpForNext: 100,
      totalXp: 10,
      recent: [gain('task-completed', 'b'), gain('task-completed', 'a')],
    } as never);
    await nextTick();
    expect(actor.lastReaction?.kind).toBe('task-done');
    const seq = actor.lastReaction!.seq;

    // o mesmo ganho de novo não reage
    player.applyView({
      level: 1,
      xp: 10,
      xpForNext: 100,
      totalXp: 10,
      recent: [gain('task-completed', 'b'), gain('task-completed', 'a')],
    } as never);
    await nextTick();
    expect(actor.lastReaction!.seq).toBe(seq);
    stop();
  });

  it('subir de nível reage', async () => {
    const player = usePlayerStore();
    const actor = useHeroActorStore();
    const stop = useHeroReactions();
    player.leveledUpTo = 2;
    await nextTick();
    expect(actor.lastReaction?.kind).toBe('level-up');
    stop();
  });

  it('o foco em andamento deixa o herói concentrado, e a pausa o libera', async () => {
    const actor = useHeroActorStore();
    const stop = useHeroReactions();
    expect(actor.focusing).toBe(false);
    pomodoro.isRunning.value = true;
    await nextTick();
    expect(actor.focusing).toBe(true);
    pomodoro.state.value = { kind: 'short-break' };
    await nextTick();
    expect(actor.focusing).toBe(false);
    stop();
  });
});
