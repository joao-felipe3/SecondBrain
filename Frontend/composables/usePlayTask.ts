// O botão play do cartão: começa um foco na tarefa e abre a tela de foco (só o relógio). Se já há uma sessão na
// mesma tarefa, só volta para a tela de foco; se é em outra, avisa em vez de trocar sem a razão da troca (o painel
// do pomodoro é quem pergunta).
import { usePomodoro } from '~/composables/usePomodoro';
import { enterFocusMode } from '~/composables/ui/useFocusMode';
import { notify } from '~/composables/ui/useNotice';
import { getEffectiveStatus } from '~/features/tasks/composables/kanbanRules';
import type { MaybeTask } from '~/models/Task';

export type PlayResult = 'started' | 'resumed' | 'busy' | 'invalid';

export function playTask(task: MaybeTask): PlayResult {
  const id = String(task?._id ?? task?.id ?? '');
  if (!id || task?.isConcluded) return 'invalid';

  const pomodoro = usePomodoro();
  if (!pomodoro.isIdle.value) {
    if (pomodoro.state.value.taskId === id) {
      enterFocusMode();
      return 'resumed';
    }
    notify(
      'Já há um foco em andamento em outra missão. Termine ou troque pelo painel do pomodoro (⏳).',
    );
    return 'busy';
  }

  if (getEffectiveStatus(task) !== 'doing') {
    notify('Esta missão não está em "Em Andamento". Mova-a no mural para manter o quadro em dia.');
  }
  if (!pomodoro.startFocus(id)) return 'invalid';
  enterFocusMode();
  return 'started';
}
