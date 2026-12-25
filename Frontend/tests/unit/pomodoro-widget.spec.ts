import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PomodoroWidget from '~/features/pomodoro/components/PomodoroWidget.vue';
import CompletionFeedbackModal from '~/features/tasks/components/modals/CompletionFeedbackModal.vue';
import CombatStage from '~/features/hero/components/CombatStage.vue';
import ExecutionModeOverlay from '~/features/pomodoro/components/ExecutionModeOverlay.vue';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { resetSettingsState } from '~/composables/useSettings';
import { exitFocusMode, handleFocusEscape, useFocusMode } from '~/composables/ui/useFocusMode';
import { useFocusPanel } from '~/composables/ui/useFocusPanel';
import { ApiError } from '~/composables/api/http';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';
import { resetCharacterState } from '~/composables/useCharacter';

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

const T0 = new Date('2026-12-03T12:00:00.000Z').getTime();
let wrapper: VueWrapper | null = null;
let increment: ReturnType<typeof vi.fn>;
let writeChecklist: ReturnType<typeof vi.fn>;

const mountWidget = async () => {
  wrapper = mount(PomodoroWidget, { attachTo: document.body });
  await flushPromises();
  return wrapper;
};
const openPanel = async () => {
  await wrapper!.find('.pw-toggle').trigger('click');
};
const choose = async (label: string, value: string) => {
  const select = wrapper!.find<HTMLSelectElement>(`[aria-label="${label}"]`);
  select.element.value = value;
  await select.trigger('change');
};
const click = async (text: string) => {
  await wrapper!
    .findAll('button')
    .find((b) => b.text().startsWith(text))!
    .trigger('click');
  await flushPromises();
};
// começar pelo painel abre a tela de foco; os testes do painel voltam para ele
const backToPanel = async () => {
  expect(useFocusMode().isFocusMode.value).toBe(true);
  exitFocusMode();
  await flushPromises();
  await openPanel();
};
const sessions = () => http.post.mock.calls.map(([, body]) => body);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  setActivePinia(createPinia());
  increment = vi.fn().mockResolvedValue({});
  const store = useTaskStore();
  store.incrementPomodoro = increment as any;
  store.tasks = [
    { _id: 'a', name: 'Aberta', status: 'todo' },
    { _id: 'b', name: 'Andando', status: 'doing' },
    { _id: 'c', name: 'Pronta', status: 'done' },
    { _id: 'd', name: 'Concluída', isConcluded: true },
    { _id: 'e', name: 'Outra andando', status: 'doing' },
  ] as any;
  writeChecklist = vi.fn().mockResolvedValue({});
  store.updateMicroTaskChecklistFull = writeChecklist as any;
  useFocusPanel().isOpen.value = false;
  useFocusPanel().taskId.value = '';
  resetPomodoroState();
  resetSettingsState();
  resetCharacterState();
  exitFocusMode();
  window.localStorage.clear();
  http.post.mockReset().mockResolvedValue({});
  clearNotices();
  document.title = 'SecondBrain';
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  exitFocusMode();
  resetPomodoroState();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('PomodoroWidget: começar', () => {
  it('parado, mostra só o botão "Foco"; aberto, lista as missões abertas com as em andamento primeiro', async () => {
    await mountWidget();
    expect(wrapper!.find('.pw-toggle').text()).toContain('Foco');
    expect(wrapper!.find('.pw-panel').exists()).toBe(false);
    await openPanel();
    expect(wrapper!.findAll('[aria-label="Tarefa"] option').map((o) => o.text())).toEqual([
      'Escolha uma missão…',
      'Andando',
      'Outra andando',
      'Aberta',
    ]);
  });

  it('os botões ficam desligados sem tarefa escolhida', async () => {
    await mountWidget();
    await openPanel();
    const buttons = wrapper!.findAll('.pw-actions .pw-btn');
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons.every((b) => b.attributes('disabled') !== undefined)).toBe(true);
  });

  it('iniciar o foco põe o relógio para rodar no botão e no painel', async () => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco (25 min)');
    await backToPanel();
    expect(wrapper!.find('.pw-toggle').text()).toContain('25:00');
    expect(wrapper!.find('.pw-toggle').classes()).toContain('is-running');
    expect(wrapper!.find('.pw-kind').text()).toBe('Foco');
    expect(wrapper!.find('.pw-task').text()).toBe('Andando');
    await vi.advanceTimersByTimeAsync(5000);
    expect(wrapper!.find('.pw-clock').text()).toBe('24:55');
  });

  it('avisa (em pergaminho) quando a missão escolhida não está em andamento, mas deixa começar', async () => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'a');
    await click('Iniciar foco');
    await backToPanel();
    expect(wrapper!.find('.pw-kind').text()).toBe('Foco');
    expect(useNotices().notices.value.map((n) => n.text)).toEqual([
      'Esta missão não está em "Em Andamento". Mova-a no mural para manter o quadro em dia.',
    ]);
  });

  it('uma missão que já está em andamento não gera aviso', async () => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    await backToPanel();
    expect(useNotices().notices.value).toEqual([]);
  });

  it('"Começar em 2 minutos" inicia um sprint de 2:00', async () => {
    await mountWidget();
    await openPanel();
    await click('Sprint 2m');
    await choose('Tarefa', 'b');
    await click('Começar em 2 minutos');
    await backToPanel();
    expect(wrapper!.find('.pw-kind').text()).toBe('Sprint de 2 minutos');
    expect(wrapper!.find('.pw-clock').text()).toBe('2:00');
  });

  it('o passo do sprint: sem checklist, o texto padrão entra no começo do checklist da missão', async () => {
    await mountWidget();
    await openPanel();
    await click('Sprint 2m');
    await choose('Tarefa', 'b');
    const step = wrapper!.find<HTMLInputElement>('[aria-label="Primeiro passo do sprint"]');
    expect(step.element.value).toBe('Começar por 2 minutos');
    await click('Começar em 2 minutos');
    expect(writeChecklist).toHaveBeenCalledWith('b', [
      { item: 'Começar por 2 minutos', completed: false },
    ]);
  });

  it('o passo do sprint: com passo pendente, é ele e nada novo é gravado; editar o texto grava o novo', async () => {
    const store = useTaskStore();
    store.tasks = [
      {
        _id: 'b',
        name: 'Andando',
        status: 'doing',
        checklist: [
          { item: 'feito', completed: true },
          { item: 'abrir o caderno', completed: false },
        ],
      },
    ] as any;
    await mountWidget();
    await openPanel();
    await click('Sprint 2m');
    await choose('Tarefa', 'b');
    const step = () => wrapper!.find<HTMLInputElement>('[aria-label="Primeiro passo do sprint"]');
    expect(step().element.value).toBe('abrir o caderno');
    await click('Começar em 2 minutos');
    expect(writeChecklist).not.toHaveBeenCalled();
    expect(useFocusMode().isFocusMode.value).toBe(true);

    exitFocusMode();
    await click('Parar');
    await openPanel();
    await click('Sprint 2m');
    await choose('Tarefa', 'b');
    await step().setValue('ler a primeira frase');
    await click('Começar em 2 minutos');
    expect(writeChecklist).toHaveBeenCalledWith('b', [
      { item: 'ler a primeira frase', completed: false },
      { item: 'feito', completed: true },
      { item: 'abrir o caderno', completed: false },
    ]);
  });

  it('passo do sprint vazio não grava nada e o sprint começa mesmo assim', async () => {
    await mountWidget();
    await openPanel();
    await click('Sprint 2m');
    await choose('Tarefa', 'b');
    await wrapper!.find('[aria-label="Primeiro passo do sprint"]').setValue('   ');
    await click('Começar em 2 minutos');
    expect(writeChecklist).not.toHaveBeenCalled();
    expect(useFocusMode().isFocusMode.value).toBe(true);
  });

  it('o título da aba mostra a contagem e volta ao normal quando para', async () => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    await backToPanel();
    expect(document.title).toBe('25:00 · SecondBrain');
    await vi.advanceTimersByTimeAsync(1000);
    expect(document.title).toBe('24:59 · SecondBrain');
    await click('Parar');
    expect(document.title).toBe('SecondBrain');
  });
});

