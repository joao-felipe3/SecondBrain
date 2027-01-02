// Para onde uma nota aponta (Fase 17B, item 16; Fase 18, item 16): o nome atual do destino e como abrir.
import { useRouter } from 'vue-router';
import { openNote, useNotes } from '~/composables/useNotes';
import { useStudyOutline } from '~/composables/useStudyOutline';
import { noteSummary, type NoteLink } from '~/composables/utils/notes';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

const UNKNOWN: Record<NoteLink['kind'], string> = {
  project: 'Projeto',
  task: 'Tarefa',
  note: 'Nota',
  track: 'Trilha',
  module: 'Módulo',
};
const GONE: Record<NoteLink['kind'], string> = {
  project: 'Projeto apagado',
  task: 'Tarefa apagada',
  note: 'Nota apagada',
  track: 'Trilha apagada',
  module: 'Módulo apagado',
};

export function useLinkTargets() {
  const taskStore = useTaskStore();
  const projectStore = useProjectStore();
  const { notes, known, isOpen } = useNotes();
  const study = useStudyOutline();
  const router = useRouter();

  function ensure() {
    void taskStore.loadTasks();
    void projectStore.loadProjects();
    void study.refresh();
  }

  function nameOf({ kind, id }: NoteLink): string | undefined {
    if (kind === 'project') return projectStore.getProjectById(id)?.name;
    if (kind === 'task') return taskStore.tasks.find((task) => (task._id ?? task.id) === id)?.name;
    if (kind === 'track') return study.tracks.value.find((track) => track.id === id)?.title;
    if (kind === 'module') {
      const track = study.trackOfModule(id);
      return track && `${track.modules.find((mod) => mod.id === id)!.title} · ${track.title}`;
    }
    const note = notes.value.find((one) => one.id === id);
    return note && noteSummary(note).name;
  }

  const isLoaded = ({ kind }: NoteLink) => {
    if (kind === 'note') return known.value;
    if (kind === 'track' || kind === 'module') return study.known.value;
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
    if (kind === 'track' || kind === 'module') {
      const query =
        kind === 'track' ? { trilha: id } : { trilha: study.trackOfModule(id)?.id ?? '', roteiro: id };
      // `force`: o mesmo módulo pode ser pedido de novo depois de fechado
      return void router.push({ path: '/academy', query, force: true });
    }
    if (kind === 'task') void router.push({ path: '/tasks', query: { taskId: id } });
    else void router.push({ path: '/projects', query: { projectId: id } });
  }

  return { ensure, describe, open };
}
