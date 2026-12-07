import { Controller, Post, Param, Body, NotFoundException } from '@nestjs/common';
import { ProjectsService } from '../projects.service';
import { PlanningService } from '../services/strategy';
import { CatchballRequestDto, RefineObjectiveDto, SuggestAnswerDto } from '../dto/smart-objective.dto';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ProjectMaterialsService } from '../services/materials/project-materials.service';
import { MaterialTopicsService } from '../services/materials/material-topics.service';

@ApiTags('projects')
@Controller('projects')
export class ProjectsPlanningController {
  constructor(
    private readonly projectsService: ProjectsService,
    private readonly planningService: PlanningService,
    private readonly materials: ProjectMaterialsService,
    private readonly topics: MaterialTopicsService,
  ) {}

  @Post(':id/plan-with-ai')
  @ApiOperation({
    summary: 'Start AI-assisted project planning with Catchball',
  })
  @ApiResponse({ status: 200, description: 'Catchball questions generated.' })
  async planProjectWithAI(@Param('id') id: string, @Body() dto: CatchballRequestDto) {
    const project = await this.projectsService.findOne(id);
    if (!project) throw new NotFoundException('Project not found');

    // materiais enviados antes das perguntas: os temas e as provas direcionam o que a IA pergunta
    await this.topics.ensureTopics(id);
    const materials = await this.materials.buildContext(
      id,
      [dto.projectName, dto.projectDescription, dto.shortTermGoal, dto.midTermGoal, dto.longTermGoal]
        .filter(Boolean)
        .join(' '),
      { k: 4, charsPerSnippet: 500, label: 'plan-with-ai' },
    );
    const result = await this.planningService.startCatchball({
      ...dto,
      materialsContext: materials.text,
    });
    // `materialsUsed` mostra na tela o que os materiais deram à IA (nulo sem materiais)
    return { ...result, materialsUsed: materials.used };
  }

  @Post(':id/suggest-answer')
  @ApiOperation({
    summary: 'Generate suggested answer for a Catchball question',
  })
  @ApiResponse({ status: 200, description: 'Suggested answer generated.' })
  async suggestAnswer(@Param('id') id: string, @Body() dto: SuggestAnswerDto) {
    const project = await this.projectsService.findOne(id);
    if (!project) throw new NotFoundException('Project not found');

    const suggestedAnswer = await this.planningService.suggestAnswer(dto);

    return { suggestedAnswer };
  }

  @Post(':id/refine-objective')
  @ApiOperation({ summary: 'Generate SMART objectives from Catchball answers' })
  @ApiResponse({ status: 200, description: 'SMART objectives generated.' })
  async refineObjective(@Param('id') id: string, @Body() dto: RefineObjectiveDto) {
    const project = await this.projectsService.findOne(id);
    if (!project) throw new NotFoundException('Project not found');

    const smart = await this.planningService.generateSmartObjective(dto);

    // O prazo do projeto acompanha o prazo do SMART (o realista, quando o pedido não comportava o
    // esforço): é por ele que as ondas são agendadas.
    const deadline = smart.deadline ? new Date(smart.deadline) : null;
    await this.projectsService.update(id, {
      smartObjective: smart,
      ...(deadline && !Number.isNaN(deadline.getTime()) ? { deadline } : {}),
    });

    return {
      smart,
      nextPhase: 'wbs-generation',
    };
  }
}
