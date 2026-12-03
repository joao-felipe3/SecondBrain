import { defineStore } from 'pinia';
import { useProjectsApi } from '~/composables/api/useProjectsApi';
import { useApi } from '~/composables/api/useApi';
import type { Project } from '~/models/Project';

const projectLoadPromises = new WeakMap<object, Promise<void>>();

export const useProjectStore = defineStore('project', {
  state: () => ({
    projects: [] as Project[],
    isLoading: false,
    lastLoadedAt: 0,
  }),

  getters: {
    projectColors: (state) => state.projects.map((p: Project) => p.color || '#D2B48C'),

    getProjectById: (state) => (id: string) =>
      state.projects.find((p: Project) => (p._id ?? p.id) === id),

    projectCount: (state) => state.projects.length,

    /** Os projetos com meta e prazo: o que a Biblioteca, o calendário e o saguão mostram. */
    goalProjects: (state) => state.projects.filter((p: Project) => p.kind !== 'routine'),

    /** O projeto padrão das tarefas avulsas (lavar a louça), quando já foi criado. */
    routineProject: (state) => state.projects.find((p: Project) => p.kind === 'routine'),
  },

  actions: {
    loadProjects(force = false) {
      if (!force && this.projects.length > 0 && Date.now() - this.lastLoadedAt < 30_000) {
        return Promise.resolve();
      }
      const currentLoad = projectLoadPromises.get(this);
      if (currentLoad) return currentLoad;

      this.isLoading = true;
      let resolveLoad!: () => void;
      const loadPromise = new Promise<void>((resolve) => {
        resolveLoad = resolve;
      });
      projectLoadPromises.set(this, loadPromise);

      void (async () => {
        try {
          const api = useProjectsApi();
          const { data, error } = await api.list();
          if (error) {
            console.error('Failed to load projects', error);
          } else {
            this.projects = Array.isArray(data) ? data : [];
            this.lastLoadedAt = Date.now();
            void this.loadTaskCounts();
          }
        } catch (error) {
          console.error('Failed to load projects', error);
        } finally {
          this.isLoading = false;
          projectLoadPromises.delete(this);
          resolveLoad();
        }
      })();

      return loadPromise;
    },

    async loadTaskCounts() {
      const api = useProjectsApi();
      await Promise.allSettled(
        this.projects.map(async (project) => {
          const id = project._id ?? project.id;
          if (!id) return;
          try {
            const { data, error } = await api.fetchProjectTasks(String(id));
            project.taskCount = !error && Array.isArray(data) ? data.length : 0;
          } catch (error) {
            console.error(`Failed to load task count for project ${project._id}`, error);
            project.taskCount = 0;
          }
        }),
      );
    },

    async createProject(newProject: Partial<Project>) {
      const api = useProjectsApi();
      try {
        const { data, error } = await api.create(newProject);

        if (!error && data) {
          this.projects.push(data);
          return data;
        } else {
          console.error('Error creating project:', error);
          return null;
        }
      } catch (error) {
        console.error('Error creating project:', error);
        return null;
      }
    },

    async updateProject(id: string, updates: Partial<Project>) {
      const api = useProjectsApi();
      try {
        const { data, error } = await api.update(id, updates);

        if (!error && data) {
          const idx = this.projects.findIndex((p: Project) => (p._id ?? p.id) === id);
          if (idx >= 0) {
            this.projects[idx] = { ...this.projects[idx], ...data };
          }
          return data;
        } else {
          console.error('Error updating project:', error);
          return null;
        }
      } catch (error) {
        console.error('Error updating project:', error);
        return null;
      }
    },

    /** Garante o projeto Cotidiano (criado no servidor na primeira vez) e o devolve. */
    async ensureRoutineProject(): Promise<Project | undefined> {
      if (this.routineProject) return this.routineProject;
      const { post } = useApi('/projects/routine');
      const { data, error } = await post({});
      if (error || !data) {
        console.error('Failed to ensure the routine project', error);
        return undefined;
      }
      this.addOrUpdateProject(data as Project);
      return data as Project;
    },

    addOrUpdateProject(project: Project) {
      if (!project) return;
      const id = project._id ?? project.id;
      const idx = this.projects.findIndex((p: Project) => (p._id ?? p.id) === id);

      if (idx >= 0) {
        this.projects[idx] = { ...this.projects[idx], ...project };
      } else {
        this.projects.push(project);
      }
    },

    async deleteProject(projectId: string, deleteTasks: boolean = false) {
      // a escolha sobre as tarefas vai na própria rota (sem ela o backend só apaga o projeto)
      const { remove } = useApi(`/projects/${projectId}?deleteTasks=${deleteTasks}`);
      try {
        const { data, error } = await remove();

        if (error) {
          throw new Error('Failed to delete project');
        }

        this.projects = this.projects.filter((p: Project) => (p._id ?? p.id) !== projectId);
        return data;
      } catch (error) {
        console.error('Error deleting project:', error);
        throw error;
      }
    },

    removeProjectById(projectId: string) {
      this.projects = this.projects.filter((p: Project) => (p._id ?? p.id) !== projectId);
    },
  },
});
