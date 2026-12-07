import { NotFoundError } from '../../shared/errors';
import { Controller, Get, Post, Patch, Delete, Param, Body } from '@nestjs/common';

import {
  PaceService,
  RollingWaveService,
  YearlyGoalSuggestionService,
  WaveDetailingService,
  WaveSpreadService,
} from '../services/strategy';
import { WaveSliceTasksService } from '../services/strategy/wave-slice-tasks.service';
import { RiskResponseService, RiskService, StudySessionService } from '../services/execution';
import { LogStudySessionDto } from '../dto/study-session.dto';
import {
  CommitWaveTasksDto,
  GenerateWaveSliceTasksDto,
  SpreadWavesDto,
  UpdateWaveDto,
} from '../dto/wave.dto';
import { SetYearlyGoalDto } from '../dto/yearly-goal.dto';
import {
  CheckRiskSignalDto,
  CreateRiskDto,
  RespondRiskDto,
  UpdateRiskDto,
  WeeklyHoursDto,
} from '../dto/risk.dto';

import { Risk } from '../schemas/risk.schema';
import { ProjectWave } from '../schemas/project-wave.schema';
import { RiskSeverity } from '../interfaces';

@Controller('projects/:projectId')
export class WaveAndRiskController {
  constructor(
    private readonly waveService: RollingWaveService,
    private readonly waveDetailing: WaveDetailingService,
    private readonly sliceTasks: WaveSliceTasksService,
    private readonly riskService: RiskService,
    private readonly paceService: PaceService,
    private readonly waveSpreadService: WaveSpreadService,
    private readonly riskResponseService: RiskResponseService,
    private readonly studySessionService: StudySessionService,
    private readonly yearlyGoalSuggestions: YearlyGoalSuggestionService,
  ) {}

  // ============================================
  // ROLLING WAVE ENDPOINTS
  // ============================================

  @Get('waves')
  async getWaves(@Param('projectId') projectId: string): Promise<ProjectWave[]> {
    return this.waveService.getWavesByProject(projectId);
  }

  @Post('generate-waves')
  async generateWaves(@Param('projectId') projectId: string): Promise<ProjectWave[]> {
    const result = await this.waveService.createInitialWavesForProject(String(projectId));
    // antes o catch da rota transformava este 404 em 500
    if (!result) throw new NotFoundError('Projeto não encontrado');
    return result;
  }

  @Patch('waves/:waveId')
  async updateWave(
    @Param('projectId') projectId: string,
    @Param('waveId') waveId: string,
    @Body() updateWaveDto: UpdateWaveDto,
  ): Promise<ProjectWave | null> {
    const wave = await this.waveService.updateWaveStatus(
      projectId,
      waveId,
      updateWaveDto.status || 'planned',
    );
    return wave;
  }

  @Post('waves/:waveId/advance')
  async advanceWave(@Param('projectId') projectId: string): Promise<ProjectWave | null> {
    return this.waveService.advanceToNextWave(projectId);
  }

  // ============================================
  // DETALHAMENTO DE ONDA (fatias → micro-tarefas)
  // ============================================

  /** Fatias ainda não detalhadas da onda, no formato de item do diálogo interativo. */
  @Get('waves/:waveId/detail-items')
  async getWaveDetailItems(@Param('projectId') projectId: string, @Param('waveId') waveId: string) {
    const items = await this.waveDetailing.getDetailItems(projectId, waveId);
    return {
      items,
      total: items.length,
      totalHours: items.reduce((sum, item) => sum + Number(item.node.estimatedHours || 0), 0),
    };
  }

  /** Pré-visualização das micro-tarefas de uma fatia (não salva). */
  @Post('waves/:waveId/slices/:sliceId/generate-tasks')
  async generateWaveSliceTasks(
    @Param('projectId') projectId: string,
    @Param('waveId') waveId: string,
    @Param('sliceId') sliceId: string,
    @Body() dto: GenerateWaveSliceTasksDto,
  ) {
    // limite da IA (AiRateLimitError) vira 429 no filtro global
    return this.sliceTasks.preview(projectId, waveId, sliceId, dto);
  }

