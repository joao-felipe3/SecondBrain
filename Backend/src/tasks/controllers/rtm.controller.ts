import { Controller, Post, Patch, Get, Delete, Param, Body, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { RTMService, RTMWorkflowService } from '../services/traceability';

@ApiTags('RTM - Rastreabilidade da Jornada Pessoal')
@ApiBearerAuth()
@Controller('projects')
export class RTMController {
  private readonly logger = new Logger(RTMController.name);

  constructor(
    private readonly rtmService: RTMService,
    private readonly workflow: RTMWorkflowService,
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
    return this.workflow.generateJourney(projectId, body);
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
    return this.workflow.matrix(projectId);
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
    return this.workflow.mapToTask(projectId, body);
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
    return this.workflow.unmapFromTask(projectId, body);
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
    return this.workflow.listRequirements(projectId);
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
