import { Controller, Post, Get, Delete, Body, Param, Query } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ViewCache } from '../../shared/cache/view-cache.service';
import { viewTag } from '../../shared/live/views';
import {
  CPMService,
  CriticalPathReportService,
  DependencyCycleService,
  DependencyInferenceOrchestrator,
} from '../services/dependencies';
import { TaskQueryService } from '../services/workflow/task-query.service';
import {
  AddDependencyDto,
  DependencyResponseDto,
  AutoInferDependenciesDto,
  ClearDependencyCycleDto,
  CalculateCriticalPathResponseDto,
  GetDependenciesResponseDto,
  AutoInferDependenciesResponseDto,
  TaskMetricsResponseDto,
} from '../dto';

@ApiTags('CPM - Critical Path Method')
@ApiBearerAuth()
@Controller('tasks')
export class CPMController {
  private readonly logger = new Logger(CPMController.name);

  constructor(
    private readonly cpmService: CPMService,
    private readonly tasksService: TaskQueryService,
    private readonly inference: DependencyInferenceOrchestrator,
    private readonly cycles: DependencyCycleService,
    private readonly reports: CriticalPathReportService,
    private readonly views: ViewCache,
  ) {}

  @Post('projects/:projectId/dependencies/auto-infer')
  @ApiOperation({
    summary: 'Inferir dependências automaticamente (IA/heurística)',
    description:
      'Gera dependências sugeridas para tarefas do projeto (por leaf/WBS). Pode retornar preview ou persistir (apply=true).',
  })
  @ApiResponse({
    status: 200,
    description: 'Dependências inferidas com sucesso',
    type: AutoInferDependenciesResponseDto,
  })
  async autoInferDependencies(
    @Param('projectId') projectId: string,
    @Body() body: AutoInferDependenciesDto,
  ) {
    return this.inference.run(projectId, body);
  }

  @Get('projects/:projectId/dependencies/cycle')
  @ApiOperation({
    summary: 'Detectar ciclo em dependências do projeto',
    description:
      'Retorna um exemplo de ciclo (lista de taskIds e arestas) para diagnóstico no frontend.',
  })
  async getDependencyCycle(@Param('projectId') projectId: string) {
    return this.cycles.describe(projectId);
  }

  @Post('projects/:projectId/dependencies/cycle/clear')
  @ApiOperation({
    summary: 'Quebrar ciclo removendo dependências',
    description:
      'Remove arestas que formam ciclos. Por padrão, remove apenas dependências auto-identificadas (mais seguro).',
  })
  async clearDependencyCycle(
    @Param('projectId') projectId: string,
    @Body() body: ClearDependencyCycleDto,
  ) {
    return this.cycles.clear(projectId, body);
  }

  /**
   * Adiciona uma dependência entre duas tarefas
   * @param projectId ID do projeto
   * @param addDependencyDto DTO com taskId, dependsOnTaskId, relationship e reason opcionais
   */
  @Post(':projectId/dependencies')
  @ApiOperation({
    summary: 'Adicionar dependência entre tarefas',
    description:
      'Cria uma nova relação de dependência entre duas tarefas. Por exemplo, a Tarefa B depende da Tarefa A.',
  })
  @ApiResponse({
    status: 201,
    description: 'Dependência criada com sucesso',
    type: DependencyResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Erro de validação (tarefas não encontradas ou ciclo detectado)',
  })
  @ApiResponse({
    status: 409,
    description: 'Dependência já existe ou criaria um ciclo',
  })
  async addDependency(
    @Param('projectId') projectId: string,
    @Body() addDependencyDto: AddDependencyDto,
  ) {
    // Validar que ambas as tarefas existem
    const [task1, task2] = await Promise.all([
      this.tasksService.findOne(addDependencyDto.taskId),
      this.tasksService.findOne(addDependencyDto.dependsOnTaskId),
    ]);

    if (!task1 || !task2) {
      throw new Error('Uma ou ambas as tarefas não foram encontradas');
    }

    const dependency = await this.cpmService.addDependency({
      taskId: addDependencyDto.taskId,
      dependsOnTaskId: addDependencyDto.dependsOnTaskId,
      projectId,
      reason: addDependencyDto.reason,
      relationship: addDependencyDto.relationship || 'FINISH_TO_START',
    });

    return {
      id: dependency.id,
      taskId: dependency.taskId,
      dependsOnTaskId: dependency.dependsOnTaskId,
      relationship: dependency.relationship,
      reason: dependency.reason,
      createdAt: dependency.createdAt,
    };
  }