  /**
   * Fecha o detalhamento depois que as tarefas foram salvas (POST /tasks/bulk com waveId/waveSliceId):
   * vincula as tarefas às fatias, marca-as como detalhadas e aplica re-baselines.
   */
  @Post('waves/:waveId/commit-tasks')
  async commitWaveTasks(
    @Param('projectId') projectId: string,
    @Param('waveId') waveId: string,
    @Body() dto: CommitWaveTasksDto,
  ): Promise<ProjectWave> {
    return this.waveDetailing.commitTasks(projectId, waveId, dto?.sliceHours || []);
  }

  /** "Regenerar tarefas da onda": apaga as que não andaram e libera as fatias para detalhar de novo. */
  @Post('waves/:waveId/reset-detail')
  async resetWaveDetail(@Param('projectId') projectId: string, @Param('waveId') waveId: string) {
    const { removed, kept, wave } = await this.waveDetailing.resetWaveDetailing(projectId, waveId);
    return {
      removed,
      kept,
      wave,
      message:
        kept > 0
          ? `${removed} tarefas removidas; ${kept} já feitas foram mantidas.`
          : `${removed} tarefas removidas.`,
    };
  }

  @Post('waves/replan-task-deadlines')
  async replanTaskDeadlines(@Param('projectId') projectId: string): Promise<{
    updatedCount: number;
    skippedConcludedCount: number;
    waveCount: number;
    summaries: Array<{
      waveNumber: number;
      updatedTasks: number;
      skippedConcludedTasks: number;
      effectiveStartDate: string | null;
      effectiveEndDate: string | null;
    }>;
  }> {
    return this.waveService.replanTaskDeadlines(projectId);
  }

  // ============================================
  // RISK ENDPOINTS
  // ============================================

  @Get('risks')
  async getRisks(@Param('projectId') projectId: string): Promise<Risk[]> {
    return this.riskService.getRisksByProject(projectId);
  }

  @Post('assess-risks')
  async assessRisks(
    @Param('projectId') projectId: string,
    @Body() body: { projectDescription?: string; useResearch?: boolean },
  ): Promise<Risk[]> {
    // O contexto do projeto é montado no backend; o corpo traz no máximo uma observação extra
    return this.riskService.assessRisks(
      String(projectId),
      body?.projectDescription || '',
      body?.useResearch === true,
    );
  }

  @Get('risks/severity/:severity')
  async getRisksBySeverity(
    @Param('projectId') projectId: string,
    @Param('severity') severity: RiskSeverity,
  ): Promise<Risk[]> {
    return this.riskService.getRisksBySeverity(projectId, severity);
  }

  @Post('risks')
  async createRisk(
    @Param('projectId') projectId: string,
    @Body() createRiskDto: CreateRiskDto,
  ): Promise<Risk> {
    return this.riskService.createRisk(projectId, createRiskDto);
  }

  @Patch('risks/:riskId')
  async updateRisk(
    @Param('projectId') projectId: string,
    @Param('riskId') riskId: string,
    @Body() updateRiskDto: UpdateRiskDto,
  ): Promise<Risk | null> {
    return this.riskService.updateRisk(riskId, updateRiskDto);
  }

  /** Quadro de riscos: cada risco com a leitura atual do sinal */
  @Get('risks/board')
  async getRiskBoard(@Param('projectId') projectId: string) {
    return this.riskResponseService.board(String(projectId));
  }

  /** Resposta escolhida para o risco (vigiar, hábito, ajustar plano, fazer uma vez, aceitar) */
  @Post('risks/:riskId/respond')
  async respondToRisk(
    @Param('projectId') projectId: string,
    @Param('riskId') riskId: string,
    @Body() dto: RespondRiskDto,
  ) {
    return this.riskResponseService.respond(String(projectId), String(riskId), dto);
  }

  /** "Isso aconteceu?" / "Já tratei" */
  @Post('risks/:riskId/check')
  async checkRiskSignal(
    @Param('projectId') projectId: string,
    @Param('riskId') riskId: string,
    @Body() dto: CheckRiskSignalDto,
  ) {
    return this.riskResponseService.check(String(projectId), String(riskId), dto.happened);
  }