describe('PomodoroWidget: durante a sessão', () => {
  const startOn = async (id = 'b') => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', id);
    await click('Iniciar foco');
    await backToPanel();
  };

  it('Pausar e Retomar', async () => {
    await startOn();
    await vi.advanceTimersByTimeAsync(60_000);
    await click('Pausar');
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(wrapper!.find('.pw-clock').text()).toBe('24:00');
    await click('Retomar');
    await vi.advanceTimersByTimeAsync(1000);
    expect(wrapper!.find('.pw-clock').text()).toBe('23:59');
  });

  it('Parar registra a sessão como não completa e volta a pedir a tarefa', async () => {
    await startOn();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    await click('Parar');
    expect(sessions()[0]).toMatchObject({
      kind: 'focus',
      taskId: 'b',
      actualSeconds: 600,
      completed: false,
    });
    expect(increment).not.toHaveBeenCalled();
    expect(wrapper!.find('[aria-label="Tarefa"]').exists()).toBe(true);
  });

  it('ao completar, soma o pomodoro e passa para a pausa (sem botão de trocar tarefa nem de modo foco)', async () => {
    await startOn();
    await vi.advanceTimersByTimeAsync(25 * 60_000);
    expect(increment).toHaveBeenCalledWith('b');
    expect(wrapper!.find('.pw-kind').text()).toBe('Pausa curta');
    expect(wrapper!.find('[aria-label="Nova tarefa"]').exists()).toBe(false);
    expect(wrapper!.findAll('button').some((b) => b.text() === 'Modo foco')).toBe(false);
    expect(wrapper!.findAll('button').some((b) => b.text() === 'Pular pausa')).toBe(true);
  });

  it('trocar de tarefa exige a razão e registra a sessão anterior com ela', async () => {
    await startOn('b');
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    await choose('Nova tarefa', 'e');
    const swap = () => wrapper!.findAll('button').find((b) => b.text() === 'Trocar')!;
    expect(swap().attributes('disabled')).toBeDefined(); // falta a razão
    await choose('Razão da troca', 'energy-dropped');
    expect(swap().attributes('disabled')).toBeUndefined();
    await swap().trigger('click');
    await flushPromises();
    expect(sessions()[0]).toMatchObject({
      taskId: 'b',
      completed: false,
      switchReason: 'energy-dropped',
    });
    expect(wrapper!.find('.pw-task').text()).toBe('Outra andando');
    expect(wrapper!.find('.pw-clock').text()).toBe('25:00');
  });

  it('a lista para trocar não repete a tarefa que já está em foco', async () => {
    await startOn('b');
    expect(wrapper!.findAll('[aria-label="Nova tarefa"] option').map((o) => o.text())).toEqual([
      'Escolha outra missão…',
      'Outra andando',
      'Aberta',
    ]);
  });
});