  /**
   * Remove uma dependência entre duas tarefas
   * @param taskId ID da tarefa dependente
   * @param dependsOnTaskId ID da tarefa que ela depende
   */
  @Delete(':taskId/dependencies/:dependsOnTaskId')
  @ApiOperation({
    summary: 'Remover dependência entre tarefas',
    description:
      'Remove a relação de dependência entre Tarefa A (taskId) e sua predecessora (dependsOnTaskId).',
  })
  @ApiResponse({
    status: 200,
    description: 'Dependência removida com sucesso',
  })
  @ApiResponse({
    status: 404,
    description: 'Dependência não encontrada',
  })
  async removeDependency(
    @Param('taskId') taskId: string,
    @Param('dependsOnTaskId') dependsOnTaskId: string,
  ) {
    await this.cpmService.removeDependency(taskId, dependsOnTaskId);
    return { message: 'Dependência removida com sucesso' };
  }

  /**
   * Calcula o caminho crítico do projeto
   * Retorna quais tarefas são críticas e a duração total do projeto
   * @param projectId ID do projeto
   */
  @Get('projects/:projectId/critical-path')
  @ApiOperation({
    summary: 'Calcular Caminho Crítico (CPM)',
    description:
      'Analisa todas as tarefas do projeto e calcula o caminho crítico, identificando quais tarefas podem causar atraso no prazo final se atrasarem.',
  })
  @ApiResponse({
    status: 200,
    description: 'Análise CPM realizada com sucesso',
    type: CalculateCriticalPathResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Projeto não encontrado',
  })
  async calculateCriticalPath(@Param('projectId') projectId: string) {
    // leitura guardada até a próxima gravação de tarefa ou dependência (Onda C)
    return this.views.getOrCompute(`critical-path:${projectId}`, [viewTag('critical-path')], () =>
      this.reports.projectReport(projectId),
    );
  }

  /**
   * Obtém métricas detalhadas de uma tarefa específica
   * @param taskId ID da tarefa
   * @param projectId ID do projeto (query parameter)
   */
  @Get(':taskId/metrics')
  @ApiOperation({
    summary: 'Obter métricas de uma tarefa',
    description:
      'Retorna as métricas CPM detalhadas de uma tarefa: ES (Início Cedo), EF (Término Cedo), LS (Início Tarde), LF (Término Tarde), Folga e Status Crítico.',
  })
  @ApiResponse({
    status: 200,
    description: 'Métricas retornadas com sucesso',
    type: TaskMetricsResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Tarefa não encontrada',
  })
  async getTaskMetrics(
    @Param('taskId') taskId: string,
    @Query('projectId') projectId: string,
  ): Promise<TaskMetricsResponseDto> {
    return this.reports.taskMetrics(taskId, projectId);
  }

  /**
   * Lista todas as dependências de um projeto
   * @param projectId ID do projeto
   */
  @Get('projects/:projectId/dependencies')
  @ApiOperation({
    summary: 'Listar todas as dependências do projeto',
    description: 'Retorna uma lista de todas as relações de dependência entre tarefas do projeto.',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de dependências',
    type: GetDependenciesResponseDto,
  })
  async getDependencies(@Param('projectId') projectId: string) {
    const dependencies = await this.cpmService.getDependencies(projectId);

    return {
      projectId,
      count: dependencies.length,
      dependencies: dependencies.map((d) => {
        return {
          id: d.id,
          taskId: d.taskId,
          dependsOnTaskId: d.dependsOnTaskId,
          relationship: d.relationship,
          reason: d.reason,
          isAutoIdentified: d.isAutoIdentified,
          createdAt: d.createdAt,
        };
      }),
    };
  }
}
