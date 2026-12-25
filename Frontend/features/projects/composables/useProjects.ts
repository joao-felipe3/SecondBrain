import { computed, onMounted } from 'vue';
import type { Project } from '~/models/Project';
import { useProjectStore } from '~/stores/project';

export function useProjects() {
  const projectStore = useProjectStore();

  // a Biblioteca só lista projetos com meta; o Cotidiano (tarefas avulsas) fica de fora
  const projects = computed(() => projectStore.goalProjects);
  const projectColors = computed(() => projectStore.projectColors);
  const isLoading = computed(() => projectStore.isLoading);

  async function loadProjects() {
    await projectStore.loadProjects();
  }

  function updateProject(updated: Project) {
    projectStore.addOrUpdateProject(updated);
  }

  function removeProject(removed: Project) {
    const id = removed._id ?? removed.id;
    if (id) {
      projectStore.removeProjectById(id);
    }
  }

  function removeProjectById(projectId: string) {
    projectStore.removeProjectById(projectId);
  }

  onMounted(async () => {
    if (projectStore.projects.length === 0) {
      await loadProjects();
    }
  });

  return {
    projects,
    projectColors,
    isLoading,
    loadProjects,
    updateProject,
    removeProject,
    removeProjectById,
  };
}
