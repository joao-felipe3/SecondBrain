/**
 * Projeto de uma tarefa nova: o filtrado no mural; sem filtro, o Cotidiano (tarefas avulsas como "lavar a
 * louça", que não pertencem a um projeto com prazo).
 */
export function pickDefaultProject(filterId?: string | null, routineId?: string | null): string | null {
  return filterId || routineId || null;
}

export default function useTaskHelpers() {
  // Rascunho de tarefa ainda sem dados do servidor (campos começam nulos e são preenchidos pela UI).
  function createNewTask(): Record<string, any> {
    return {
      _id: null,
      name: null,
      description: null,
      pomodorosPlanned: null,
      deadline: null,
      priority: 1,
      difficult: 1,
      project: null,
      experience: 20,
      isConcluded: false,
      late: false,
      prize: 50,
      recurrency: null,
      notification: null,
      microTaskType: null,
      checklist: [],
      autoGenerateChecklist: true,
      pertOptimisticMinutes: null,
      pertMostLikelyMinutes: null,
      pertPessimisticMinutes: null,
    };
  }

  return { createNewTask };
}
