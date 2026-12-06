import { ProjectDraft, ProjectKind, ProjectPatch, ProjectRecord } from '../domain/project.types';

/** Filtro de projetos em termos do domínio. Os campos se somam (E). */
export interface ProjectCriteria {
  ids?: string[];
  kind?: ProjectKind;
  name?: string;
}

/**
 * Único caminho de leitura e escrita da coleção `projects` (Fase 7, item 6). Devolve `ProjectRecord`, nunca
 * documento. É uma classe abstrata para servir de token de injeção.
 */
export abstract class ProjectRepository {
  abstract findById(id: string): Promise<ProjectRecord | null>;
  abstract find(criteria?: ProjectCriteria): Promise<ProjectRecord[]>;
  abstract findOne(criteria: ProjectCriteria): Promise<ProjectRecord | null>;
  abstract exists(id: string): Promise<boolean>;

  /** Cria validando pelo schema (campos obrigatórios, enums). */
  abstract create(draft: ProjectDraft): Promise<ProjectRecord>;
  /** Devolve o projeto que casa com o filtro ou cria um com `draft`, num passo só (sem duplicar). */
  abstract findOrCreate(criteria: ProjectCriteria, draft: ProjectDraft): Promise<ProjectRecord>;

  /** Aplica a mudança validando pelo schema e devolve o projeto como ficou, ou `null` se não existe. */
  abstract update(id: string, patch: ProjectPatch): Promise<ProjectRecord | null>;
  /**
   * Aplica a mudança só se o projeto ainda está com `status` igual a `expectedStatus` (para não atropelar uma
   * mudança feita no meio). Devolve se mudou.
   */
  abstract updateIfStatus(id: string, expectedStatus: string, patch: ProjectPatch): Promise<boolean>;
  /**
   * Soma `hours` às horas trabalhadas num passo só no banco (nunca abaixo de zero), para duas conclusões ao mesmo
   * tempo não se perderem. Devolve o projeto como ficou, ou `null` se não existe.
   */
  abstract addHoursWorked(id: string, hours: number): Promise<ProjectRecord | null>;

  /** Liga ou desliga uma tarefa no campo legado `tasks`, sem repetir. */
  abstract linkTask(projectId: string, taskId: string): Promise<void>;
  abstract unlinkTask(projectId: string, taskId: string): Promise<void>;

  /** Troca a meta de um ano (`null` tira a meta daquele ano). */
  abstract setYearlyGoal(projectId: string, year: number, goal: string | null): Promise<void>;

  /** Apaga e devolve se existia. */
  abstract delete(id: string): Promise<boolean>;
}
