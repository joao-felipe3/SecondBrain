import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreateProjectResultDto, DecidePlanReviewDto, PlanResearchDto } from '../dto/project-result.dto';
import { ProjectsService } from '../projects.service';
import { MethodResearchService } from '../services/review/method-research.service';
import { PlanReviewService } from '../services/review/plan-review.service';
import { ProjectResultsService } from '../services/review/project-results.service';

@ApiTags('plan-review')
@Controller('projects/:id')
export class PlanReviewController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly results: ProjectResultsService,
    private readonly review: PlanReviewService,
    private readonly research: MethodResearchService,
  ) {}

  private async assertProject(id: string) {
    const project = await this.projects.findOne(id);
    if (!project) throw new NotFoundException('Project not found');
  }

  @Get('results')
  @ApiOperation({ summary: 'Resultados informados (simulados, provas) do projeto' })
  async listResults(@Param('id') id: string) {
    await this.assertProject(id);
    return this.results.list(id);
  }

  @Post('results')
  @ApiOperation({ summary: 'Informar um resultado (nota de simulado, prova) para a revisão do plano' })
  async addResult(@Param('id') id: string, @Body() dto: CreateProjectResultDto) {
    await this.assertProject(id);
    return this.results.add(id, dto);
  }

  @Delete('results/:resultId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remover um resultado' })
  async removeResult(@Param('id') id: string, @Param('resultId') resultId: string) {
    await this.assertProject(id);
    await this.results.remove(id, resultId);
  }

  @Get('plan-review')
  @ApiOperation({ summary: 'Revisão do plano que ainda tem mudanças pendentes (ou null)' })
  async pending(@Param('id') id: string) {
    await this.assertProject(id);
    return (await this.review.latestPending(id)) ?? null;
  }

  @Post('plan-review')
  @ApiOperation({
    summary: 'Revisar o plano: compara a WBS com o feito e os resultados e propõe mudanças (não aplica)',
  })
  async propose(@Param('id') id: string) {
    await this.assertProject(id);
    return this.review.propose(id);
  }

  @Post('plan-research')
  @ApiOperation({
    summary:
      'Pesquisar na web o melhor método para o objetivo, antes de gerar a WBS (modelo forte; 1 busca por dia; não muda o plano)',
  })
  async planResearch(@Param('id') id: string, @Body() dto: PlanResearchDto) {
    await this.assertProject(id);
    return this.research.research(id, { objective: dto.objective });
  }

  @Post('method-research')
  @ApiOperation({
    summary:
      'Pesquisar na web o melhor método para o objetivo e propor mudanças no plano (modelo forte; 1 por dia; não aplica)',
  })
  async researchMethod(@Param('id') id: string) {
    await this.assertProject(id);
    return this.review.researchMethod(id);
  }

  @Post('plan-review/:reviewId/decide')
  @ApiOperation({ summary: 'Aplicar as mudanças aceitas e registrar as recusadas' })
  async decide(
    @Param('id') id: string,
    @Param('reviewId') reviewId: string,
    @Body() dto: DecidePlanReviewDto,
  ) {
    await this.assertProject(id);
    return this.review.decide(id, reviewId, dto);
  }
}
