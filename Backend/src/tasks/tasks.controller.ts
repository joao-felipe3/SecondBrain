import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Put,
  Param,
  Delete,
  NotFoundException,
  Sse,
  MessageEvent,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { TasksService } from './tasks.service';
import { TaskRecord } from './domain/task.types';
import { CreateTaskDto } from './dto/task/create-task.dto';
import { CreateMicroTaskDto } from './dto/task/create-micro-task.dto';
import { CreateBulkTasksDto } from './dto/task/create-bulk-tasks.dto';
import { UpdateChecklistDto } from './dto/checklist/update-checklist.dto';
import { UpdateChecklistItemDto } from './dto/checklist/update-checklist-item.dto';
import { UpdateRecurringRuleDto } from './dto/recurring/update-recurring-rule.dto';
import { UpdateTaskDto } from './dto/task/update-task.dto';
import { GenerateAiSuggestionsDto } from './dto/intelligence/generate-ai-suggestions.dto';
import { PertEstimateDto, PertEstimateResponseDto } from './dto/analysis/pert-estimate.dto';
import {
  SuggestPertDto,
  PertSuggestionResponseDto,
  UpdatePertDto,
} from './dto/analysis/suggest-pert.dto';
import { MoveTaskStatusDto } from './dto/task/move-task-status.dto'; // Sprint 4
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { CPMService, DependencyInferenceService, TasksHierarchyService } from './services/dependencies';
import {
  TaskQueryService,
  TasksCompletionService,
  TasksRecurringService,
  TasksWriteService,
} from './services/workflow';
import {
  ChecklistOperationsService,
  FeedbackService,
  TaskAiAssistantService,
} from './services/intelligence';
import { TasksPertService } from './services/analysis';
import {
  TaskLineageQueryDto,
  CompletionFeedbackPayloadDto,
  CompletionFeedbackResponse,
  TaskAiChecklistDto,
  TaskAiDraftDto,
  TaskAiEnrichDto,
} from './dto';
import { envNumber } from '../config/env';

@ApiTags('tasks')
@Controller('tasks')
export class TasksController {
  constructor(
    private readonly tasksService: TasksService,
    private readonly cpmService: CPMService,
    private readonly dependencyInference: DependencyInferenceService,
    // casos de uso chamados direto, sem passar pela fachada (Fase 7, B-04)
    private readonly write: TasksWriteService,
    private readonly recurring: TasksRecurringService,
    private readonly completion: TasksCompletionService,
    private readonly checklists: ChecklistOperationsService,
    private readonly taskAiAssistant: TaskAiAssistantService,
    private readonly feedback: FeedbackService,
    private readonly pert: TasksPertService,
    private readonly hierarchy: TasksHierarchyService,
    private readonly query: TaskQueryService,
  ) {}

