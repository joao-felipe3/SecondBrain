import { computed } from 'vue';
import { useTaskStore } from '~/stores/task';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { notify } from '~/composables/ui/useNotice';
import { isOutOfPlay } from '~/composables/utils/waiting';
import { isStatus } from '~/composables/utils/taskStatus';
import type { Task } from '~/models/Task';

/** Missões do dia do saguão: as 3 tarefas pendentes mais urgentes, marcáveis direto na folha. */
export function useDailyMissions(limit = 3) {
  const taskStore = useTaskStore();
  const { playPaperFlipSound } = useGuildAudio();

  const missions = computed(() =>
    taskStore.tasks
      .filter((t) => isStatus(t, 'todo', 'doing', 'pending') && !isOutOfPlay(t))
      .slice(0, limit),
  );

  const isDone = (task: Task) => isStatus(task, 'done', 'completed');
  const missionId = (task: Task) => (task as any)._id || task.id;
  const missionTitle = (task: Task) => task.name;

  async function toggleMission(task: Task) {
    playPaperFlipSound();
    const id = missionId(task);
    if (!id) return;
    const { success, error } = await taskStore.setTaskStatus(id, isDone(task) ? 'todo' : 'done');
    if (!success) notify(error || 'Não foi possível mudar a missão. Tente de novo.', 'error');
  }

  return { missions, isDone, missionId, missionTitle, toggleMission };
}