  /** "Rever horas por semana": prévia do término e, com `apply`, grava */
  @Post('weekly-hours')
  async reviewWeeklyHours(@Param('projectId') projectId: string, @Body() dto: WeeklyHoursDto) {
    return this.paceService.reviewWeeklyHours(String(projectId), dto);
  }

  /** "Virar tarefa": a ação de mitigação do risco vira micro-tarefa da onda atual */
  @Post('risks/:riskId/task')
  async createRiskTask(@Param('projectId') projectId: string, @Param('riskId') riskId: string) {
    return this.riskService.createMitigationTask(String(projectId), String(riskId));
  }

  @Delete('risks/:riskId')
  async deleteRisk(
    @Param('projectId') projectId: string,
    @Param('riskId') riskId: string,
  ): Promise<{ message: string }> {
    await this.riskService.deleteRisk(riskId);
    return { message: 'Risco deletado com sucesso' };
  }

  @Get('risks/statistics')
  async getRiskStatistics(@Param('projectId') projectId: string): Promise<{
    total: number;
    byStatus: Record<string, number>;
    bySeverity: Record<string, number>;
  }> {
    return this.riskService.getRiskStatistics(projectId);
  }

  @Get('risks/interventions')
  async getRiskInterventions(@Param('projectId') projectId: string) {
    return this.riskService.getRiskInterventions(projectId);
  }

  /** "Ritmo & Prazo": previsão de término pelo ritmo e fila de próximos passos do horizonte */
  @Get('pace')
  async getPace(@Param('projectId') projectId: string) {
    return this.paceService.getOverview(projectId);
  }

  /** "Mapa de Dependências": por onda, quem depende de quem, o que está liberado e os gargalos */
  @Get('dependency-map')
  async getDependencyMap(@Param('projectId') projectId: string) {
    return this.paceService.getDependencyMap(projectId);
  }

  /** "Cronograma de Ondas": ondas no tempo, marcos e a onda atual em fatias */
  /** Espalha o trabalho de um item pelas próximas ondas (sem `apply`, só mostra a prévia) */
  @Post('waves/spread')
  async spreadWaves(@Param('projectId') projectId: string, @Body() dto: SpreadWavesDto) {
    return this.waveSpreadService.spread(projectId, dto.packageIds, dto.apply === true);
  }

  /** Sessões de estudo registradas à mão (e os pacotes para escolher) */
  @Get('sessions')
  async getStudySessions(@Param('projectId') projectId: string) {
    return this.studySessionService.list(projectId);
  }

  @Post('sessions')
  async logStudySession(@Param('projectId') projectId: string, @Body() dto: LogStudySessionDto) {
    return this.studySessionService.log(projectId, dto);
  }

  @Delete('sessions/:entryId')
  async removeStudySession(@Param('projectId') projectId: string, @Param('entryId') entryId: string) {
    return this.studySessionService.remove(projectId, entryId);
  }

  @Get('schedule')
  async getSchedule(@Param('projectId') projectId: string) {
    return this.paceService.getSchedule(projectId);
  }

  /** "Metas por Ano": horas planejadas × feitas por ano, pacotes, marcos e metas */
  @Get('yearly-plan')
  async getYearlyPlan(@Param('projectId') projectId: string) {
    return this.paceService.getYearlyPlan(projectId);
  }

  /** IA: propõe a meta dos anos sem meta. Não grava: o usuário aceita uma a uma */
  @Post('yearly-goals/suggest')
  async suggestYearlyGoals(@Param('projectId') projectId: string) {
    // limite da IA (AiRateLimitError) vira 429 no filtro global
    return this.yearlyGoalSuggestions.suggest(projectId);
  }

  @Patch('yearly-goals/:year')
  async setYearlyGoal(
    @Param('projectId') projectId: string,
    @Param('year') year: string,
    @Body() dto: SetYearlyGoalDto,
  ) {
    return this.paceService.setYearlyGoal(projectId, Number(year), dto.goal);
  }
}
