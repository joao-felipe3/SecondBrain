import { Controller, Post, Patch, Get, Delete, Param, Body, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { RTMService } from '../services/traceability';
import { TasksService } from '../tasks.service';

@ApiTags('RTM - Rastreabilidade da Jornada Pessoal')
@ApiBearerAuth()
@Controller('projects')
export class RTMController {
  private readonly logger = new Logger(RTMController.name);

  constructor(
    private readonly rtmService: RTMService,
    private readonly tasksService: TasksService,
  ) {}

  /**
   * Gera itens de jornada automaticamente a partir de um Smart Objective
   */
  @Post(':projectId/requirements/auto-generate')
  @ApiOperation({
    summary: 'Gerar itens da jornada automaticamente com IA',
    description:
      'Analisa um Smart Objective e extrai uma estrutura objetivo -> hábito -> etapa -> ação usando Gemini.',
  })
  @ApiResponse({
    status: 201,
    description: 'Itens de jornada gerados e salvos com sucesso',
  })
  async autoGenerateRequirements(
    @Param('projectId') projectId: string,
    @Body() body: { smartObjective: Record<string, string | undefined>; replace?: boolean },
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

  /**
   * Retorna a matriz de rastreabilidade completa
   */
  @Get(':projectId/rtm-matrix')
  @ApiOperation({
    summary: 'Obter matriz de rastreabilidade (RTM)',
    description: 'Retorna uma matriz de jornada × tarefas mostrando quais tarefas rastreiam cada ação.',
  })
  @ApiResponse({
    status: 200,
    description: 'Matriz RTM retornada com sucesso',
  })
  async getRTMMatrix(@Param('projectId') projectId: string) {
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

  /**
   * Mapeia um item da jornada para uma tarefa (rastreamento)
   */
  @Post(':projectId/requirements/map')
  @ApiOperation({
    summary: 'Mapear item da jornada para tarefa',
    description: 'Associa uma tarefa a um item da jornada para rastreabilidade.',
  })
  @ApiResponse({
    status: 200,
    description: 'Mapeamento realizado com sucesso',
  })
  async mapRequirementToTask(
    @Param('projectId') projectId: string,
    @Body() body: { requirementId: string; taskId: string },
  ) {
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

  /**
   * Remove mapeamento de um item da jornada
   */
  @Post(':projectId/requirements/unmap')
  @ApiOperation({
    summary: 'Remover mapeamento de um item da jornada',
    description: 'Remove a associação de uma tarefa a um item da jornada.',
  })
  @ApiResponse({
    status: 200,
    description: 'Mapeamento removido com sucesso',
  })
  async unmapRequirementFromTask(
    @Param('projectId') projectId: string,
    @Body() body: { requirementId: string; taskId: string },
  ) {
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

  /**
   * Deletar um item da jornada
   */
  @Delete('requirements/:requirementId')
  @ApiOperation({
    summary: 'Deletar item da jornada',
    description: 'Remove um item da jornada do projeto.',
  })
  @ApiResponse({
    status: 200,
    description: 'Item da jornada deletado com sucesso',
  })
  async deleteRequirement(@Param('requirementId') requirementId: string) {
    this.logger.log(`[delete-req] req=${requirementId}`);

    try {
      const deleted = await this.rtmService.deleteRequirement(requirementId);

      if (!deleted) {
        return { success: false, message: 'Item da jornada não encontrado' };
      }

      return { success: true, message: 'Item da jornada deletado com sucesso' };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[delete-req] erro: ${errorMessage}`);
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Deletar todos os itens da jornada de um projeto
   */
  @Delete(':projectId/requirements')
  @ApiOperation({
    summary: 'Deletar todos os itens da jornada do projeto',
    description: 'Remove todos os itens da jornada de um projeto.',
  })
  @ApiResponse({
    status: 200,
    description: 'Todos os itens da jornada deletados com sucesso',
  })
  async deleteAllRequirements(@Param('projectId') projectId: string) {
    this.logger.log(`[delete-all-req] projectId=${projectId}`);

    try {
      const count = await this.rtmService.deleteAllRequirements(projectId);

      return {
        success: true,
        message: `${count} item(ns) da jornada deletado(s) com sucesso`,
        count,
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[delete-all-req] projectId=${projectId} erro: ${errorMessage}`);
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Listar todos os requisitos de um projeto
   */
  @Get(':projectId/requirements')
  @ApiOperation({
    summary: 'Listar itens da jornada do projeto',
    description: 'Retorna todos os itens da jornada de um projeto.',
  })
  @ApiResponse({
    status: 200,
    description: 'Requisitos retornados com sucesso',
  })
  async getRequirements(@Param('projectId') projectId: string) {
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

  /**
   * IA: vincula os itens da jornada aos pacotes da WBS que os executam
   */
  @Post(':projectId/requirements/link-wbs')
  @ApiOperation({
    summary: 'Vincular a jornada aos pacotes da WBS com IA',
    description:
      'Rastreabilidade de escopo: indica quais pacotes da WBS executam cada item da jornada. Não cria tarefas.',
  })
  async linkRequirementsToWbs(@Param('projectId') projectId: string) {
    this.logger.log(`[link-wbs] projectId=${projectId}`);
    try {
      const result = await this.rtmService.linkToWbs(projectId);
      return { ...result, validation: await this.rtmService.validateRTM(projectId) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`[link-wbs] projectId=${projectId} erro: ${message}`);
      return { success: false, linkedItems: 0, createdPackages: 0, message };
    }
  }

  /**
   * IA: cria pacotes na WBS para os itens fora do escopo
   */
  @Post(':projectId/requirements/create-missing-packages')
  @ApiOperation({
    summary: 'Criar pacotes na WBS para itens da jornada fora do escopo',
    description:
      'Para itens que nenhum pacote contempla, propõe e cria pacotes (8-80h) sob as entregas existentes. As ondas devem ser replanejadas depois.',
  })
  async createMissingPackages(@Param('projectId') projectId: string) {
    this.logger.log(`[create-missing-packages] projectId=${projectId}`);
    try {
      const result = await this.rtmService.createMissingPackages(projectId);
      return { ...result, validation: await this.rtmService.validateRTM(projectId) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`[create-missing-packages] projectId=${projectId} erro: ${message}`);
      return { success: false, linkedItems: 0, createdPackages: 0, message };
    }
  }

  /** IA: sugere o item de cada pacote órfão. Não grava nada. */
  @Post(':projectId/requirements/orphans/suggest')
  @ApiOperation({ summary: 'Sugerir o item da jornada para pacotes sem vínculo (sem gravar)' })
  async suggestOrphanLinks(
    @Param('projectId') projectId: string,
    @Body() body: { packageIds: string[] },
  ) {
    try {
      const suggestions = await this.rtmService.suggestOrphanLinks(projectId, body?.packageIds || []);
      return { success: true, suggestions };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`[orphans/suggest] projectId=${projectId} erro: ${message}`);
      return { success: false, suggestions: [], message };
    }
  }

  /** Salva os vínculos pacote → item que o usuário revisou */
  @Post(':projectId/requirements/orphans/link')
  @ApiOperation({ summary: 'Vincular pacotes da WBS a itens da jornada' })
  async linkOrphanPackages(
    @Param('projectId') projectId: string,
    @Body() body: { links: Array<{ packageId: string; itemId: string }> },
  ) {
    try {
      return await this.rtmService.linkPackages(projectId, body?.links || []);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`[orphans/link] projectId=${projectId} erro: ${message}`);
      return { success: false, linkedItems: 0, createdPackages: 0, message };
    }
  }

  /**
   * Vínculo manual: define os pacotes da WBS de um item da jornada
   */
  @Patch(':projectId/requirements/:requirementId/packages')
  @ApiOperation({ summary: 'Definir os pacotes da WBS de um item da jornada' })
  async setRequirementPackages(
    @Param('projectId') projectId: string,
    @Param('requirementId') requirementId: string,
    @Body() body: { wbsNodeIds: string[] },
  ) {
    try {
      const ok = await this.rtmService.setPackages(requirementId, body?.wbsNodeIds || []);
      if (!ok) return { success: false, message: 'Item da jornada não encontrado' };
      return { success: true, validation: await this.rtmService.validateRTM(projectId) };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`[set-packages] req=${requirementId} erro: ${message}`);
      return { success: false, message };
    }
  }
}
