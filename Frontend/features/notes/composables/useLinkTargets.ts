// Para onde uma nota aponta (Fase 17B, item 16): o nome atual do projeto, da tarefa ou da outra nota, e como abrir.
import { useRouter } from 'vue-router';
import { openNote, useNotes } from '~/composables/useNotes';
import { noteSummary, type NoteLink } from '~/composables/utils/notes';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

const UNKNOWN = { project: 'Projeto', task: 'Tarefa', note: 'Nota' } as const;
const GONE = { project: 'Projeto apagado', task: 'Tarefa apagada', note: 'Nota apagada' } as const;

export function useLinkTargets() {
  const taskStore = useTaskStore();
  const projectStore = useProjectStore();
  const { notes, known, isOpen } = useNotes();
  const router = useRouter();

  function ensure() {
    void taskStore.loadTasks();
    void projectStore.loadProjects();
  }

  function nameOf({ kind, id }: NoteLink): string | undefined {
    if (kind === 'project') return projectStore.getProjectById(id)?.name;
    if (kind === 'task') return taskStore.tasks.find((task) => (task._id ?? task.id) === id)?.name;
    const note = notes.value.find((one) => one.id === id);
    return note && noteSummary(note).name;
  }

  const isLoaded = ({ kind }: NoteLink) => {
    if (kind === 'note') return known.value;
    return (kind === 'project' ? projectStore : taskStore).lastLoadedAt > 0;
  };

  /** `found: false`: foi apagado, ou a lista ainda não chegou. */
  function describe(link: NoteLink): { name: string; found: boolean } {
    const name = nameOf(link);
    if (name) return { name, found: true };
    return { name: (isLoaded(link) ? GONE : UNKNOWN)[link.kind], found: false };
  }

  function open({ kind, id }: NoteLink) {
    if (kind === 'note') return void openNote(id);
    isOpen.value = false;
    if (kind === 'task') void router.push({ path: '/tasks', query: { taskId: id } });
    else void router.push({ path: '/projects', query: { projectId: id } });
  }

  return { ensure, describe, open };
}