describe('PomodoroWidget: modo foco', () => {
  it('iniciar o foco (ou o sprint) pelo painel já abre a tela de foco e fecha o painel', async () => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    expect(wrapper!.find('.focus-screen').exists()).toBe(true);
    expect(wrapper!.find('.pw-panel').exists()).toBe(false);
    expect(wrapper!.find('.focus-clock').text()).toBe('25:00');

    await click('Parar'); // para a sessão e sai do foco
    await openPanel();
    await click('Sprint 2m');
    await choose('Tarefa', 'b');
    await click('Começar em 2 minutos');
    expect(wrapper!.find('.focus-screen').exists()).toBe(true);
    expect(wrapper!.find('.focus-clock').text()).toBe('2:00');
  });

  it('"Modo foco" cobre a tela com a tarefa e o relógio; Esc sai', async () => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');

    expect(useFocusMode().isFocusMode.value).toBe(true);
    expect(wrapper!.find('.focus-screen').exists()).toBe(true);
    expect(wrapper!.find('.pw-root').exists()).toBe(false);
    expect(wrapper!.find('.focus-clock').text()).toBe('25:00');
    expect(wrapper!.find('.focus-task').text()).toBe('Andando');
    expect(wrapper!.find('.focus-plaque').exists()).toBe(true);
    expect(wrapper!.findComponent(CombatStage).props('focusPresentation')).toBe(true);
    expect(wrapper!.find('.combat-stage.is-focus-presentation .stage-arena').exists()).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await flushPromises();
    expect(useFocusMode().isFocusMode.value).toBe(false);
    expect(wrapper!.find('.focus-screen').exists()).toBe(false);
    expect(wrapper!.find('.pw-toggle').classes()).toContain('is-running'); // a sessão segue rodando
  });

  it('na tela de foco dá para pausar, parar e sair pelo botão', async () => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    await click('Pausar');
    expect(wrapper!.findAll('.focus-actions button').map((b) => b.text())).toEqual([
      'Terminei',
      'Retomar',
      'Parar',
      'Sair do foco (Esc)',
    ]);
    await click('Sair do foco');
    expect(useFocusMode().isFocusMode.value).toBe(false);
  });

  it('"Terminei" conclui a missão e registra o foco com o tempo real', async () => {
    const conclude = vi.fn().mockResolvedValue({});
    useTaskStore().concludeTask = conclude as any;
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    vi.setSystemTime(T0 + 600_000);
    await click('Terminei');
    expect(conclude).toHaveBeenCalledWith('b');
    expect(sessions().at(-1)).toMatchObject({ kind: 'focus', completed: true, actualSeconds: 600 });
  });

  it('concluir no foco abre o feedback da tarefa; Esc não fecha a tela de foco por baixo', async () => {
    useTaskStore().concludeTask = vi.fn().mockResolvedValue({ _id: 'b', isConcluded: true }) as any;
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    const modal = () => wrapper!.findComponent(CompletionFeedbackModal);
    expect(modal().props('isOpen')).toBe(false);

    await click('Terminei');
    expect(modal().props('isOpen')).toBe(true);
    expect(modal().props('task')).toMatchObject({ _id: 'b', name: 'Andando', isConcluded: true });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    expect(useFocusMode().isFocusMode.value).toBe(true);

    modal().vm.$emit('confirmed', {});
    await flushPromises();
    expect(modal().props('isOpen')).toBe(false);
  });

  it('concluir um sprint fecha a tela de foco e mantém o feedback aberto', async () => {
    useTaskStore().concludeTask = vi.fn().mockResolvedValue({ _id: 'b', isConcluded: true }) as any;
    await mountWidget();
    await openPanel();
    await click('Sprint 2m');
    await choose('Tarefa', 'b');
    await click('Começar em 2 minutos');
    await click('Terminei');
    expect(useFocusMode().isFocusMode.value).toBe(false);
    expect(wrapper!.findComponent(CompletionFeedbackModal).props('isOpen')).toBe(true);
  });

  it('com passo aberto no checklist, "Terminei" avisa e o foco continua', async () => {
    const store = useTaskStore();
    store.concludeTask = vi.fn() as any;
    store.tasks = [
      { _id: 'b', name: 'Andando', status: 'doing', checklist: [{ item: 'x', completed: false }] },
    ] as any;
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    await click('Terminei');
    expect(store.concludeTask).not.toHaveBeenCalled();
    expect(sessions()).toEqual([]);
    expect(useFocusMode().isFocusMode.value).toBe(true);
    expect(useNotices().notices.value.at(-1)!.text).toContain('Checklist incompleto: 0/1');
  });

  it('se o servidor recusar a conclusão, avisa e não abre o feedback', async () => {
    vi.spyOn(useTaskStore(), 'conclude').mockResolvedValue({
      data: null,
      error: new ApiError('fetch failed', 0),
    });
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    await click('Terminei');
    expect(wrapper!.findComponent(CompletionFeedbackModal).props('isOpen')).toBe(false);
    expect(useNotices().notices.value.some((n) => n.type === 'error')).toBe(true);
  });

  it('marcar um passo: se o servidor recusar avisa e não golpeia o inimigo; se aceitar, golpeia', async () => {
    const store = useTaskStore();
    const save = vi.fn().mockResolvedValue(null);
    store.updateMicroTaskChecklistItem = save as any;
    store.tasks = [
      { _id: 'b', name: 'Andando', status: 'doing', checklist: [{ item: 'x', completed: false }] },
    ] as any;
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    combat.triggerChecklistCriticalStrike.mockClear();
    const step = () => wrapper!.find<HTMLInputElement>('li input[type="checkbox"]');

    await step().setValue(true);
    await flushPromises();
    expect(step().element.checked).toBe(false); // a marca não fica na tela
    expect(save).toHaveBeenCalledWith('b', 0, true);
    expect(combat.triggerChecklistCriticalStrike).not.toHaveBeenCalled();
    expect(useNotices().notices.value.some((n) => n.text.includes('marcar o passo'))).toBe(true);

    save.mockResolvedValue({});
    await step().setValue(true);
    await flushPromises();
    expect(combat.triggerChecklistCriticalStrike).toHaveBeenCalled();
  });

  it('com todos os passos marcados, oferece "Concluir missão"', async () => {
    const store = useTaskStore();
    store.concludeTask = vi.fn().mockResolvedValue({}) as any;
    store.tasks = [
      { _id: 'b', name: 'Andando', status: 'doing', checklist: [{ item: 'x', completed: true }] },
    ] as any;
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    expect(wrapper!.find('.focus-finish').exists()).toBe(true);
    await click('Concluir missão');
    expect(store.concludeTask).toHaveBeenCalledWith('b');
  });

  it('parar a sessão no modo foco também sai dele', async () => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    await click('Parar');
    expect(useFocusMode().isFocusMode.value).toBe(false);
  });

  it('depois de desmontar o componente, o Esc deixa de ser tratado', async () => {
    await mountWidget();
    wrapper!.unmount();
    wrapper = null;
    useFocusMode().enter();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    expect(useFocusMode().isFocusMode.value).toBe(true);
  });

  it('Esc só age dentro do modo foco', () => {
    const idle = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    expect(handleFocusEscape(idle)).toBe(false);
    useFocusMode().enter();
    expect(handleFocusEscape(new KeyboardEvent('keydown', { key: 'a', cancelable: true }))).toBe(false);
    const handled = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    handled.preventDefault();
    expect(handleFocusEscape(handled)).toBe(false);
    const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    expect(handleFocusEscape(esc)).toBe(true);
    expect(esc.defaultPrevented).toBe(true);
    expect(useFocusMode().isFocusMode.value).toBe(false);
  });
});