  @Post('bulk')
  @ApiOperation({ summary: 'Criar múltiplas tasks em lote' })
  @ApiResponse({ status: 201, description: 'Tasks criadas com sucesso.' })
  async createBulk(
    @Body()
    body: CreateBulkTasksDto,
  ) {
    const tasks = Array.isArray(body?.tasks) ? body.tasks : [];
    if (tasks.length === 0) {
      throw new BadRequestException('Body inválido: "tasks" deve ser um array não-vazio');
    }

    // Inserção em lote, preservando a ordem para que possamos gerar dependências coerentes.
    const inserted = await this.write.createMany(tasks, {
      resolveProject: true,
      recalculateProjectStats: true,
      ordered: true,
    });

    const mode = body?.autoDependencies?.mode ?? 'none';
    const relationship = body?.autoDependencies?.relationship;
    const reason = body?.autoDependencies?.reason ?? 'Auto-generated dependency (bulk save)';

    let dependencyOps = 0;
    if (mode !== 'none' && inserted.length >= 2) {
      // Build consecutive WBS-leaf groups based on parentWbsNodeId.
      const groups: Array<{ leafId: string; tasks: TaskRecord[] }> = [];
      for (const t of inserted) {
        const leafId = String(t.parentWbsNodeId || '').trim();
        if (!leafId) {
          // Ignore non-WBS tasks for auto dependency.
          continue;
        }
        const last = groups[groups.length - 1];
        if (!last || last.leafId !== leafId) {
          groups.push({ leafId, tasks: [t] });
        } else {
          last.tasks.push(t);
        }
      }

      const deps: Array<{
        taskId: string;
        dependsOnTaskId: string;
        projectId: string;
        relationship?: string;
        reason?: string;
        isAutoIdentified?: boolean;
      }> = [];

      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        const projectId = String(g.tasks[0]?.project?.toString?.() ?? g.tasks[0]?.project ?? '').trim();
        if (!projectId) continue;

        // within-leaf chain
        if (mode === 'within-leaf' || mode === 'within-and-between-leafs') {
          for (let i = 1; i < g.tasks.length; i++) {
            deps.push({
              taskId: String(g.tasks[i]._id),
              dependsOnTaskId: String(g.tasks[i - 1]._id),
              projectId,
              relationship,
              reason,
              isAutoIdentified: true,
            });
          }
        }

        if (mode === 'heuristic-phases' || mode === 'ai-per-leaf') {
          const inferenceTasks = g.tasks.map((t) => ({
            id: String(t._id ?? t.id ?? ''),
            name: String(t.name ?? ''),
            description: t.description,
            checklist: t.checklist
              ? t.checklist.map((item) => (typeof item === 'string' ? item : item.item))
              : undefined,
            definitionOfDone: t.definitionOfDone,
            microTaskType: t.microTaskType,
          }));

          const inferred =
            mode === 'heuristic-phases'
              ? this.dependencyInference.inferHeuristicPhases(inferenceTasks)
              : await this.dependencyInference.inferWithAi({
                  tasks: inferenceTasks,
                  maxEdges: envNumber('CPM_DEP_INFER_MAX_EDGES') || 60,
                });

          for (const d of inferred) {
            deps.push({
              taskId: d.taskId,
              dependsOnTaskId: d.dependsOnTaskId,
              projectId,
              relationship: d.relationship ?? relationship,
              reason: d.reason ?? reason,
              isAutoIdentified: true,
            });
          }
        }

        // between-leafs link (only 1 edge between consecutive leaf groups)
        if (mode === 'within-and-between-leafs' && gi > 0) {
          const prev = groups[gi - 1];
          if (prev.tasks.length > 0 && g.tasks.length > 0) {
            const prevLast = prev.tasks[prev.tasks.length - 1];
            const currentFirst = g.tasks[0];
            deps.push({
              taskId: String(currentFirst._id),
              dependsOnTaskId: String(prevLast._id),
              projectId,
              relationship,
              reason: body?.autoDependencies?.reason ?? 'Auto: WBS leaf sequence (bulk save)',
              isAutoIdentified: true,
            });
          }
        }
      }

      // Idempotent upsert avoids duplicate edges on retries.
      dependencyOps = await this.cpmService.upsertDependencies(deps);
    }

