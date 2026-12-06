import { Injectable, Logger } from '@nestjs/common';
import { TaskQueryService } from '../../tasks/services/workflow/task-query.service';
import { RTMService } from './rtm.service';

/**
 * Casos de uso da jornada (RTM) com a resposta que a tela espera: gerar a jornada a partir do objetivo SMART, montar a
 * matriz, listar os itens e (des)vincular item e tarefa, sempre revalidando a cobertura. Saiu do `RTMController` na
 * Fase 7 (B-01), sem mudar o comportamento: as falhas continuam voltando como `{ success: false, error }`.
 */
@Injectable()
export class RTMWorkflowService {
  private readonly logger = new Logger(RTMWorkflowService.name);

  constructor(
    private readonly rtmService: RTMService,
    private readonly tasksService: TaskQueryService,
  ) {}

  async generateJourney(
    projectId: string,
    body: { smartObjective: Record<string, string | undefined>; replace?: boolean },
  ) {
    const startedAt = Date.now();

    this.logger.log(
      `[auto-gen-req] projectId=${projectId} iniciando geração automática de itens de jornada`,
    );

    try {
      // 1. Gerar itens da jornada com IA
      const generatedReqs = await this.rtmService.generateRequirements(body.smartObjective);

      if (generatedReqs.length === 0) {
        this.logger.warn(`[auto-gen-req] projectId=${projectId} nenhum item gerado`);
        return {
          success: false,
          message:
            'Nenhum item da jornada foi gerado. Tente novamente com um Smart Objective mais detalhado.',
          requirements: [],
        };
      }

      // 2. "Gerar jornada" substitui a anterior (antes acumulava itens repetidos a cada clique)
      if (body.replace !== false) {
        await this.rtmService.deleteAllRequirements(projectId);
      }

      // 3. Salvar no banco
      const saved = await this.rtmService.saveRequirements(
        projectId,
        generatedReqs.map((req) => ({
          description: req.description,
          type: req.type,
          kind: req.kind,
          ref: req.ref,
          parentRef: req.parentRef,
          source: 'auto_generated_from_smart_objective',
        })),
      );

      // 4. Vincular os itens aos pacotes da WBS (falha aqui não desfaz a jornada)
      let scopeMessage = '';
      try {
        scopeMessage = (await this.rtmService.linkToWbs(projectId)).message;
      } catch (error: unknown) {
        this.logger.warn(
          `[auto-gen-req] projectId=${projectId} vínculo com a WBS falhou: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      // 5. Validar
      const validation = await this.rtmService.validateRTM(projectId);

      this.logger.log(
        `[auto-gen-req] projectId=${projectId} ${saved.length} itens salvos (${validation.coverage.toFixed(1)}% cobertura) - ${
          Date.now() - startedAt
        }ms`,
      );

      return {
        success: true,
        count: saved.length,
        requirements: saved.map((req) => ({
          id: req.id,
          description: req.description,
          type: req.type,
          kind: req.kind,
          parentItemId: req.parentItemId ? String(req.parentItemId) : undefined,
          hierarchyLevel: req.hierarchyLevel,
          status: req.status,
        })),
        validation,
        scopeMessage,
        timestamp: new Date().toISOString(),
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[auto-gen-req] projectId=${projectId} erro: ${errorMessage}`);
      return {
        success: false,
        error: errorMessage,
        requirements: [],
      };
    }
  }

  async matrix(projectId: string) {
    const startedAt = Date.now();

    this.logger.log(`[rtm-matrix] projectId=${projectId} gerando matriz`);

    try {
      // 1. Buscar tarefas do projeto
      const tasks = await this.tasksService.findByProjectId(projectId);

      // 2. Gerar matriz
      const matrixData = await this.rtmService.getRTMMatrix(projectId, tasks);

      // 3. Converter matriz para formato serializable (para JSON)
      const matrixJson: Record<string, string[]> = {};
      for (const [reqId, taskIds] of matrixData.matrix.entries()) {
        matrixJson[reqId] = Array.from(taskIds);
      }

      this.logger.log(
        `[rtm-matrix] projectId=${projectId} matriz gerada (${matrixData.requirements.length} req × ${matrixData.tasks.length} tasks) - ${
          Date.now() - startedAt
        }ms`,
      );

      // Debug: log WBS distribution
      const wbsDistribution = new Map<string, number>();
      matrixData.tasks.forEach((t) => {
        const wbsName = t.wbsNodeName || 'Sem WBS';
        wbsDistribution.set(wbsName, (wbsDistribution.get(wbsName) || 0) + 1);
      });
      this.logger.debug(
        `[rtm-matrix] WBS Distribution: ${JSON.stringify(Array.from(wbsDistribution.entries()))}`,
      );
      this.logger.debug(`[rtm-matrix] Sample tasks: ${JSON.stringify(matrixData.tasks.slice(0, 3))}`);

      return {
        success: true,
        projectId,
        requirements: matrixData.requirements,
        tasks: matrixData.tasks,
        matrix: matrixJson,
        packages: matrixData.packages,
        validation: matrixData.validation,
        balance: matrixData.balance,
        timestamp: new Date().toISOString(),
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[rtm-matrix] projectId=${projectId} erro: ${errorMessage}`);
      return {
        success: false,
        error: errorMessage,
      };
    }
  }

  async listRequirements(projectId: string) {
    try {
      const requirements = await this.rtmService.getRequirements(projectId);
      const validation = await this.rtmService.validateRTM(projectId);

      return {
        success: true,
        count: requirements.length,
        requirements: requirements.map((req) => ({
          id: req.id,
          description: req.description,
          type: req.type,
          kind: req.kind,
          parentItemId: req.parentItemId ? String(req.parentItemId) : undefined,
          hierarchyLevel: req.hierarchyLevel,
          status: req.status,
          traceableItems: req.traceableItems,
          traceableActionItems: req.traceableActionItems,
        })),
        validation,
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[list-req] projectId=${projectId} erro: ${errorMessage}`);
      return { success: false, error: errorMessage };
    }
  }

  async mapToTask(projectId: string, body: { requirementId: string; taskId: string }) {
    this.logger.log(`[map-req] projectId=${projectId} req=${body.requirementId} task=${body.taskId}`);

    try {
      const result = await this.rtmService.mapRequirementToTask({
        projectId,
        requirementId: body.requirementId,
        taskId: body.taskId,
      });

      if (!result) {
        return { success: false, message: 'Item da jornada não encontrado' };
      }

      // Revalidar
      const validation = await this.rtmService.validateRTM(projectId);

      return {
        success: true,
        message: 'Mapeamento realizado com sucesso',
        requirement: {
          id: result.id,
          description: result.description,
          traceableItems: result.traceableItems,
          traceableActionItems: result.traceableActionItems,
          kind: result.kind,
          hierarchyLevel: result.hierarchyLevel,
          status: result.status,
        },
        validation,
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[map-req] projectId=${projectId} erro: ${errorMessage}`);
      return { success: false, error: errorMessage };
    }
  }

  async unmapFromTask(projectId: string, body: { requirementId: string; taskId: string }) {
    this.logger.log(`[unmap-req] projectId=${projectId} req=${body.requirementId} task=${body.taskId}`);

    try {
      const result = await this.rtmService.unmapRequirementFromTask(body.requirementId, body.taskId);

      if (!result) {
        return { success: false, message: 'Item da jornada não encontrado' };
      }

      // Revalidar
      const validation = await this.rtmService.validateRTM(projectId);

      return {
        success: true,
        message: 'Mapeamento removido com sucesso',
        requirement: {
          id: result.id,
          description: result.description,
          traceableItems: result.traceableItems,
          traceableActionItems: result.traceableActionItems,
          kind: result.kind,
          hierarchyLevel: result.hierarchyLevel,
          status: result.status,
        },
        validation,
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[unmap-req] projectId=${projectId} erro: ${errorMessage}`);
      return { success: false, error: errorMessage };
    }
  }
}