describe('PomodoroWidget: o que a pessoa anota não se perde', () => {
  const debrief = { progress: 'Fechei a tabela', blocker: 'Falta o anexo' };
  const startAndDebrief = async (elapsed: number) => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    await vi.advanceTimersByTimeAsync(elapsed);
    wrapper!.findComponent(ExecutionModeOverlay).vm.$emit('debrief', debrief);
    await flushPromises();
  };
  const messages = () => useNotices().notices.value.map((notice) => notice.text);

  it('encerrar com debrief guarda o texto na sessão', async () => {
    await startAndDebrief(10 * 60_000);
    expect(sessions().at(-1)).toMatchObject({ kind: 'focus', completed: false, debrief });
    expect(messages()).toContain('Debrief registrado.');
  });

  it('se o relógio terminou antes, o texto vai para a Caixa de Descarga e a pausa segue', async () => {
    http.post.mockImplementation(async (url: string) =>
      url.endsWith('/brain-dump') ? { _id: 'n1' } : {},
    );
    await startAndDebrief(25 * 60_000 + 1000);
    expect(http.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/brain-dump$/),
      expect.objectContaining({ text: 'Fechei a tabela · Falta o anexo' }),
    );
    expect(messages()).not.toContain('Debrief registrado.');
    expect(usePomodoro().isBreak.value).toBe(true);
  });

  it('ao escolher a tarefa de novo, mostra o próximo passo anotado no último bloco', async () => {
    http.get.mockImplementation(async (url: string) =>
      url.endsWith('/tasks/b/next-step') ? { nextStep: { text: 'Abrir a seção 3', at: '' } } : [],
    );
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await flushPromises();
    expect(wrapper!.text()).toContain('você deixou anotado: “Abrir a seção 3”');
  });

  it('nem a pausa nem o painel perguntam como está o dia', async () => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    await vi.advanceTimersByTimeAsync(25 * 60_000);
    expect(wrapper!.find('.focus-screen.is-break').exists()).toBe(true);
    expect(wrapper!.findComponent(CombatStage).exists()).toBe(false);
    expect(wrapper!.text()).not.toContain('Como está o seu dia');
  });
});

describe('PomodoroWidget: recarregar', () => {
  it('uma sessão guardada continua depois de remontar o componente', async () => {
    await mountWidget();
    await openPanel();
    await choose('Tarefa', 'b');
    await click('Iniciar foco');
    exitFocusMode();
    await vi.advanceTimersByTimeAsync(60_000);
    wrapper!.unmount();
    resetPomodoroState(); // como numa página nova: só o localStorage sobrou
    await mountWidget();
    expect(wrapper!.find('.pw-toggle').text()).toContain('24:00');
  });
});
