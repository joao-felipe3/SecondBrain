import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import MakerBlockDialog from '~/features/pomodoro/components/MakerBlockDialog.vue';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { resetSettingsState } from '~/composables/useSettings';
import {
  openMakerBlock,
  resetMakerBlock,
  useMakerBlock,
} from '~/features/pomodoro/composables/useMakerBlock';
import { INTERRUPTION_COOLDOWN_MIN, sessionMode, windowMode } from '~/features/pomodoro/makerMode';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
// o combate é testado em combat-socket.spec; aqui só importa o que o Pomodoro manda para ele
const combat = vi.hoisted(() => ({
  connect: vi.fn(),
  refreshState: vi.fn(async () => null),
  syncFocusEvent: vi.fn(async () => undefined),
  triggerChecklistCriticalStrike: vi.fn(async () => undefined),
}));
vi.mock('~/composables/useCombatSocket', () => ({ useCombatSocket: () => combat }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-09T14:00:00.000Z'));
  setActivePinia(createPinia());
  window.localStorage.clear();
  resetPomodoroState();
  resetMakerBlock();
  resetSettingsState();
  http.post.mockReset().mockResolvedValue({});
  http.patch.mockReset().mockResolvedValue({});
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Bloco Maker (Frontend)', () => {
  it('distingue janelas e sessões entre Maker (deep work) e Manager', () => {
    expect(windowMode(20)).toBe('manager');
    expect(windowMode(29)).toBe('manager');
    expect(windowMode(30)).toBe('maker');
    expect(windowMode(90)).toBe('maker');

    expect(sessionMode('focus')).toBe('manager');
    expect(sessionMode('sprint')).toBe('manager');
    expect(sessionMode('maker')).toBe('maker');
  });

  it('aguarda commitMaker (esfriamento) antes de postar a sessão maker concluída', async () => {
    const pom = usePomodoro();
    const ok = pom.startMaker('task-1', 90, {
      intention: 'Fechar API',
      firstTouch: 'Abrir controller',
    });
    expect(ok).toBe(true);
    expect(pom.state.value.kind).toBe('maker');
    expect(pom.state.value.plannedSeconds).toBe(90 * 60);

    pom.addMakerInterruption('notification', 'Slack');
    vi.advanceTimersByTime(90 * 60 * 1000 + 1000);
    pom.tick();
    await Promise.resolve();

    expect(pom.pendingMakerRecord.value).not.toBeNull();
    expect(http.post).not.toHaveBeenCalled();

    await pom.commitMaker({
      progress: 'Controller pronto',
      nextStep: 'Escrever testes',
      intrusions: ['Lembrar de pagar conta'],
    });

    expect(pom.pendingMakerRecord.value).toBeNull();
    expect(http.post).toHaveBeenCalledTimes(1);
    const [, payload] = http.post.mock.calls[0]!;
    expect(payload).toMatchObject({
      kind: 'maker',
      taskId: 'task-1',
      plannedSeconds: 5400,
      completed: true,
      intention: 'Fechar API',
      firstTouch: 'Abrir controller',
      debrief: {
        progress: 'Controller pronto',
        nextStep: 'Escrever testes',
        intrusions: ['Lembrar de pagar conta'],
      },
    });
    expect(payload.interruptions).toHaveLength(1);
  });

  it('switchTask durante Bloco Maker encerra com switchReason e posta imediatamente', async () => {
    const pom = usePomodoro();
    pom.startMaker('task-1', 60);
    vi.advanceTimersByTime(10 * 60 * 1000);

    await pom.switchTask('task-2', 'real-urgency');
    expect(http.post).toHaveBeenCalledTimes(1);
    const [, payload] = http.post.mock.calls[0]!;
    expect(payload.kind).toBe('maker');
    expect(payload.completed).toBe(false);
    expect(payload.switchReason).toBe('real-urgency');
    expect(pom.state.value.kind).toBe('focus');
    expect(pom.state.value.taskId).toBe('task-2');
  });

  it('useMakerBlock não bloqueia com kit incompleto, permite pular aquecimento e sugere 25 min na interrupção', () => {
    const maker = useMakerBlock();
    maker.openForTask('task-1', [{ label: 'Fone', ready: false }], 120);
    expect(maker.phase.value).toBe('kit');
    expect(maker.hasIncompleteKit.value).toBe(true);

    // Avança sem marcar o kit
    maker.beginWarmup();
    expect(maker.phase.value).toBe('warmup');

    // Pula aquecimento e inicia
    expect(maker.launchMaker()).toBe(true);
    expect(maker.phase.value).toBe('running');

    // Interrupção sugere 25 min de cooldown sem forçar encerramento
    maker.logInterruption('person', 'Chamado rápido');
    expect(maker.cooldownSuggestionMinutes.value).toBe(INTERRUPTION_COOLDOWN_MIN);
    expect(maker.phase.value).toBe('running');
  });

  it('o bloco pedido por uma sala é o do widget: um diálogo e um esfriamento só', async () => {
    const widget = useMakerBlock();
    openMakerBlock('task-1', [{ label: 'Fone', ready: false }]);
    expect(widget.phase.value).toBe('kit');
    expect(widget.kitItems.value).toEqual([{ label: 'Fone', ready: false }]);

    widget.launchMaker();
    vi.advanceTimersByTime(90 * 60 * 1000 + 1000);
    usePomodoro().tick();
    await Promise.resolve();
    expect(widget.phase.value).toBe('cooldown');
    await widget.finishCooldown(null);
    expect(useMakerBlock().phase.value).toBe('done');
    expect(http.post.mock.calls.filter(([, body]) => body.kind === 'maker')).toHaveLength(1);
  });

  it('ao preparar outro bloco, o próximo passo anotado volta e pode virar o primeiro toque', async () => {
    const text = 'Abrir a seção 3';
    http.get.mockImplementation(async (url: string) =>
      url.endsWith('/tasks/task-1/next-step') ? { nextStep: { text, at: '' } } : { nextStep: null },
    );
    const maker = useMakerBlock();
    maker.openForTask('task-1');
    await flushPromises();
    expect(maker.nextStep.value?.text).toBe(text);

    const dialog = mount(MakerBlockDialog, {
      props: {
        phase: 'warmup',
        duration: 90,
        kit: [],
        intention: '',
        firstTouch: '',
        warmupRemaining: 60,
        nextStep: text,
      },
    });
    expect(dialog.text()).toContain(text);
    await dialog.find('.maker-use').trigger('click');
    expect(dialog.emitted('update:firstTouch')).toEqual([[text]]);

    maker.openForTask('task-2');
    await flushPromises();
    expect(maker.nextStep.value).toBeNull();
  });

  it('mostra o contexto de periodização e oferece atalho para Quest de Recuperação no dia leve', async () => {
    openMakerBlock('task-1', [], 60, {
      rhythmNote: 'Hoje é seu dia de recuperação deliberada.',
      recoveryDay: true,
    });
    const maker = useMakerBlock();
    expect(maker.durationMin.value).toBe(60);
    expect(maker.rhythmNote.value).toContain('recuperação');
    expect(maker.isRecoveryDay.value).toBe(true);

    const dialog = mount(MakerBlockDialog, {
      props: {
        phase: 'warmup',
        duration: 60,
        kit: [],
        intention: '',
        firstTouch: '',
        warmupRemaining: 60,
        rhythmNote: maker.rhythmNote.value,
        recoveryDay: true,
      },
    });
    expect(dialog.text()).toContain('recuperação deliberada');
    await dialog.find('.maker-rhythm .maker-use').trigger('click');
    expect(dialog.emitted('openRecovery')).toHaveLength(1);
  });
});