    return {
      insertedCount: inserted.length,
      autoDependenciesCreatedOrUpdated: dependencyOps,
      taskIds: inserted.map((t) => String(t._id ?? t.id ?? '')).filter(Boolean),
    };
  }

  @Post()
  @ApiOperation({ summary: 'Criar uma nova task' })
  @ApiResponse({ status: 201, description: 'Task criada com sucesso.' })
  create(@Body() createTaskDto: CreateTaskDto) {
    return this.tasksService.create(createTaskDto);
  }

  @Post('micro')
  @ApiOperation({ summary: 'Criar uma micro-task com checklist auto-gerado' })
  @ApiResponse({ status: 201, description: 'Micro-task criada com sucesso.' })
  createMicroTask(@Body() createMicroTaskDto: CreateMicroTaskDto) {
    return this.write.createMicroTask(createMicroTaskDto);
  }

  @Post('micro/recurring')
  @ApiOperation({ summary: 'Criar micro-task recorrente (base inicial)' })
  @ApiResponse({
    status: 201,
    description: 'Micro-task recorrente criada com sucesso.',
  })
  createRecurringMicroTask(@Body() createMicroTaskDto: CreateMicroTaskDto) {
    return this.recurring.createRecurringMicroTask(createMicroTaskDto);
  }

  @Post('micro/suggest-estimates')
  @ApiOperation({
    summary: 'Sugerir estimativas PERT via LLM',
    description:
      'Gera sugestões automáticas de estimativas Otimista, Provável e Pessimista usando IA. Retorna valores em minutos.',
  })
  @ApiResponse({
    status: 200,
    description: 'Sugestões geradas com sucesso.',
    type: PertSuggestionResponseDto,
  })
  async suggestPertEstimates(@Body() suggestDto: SuggestPertDto) {
    return this.tasksService.suggestPertEstimates(
      suggestDto.taskType,
      suggestDto.description,
      suggestDto.projectContext,
    );
  }

  @Get()
  @ApiOperation({ summary: 'Listar todas as tasks' })
  @ApiResponse({
    status: 200,
    description: 'Lista de tasks retornada com sucesso.',
  })
  findAll() {
    return this.tasksService.findAll();
  }

  // ===== ROTAS ESPECÍFICAS DEVEM VIR ANTES DE :id =====

  @Post('ai/draft')
  @ApiOperation({
    summary: 'Gerar rascunho completo da tarefa a partir do título (com fallback determinístico)',
  })
  @ApiResponse({ status: 200, description: 'Campos sugeridos para preencher o formulário.' })
  generateTaskDraftWithAi(@Body() body: TaskAiDraftDto) {
    return this.taskAiAssistant.generateDraftFromTitle(body);
  }

  @Post('ai-suggestions')
  @ApiOperation({
    summary: 'Gerar sugestões de tarefas usando IA baseado nos objetivos do projeto',
  })
  @ApiResponse({ status: 200, description: 'Sugestões geradas com sucesso.' })
  async generateAiSuggestions(@Body() generateDto: GenerateAiSuggestionsDto) {
    return this.tasksService.generateAiSuggestions(generateDto);
  }

  @Get('micro/:id')
  @ApiOperation({ summary: 'Buscar uma micro-task por id' })
  @ApiResponse({
    status: 200,
    description: 'Micro-task retornada com sucesso.',
  })
  findMicroTask(@Param('id') id: string) {
    return this.tasksService.findMicroTask(id);
  }

  @Post(':id/checklist')
  @ApiOperation({ summary: 'Atualizar checklist de uma micro-task' })
  @ApiResponse({
    status: 200,
    description: 'Checklist atualizado com sucesso.',
  })
  updateMicroTaskChecklist(@Param('id') id: string, @Body() body: UpdateChecklistDto) {
    return this.checklists.updateMicroTaskChecklist(id, body.checklist);
  }

  @Post(':id/ai/checklist')
  @ApiOperation({
    summary: 'Gerar ou complementar checklist via IA (com fallback determinístico)',
  })
  @ApiResponse({ status: 200, description: 'Checklist sugerido (e aplicado se apply=true).' })
  @ApiResponse({ status: 404, description: 'Tarefa não encontrada.' })
  generateTaskChecklistWithAi(@Param('id') id: string, @Body() body: TaskAiChecklistDto = {}) {
    return this.taskAiAssistant.generateChecklist(id, body);
  }

  @Post(':id/ai/enrich')
  @ApiOperation({
    summary: 'Enriquecer descrição, critério de sucesso, definição de pronto e passos via IA',
  })
  @ApiResponse({ status: 200, description: 'Sugestão estruturada (e aplicada se apply=true).' })
  @ApiResponse({ status: 404, description: 'Tarefa não encontrada.' })
  enrichTaskWithAi(@Param('id') id: string, @Body() body: TaskAiEnrichDto = {}) {
    return this.taskAiAssistant.enrichTask(id, body);
  }

  @Patch(':id/checklist/:itemId')
  @ApiOperation({
    summary: 'Atualizar um item específico do checklist (Sprint 2)',
  })
  @ApiResponse({
    status: 200,
    description: 'Item do checklist atualizado com sucesso.',
  })
  @ApiResponse({ status: 404, description: 'Tarefa ou item não encontrado.' })
  async updateChecklistItem(
    @Param('id') taskId: string,
    @Param('itemId') itemId: string,
    @Body() body: UpdateChecklistItemDto,
  ) {
    return this.checklists.updateChecklistItem({
      taskId,
      itemIndex: itemId,
      completed: body.completed,
    });
  }

  @Patch(':id/recurring-rule')
  @ApiOperation({
    summary: 'Atualizar regra de recorrência de uma task (compat)',
  })
  @ApiResponse({
    status: 200,
    description: 'Regra de recorrência atualizada com sucesso.',
  })
  updateRecurringRuleCompat(@Param('id') id: string, @Body() body: UpdateRecurringRuleDto) {
    return this.recurring.updateRecurringRule(id, body.recurringRule);
  }

  @Put(':id/recurring-rule')
  @ApiOperation({ summary: 'Atualizar regra de recorrência de uma task' })
  @ApiResponse({
    status: 200,
    description: 'Regra de recorrência atualizada com sucesso.',
  })
  updateRecurringRule(@Param('id') id: string, @Body() body: UpdateRecurringRuleDto) {
    return this.recurring.updateRecurringRule(id, body.recurringRule);
  }

  @Patch(':id/series')
  @ApiOperation({ summary: 'Editar toda a série de um hábito (as abertas e as próximas)' })
  @ApiResponse({ status: 200, description: 'Série atualizada; o histórico não muda.' })
  updateSeries(@Param('id') id: string, @Body() body: UpdateTaskDto) {
    return this.recurring.updateSeries(id, body);
  }

  @Post(':id/series/pause')
  @ApiOperation({ summary: 'Pausar um hábito sem quebrar a sequência' })
  @ApiResponse({ status: 201, description: 'Hábito pausado.' })
  pauseSeries(@Param('id') id: string) {
    return this.recurring.pauseSeries(id);
  }

  @Post(':id/series/resume')
  @ApiOperation({ summary: 'Retomar um hábito pausado ou encerrado' })
  @ApiResponse({ status: 201, description: 'Hábito ativo; devolve a ocorrência aberta, se houver.' })
  async resumeSeries(@Param('id') id: string) {
    return { occurrence: await this.recurring.resumeSeries(id) };
  }

  @Post(':id/series/end')
  @ApiOperation({ summary: 'Encerrar a recorrência e manter o histórico' })
  @ApiResponse({ status: 201, description: 'Hábito encerrado.' })
  endSeries(@Param('id') id: string) {
    return this.recurring.endSeries(id);
  }

  @Post('habit/create')
  @ApiOperation({ summary: 'Criar template recorrente e primeira ocorrência' })
  @ApiResponse({
    status: 201,
    description: 'Hábito recorrente criado com sucesso.',
  })
  createHabit(@Body() createMicroTaskDto: CreateMicroTaskDto) {
    return this.recurring.createRecurringMicroTask(createMicroTaskDto);
  }

  @Post(':id/skip')
  @ApiOperation({ summary: 'Marcar ocorrência recorrente como pulada' })
  @ApiResponse({ status: 200, description: 'Ocorrência marcada como pulada.' })
  skipTask(@Param('id') id: string) {
    return this.tasksService.handleTaskSkipped(id);
  }

  @Get(':parentRecurringId/streak')
  @ApiOperation({ summary: 'Buscar streak de uma série recorrente' })
  @ApiResponse({
    status: 200,
    description: 'Dados de streak retornados com sucesso.',
  })
  getRecurringStreak(@Param('parentRecurringId') parentRecurringId: string) {
    return this.tasksService.getStreakData(parentRecurringId);
  }

  @Delete(':parentRecurringId')
  @ApiOperation({
    summary: 'Remover série recorrente inteira (com confirmação)',
  })
  @ApiResponse({
    status: 200,
    description: 'Série recorrente removida com sucesso.',
  })
  async deleteRecurringSeries(
    @Param('parentRecurringId') parentRecurringId: string,
    @Query('confirm') confirm?: string,
  ) {
    if (String(confirm || '').toLowerCase() !== 'true') {
      throw new BadRequestException('Confirmação obrigatória: use ?confirm=true para remover a série.');
    }

    return this.tasksService.deleteRecurringSeries(parentRecurringId);
  }

  @Patch(':id/pert')
  @ApiOperation({
    summary: 'Atualizar estimativas PERT de uma tarefa',
    description:
      'Permite editar as estimativas PERT (Otimista, Provável, Pessimista) após a criação. Recalcula automaticamente o TE e deadline.',
  })
  @ApiResponse({
    status: 200,
    description: 'Estimativas PERT atualizadas com sucesso.',
  })
  updatePert(@Param('id') id: string, @Body() updatePertDto: UpdatePertDto) {
    return this.pert.updatePert(id, updatePertDto);
  }

  @Sse('ai-suggestions-stream')
  @ApiOperation({
    summary: 'Stream de progresso da geração de tarefas via Server-Sent Events',
  })
  generateAiSuggestionsStream(
    @Query('projectName') projectName: string,
    @Query('projectId') projectId: string,
    @Query('shortTermGoal') shortTermGoal: string,
    @Query('midTermGoal') midTermGoal: string,
    @Query('longTermGoal') longTermGoal: string,
    @Query('userPrompt') userPrompt: string,
    @Query('targetHours') targetHours: string,
  ): Observable<MessageEvent> {
    const generateDto: GenerateAiSuggestionsDto = {
      projectName: projectName || 'Projeto',
      projectId: projectId || '',
      shortTermGoal: shortTermGoal || '',
      midTermGoal: midTermGoal || '',
      longTermGoal: longTermGoal || '',
      userPrompt: userPrompt || '',
      targetHours: parseInt(targetHours) || 50,
    };

    return new Observable((observer) => {
      // Chama o método assíncrono e captura erros
      void (async () => {
        try {
          await this.tasksService.generateAiSuggestionsWithProgress({
            dto: generateDto,
            onProgress: (progress) => {
              observer.next({ data: progress });
            },
            onComplete: (result) => {
              observer.next({
                data: { type: 'complete', result },
              });
              observer.complete();
            },
            onError: (error) => {
              observer.next({
                data: { type: 'error', error: error.message },
              });
              observer.error(error);
            },
          });
        } catch (error) {
          observer.error(error);
        }
      })();
    });
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Mover task para novo status (Kanban board)',
    description:
      'Move a task entre colunas do Kanban. Se status="done", valida checklist e marca como concluída. Outros status apenas atualizam a ordem.',
  })
  @ApiResponse({ status: 200, description: 'Task movida com sucesso.' })
  @ApiResponse({
    status: 400,
    description:
      'Validação falhou (checklist incompleto ao mover para done, ou task concluída tentando sair de done).',
  })
  @ApiResponse({ status: 404, description: 'Task não encontrada.' })
  async moveTaskStatus(@Param('id') id: string, @Body() body: MoveTaskStatusDto) {
    return this.completion.moveTaskStatus(id, body);
  }

  @Get(':id/deviation')
  @ApiOperation({ summary: 'Desvio entre o tempo gasto e o esperado (só leitura)' })
  @ApiResponse({ status: 200, description: 'Desvio calculado.' })
  async getDeviation(@Param('id') id: string) {
    return this.completion.getDeviation(id);
  }

  @Post(':id/check-deviation')
  @ApiOperation({ summary: 'Check time deviation and create alert if needed' })
  @ApiResponse({ status: 200, description: 'Deviation check completed.' })
  async checkDeviation(@Param('id') id: string) {
    return this.tasksService.checkDeviationAndCreateAlert(id);
  }

  @Get(':id/validation-errors')
  @ApiOperation({ summary: 'Return pre-completion validation errors' })
  @ApiResponse({ status: 200, description: 'Validation errors returned.' })
  async getValidationErrors(@Param('id') id: string) {
    return this.tasksService.getValidationErrors(id);
  }

  @Get(':id/lineage')
  @ApiOperation({
    summary: 'Buscar lineage de uma task (ancestrais + filhos)',
    description: 'Retorna cadeia de tasks parentes até a raiz e lista de filhos diretos.',
  })
  @ApiResponse({ status: 200, description: 'Lineage retornada com sucesso.' })
  @ApiResponse({ status: 404, description: 'Task não encontrada.' })
  async getTaskLineage(@Param('id') id: string, @Query() query?: TaskLineageQueryDto) {
    return this.hierarchy.getTaskLineage(id, query);
  }

  @Get(':id/value-contribution')
  @ApiOperation({
    summary: 'Calcular contribuição de valor (XP) da task para o objetivo raiz',
    description:
      'Retorna percentual de contribuição com base em XP de tasks concluídas na árvore do objetivo.',
  })
  @ApiResponse({
    status: 200,
    description: 'Contribuição calculada com sucesso.',
  })
  async getValueContribution(@Param('id') id: string) {
    return this.hierarchy.calculateValueContribution(id);
  }

  @Post(':id/completion-feedback')
  @ApiOperation({
    summary: 'Gerar feedback de conclusão via LLM',
    description: 'Gera feedback automático (catchball) para uma task concluída e persiste no banco.',
  })
  @ApiResponse({ status: 200, description: 'Feedback gerado com sucesso.' })
  @ApiResponse({ status: 400, description: 'Task não está concluída.' })
  @ApiResponse({ status: 404, description: 'Task não encontrada.' })
  async generateCompletionFeedback(@Param('id') id: string, @Body() body: CompletionFeedbackPayloadDto) {
    const feedback = await this.feedback.generateCompletionFeedback(id, body);
    return { feedback };
  }

  @Get(':id/completion-feedback')
  @ApiOperation({
    summary: 'Buscar último feedback de conclusão',
    description: 'Retorna o feedback mais recente de uma task (gerado via LLM).',
  })
  @ApiResponse({
    status: 200,
    description: 'Feedback retornado (pode ser null se não existir).',
    type: CompletionFeedbackResponse,
  })
  @ApiResponse({ status: 404, description: 'Task não encontrada.' })
  async getCompletionFeedback(@Param('id') id: string) {
    const task = await this.query.findOne(id);
    if (!task) throw new NotFoundException('Task not found');

    const feedback = await this.feedback.getCompletionFeedback(id);
    return feedback;
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const task = await this.query.findOne(id);
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() updateTaskDto: UpdateTaskDto) {
    const task = await this.write.update(id, updateTaskDto);
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  @Delete('item/:id')
  async remove(@Param('id') id: string) {
    const removed = await this.write.remove(id);
    if (!removed) throw new NotFoundException('Task not found');
    return { message: 'Task removed successfully' };
  }

  @Patch(':id/conclude')
  markAsConcluded(@Param('id') id: string) {
    return this.tasksService.markAsConcluded(id);
  }

  @Patch(':id/increment-pomodoro')
  incrementPomodorosDid(@Param('id') id: string) {
    return this.completion.incrementPomodorosDid(id);
  }

  @Post(':id/pert-estimate')
  @ApiOperation({
    summary: 'Salvar estimativa PERT (3 pontos) para uma tarefa',
    description:
      'Recebe estimativas otimista, provável e pessimista e calcula o tempo esperado via fórmula PERT: (O + 4M + P) / 6',
  })
  @ApiResponse({
    status: 200,
    description: 'Estimativa PERT salva com sucesso e métricas calculadas.',
    type: PertEstimateResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Tarefa não encontrada.' })
  @ApiResponse({
    status: 400,
    description: 'Estimativas inválidas (deve ser O ≤ M ≤ P).',
  })
  async savePertEstimate(
    @Param('id') id: string,
    @Body() pertEstimateDto: PertEstimateDto,
  ): Promise<PertEstimateResponseDto> {
    // tarefa que não existe sai como 404 e estimativa fora de ordem como 400 (InvalidInputError, filtro global)
    return this.pert.savePertEstimate(id, pertEstimateDto);
  }
}
