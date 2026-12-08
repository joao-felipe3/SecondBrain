import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ProjectsService } from '../projects.service';
import { WBSService, WbsValidationService, AuditService } from '../services/wbs';
import {
  GenerateWBSDto,
  SaveWBSDto,
  SuggestDecompositionDto,
  CompleteLeafTasksDto,
  AuditLeafDiscrepancyDto,
  ResolveWBSBudgetDto,
} from '../dto/wbs.dto';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { WbsDraftService } from '../services/wbs/core/wbs-draft.service';

@ApiTags('projects')
@Controller('projects')
export class ProjectsWbsController {
  constructor(
    private readonly projectsService: ProjectsService,
    private readonly wbsService: WBSService,
    private readonly validation: WbsValidationService,
    private readonly auditService: AuditService,
    private readonly draft: WbsDraftService,
  ) {}

  @Post(':id/generate-wbs')
  @ApiOperation({ summary: 'Generate WBS from SMART objective using AI' })
  @ApiResponse({ status: 200, description: 'WBS generated successfully.' })
  async generateWBS(@Param('id') id: string, @Body() dto: GenerateWBSDto) {
    return this.draft.generate(id, dto);
  }

  @Post(':id/save-wbs')
  @ApiOperation({ summary: 'Save WBS nodes to the project' })
  @ApiResponse({ status: 200, description: 'WBS saved successfully.' })
  async saveWBS(@Param('id') id: string, @Body() dto: SaveWBSDto) {
    const project = await this.projectsService.findOne(id);
    if (!project) throw new NotFoundException('Project not found');

    const saved = await this.wbsService.saveWBS(id, dto.nodes);
    return { saved: saved.length, message: 'WBS salva com sucesso' };
  }

  @Get(':id/wbs')
  @ApiOperation({ summary: 'Get WBS tree for a project' })
  @ApiResponse({ status: 200, description: 'WBS tree retrieved.' })
  async getWBS(@Param('id') id: string) {
    const project = await this.projectsService.findOne(id);
    if (!project) throw new NotFoundException('Project not found');

    const nodes = await this.wbsService.getWBS(id);
    const validation = this.validation.validateTree(nodes);

    return { nodes, validation };
  }

  @Post(':id/wbs/validate')
  @ApiOperation({ summary: 'Validate WBS nodes against 8/80 rule' })
  @ApiResponse({ status: 200, description: 'Validation result.' })
  validateWBS(@Param('id') _id: string, @Body() dto: SaveWBSDto) {
    return this.validation.validateTree(dto.nodes);
  }

  @Post(':id/wbs/resolve-budget')
  @ApiOperation({
    summary: 'Resolve over-budget WBS by normalizing or rejecting',
  })
  @ApiResponse({ status: 200, description: 'Budget resolution result.' })
  async resolveWBSBudget(@Param('id') id: string, @Body() dto: ResolveWBSBudgetDto) {
    const project = await this.projectsService.findOne(id);
    if (!project) throw new NotFoundException('Project not found');

    if (!Number.isFinite(Number(dto.budgetHours)) || Number(dto.budgetHours) <= 0) {
      throw new BadRequestException('Invalid budgetHours for WBS resolution.');
    }

    if (dto.strategy === 'reject') {
      const budgetValidation = this.validation.validateBudget(dto.nodes, Number(dto.budgetHours));
      return {
        nodes: dto.nodes,
        validation: this.validation.validateTree(dto.nodes),
        budgetValidation,
        resolved: false,
        strategy: dto.strategy,
      };
    }

    const normalizedNodes = this.validation.normalizeTreeToBudget(dto.nodes, Number(dto.budgetHours));
    const validation = this.validation.validateTree(normalizedNodes);
    const budgetValidation = this.validation.validateBudget(normalizedNodes, Number(dto.budgetHours));

    return {
      nodes: normalizedNodes,
      validation,
      budgetValidation,
      resolved: true,
      strategy: dto.strategy,
    };
  }

  @Post(':id/wbs/suggest-decomposition')
  @ApiOperation({
    summary: 'Suggest decomposition for a WBS node violating 8/80',
  })
  @ApiResponse({ status: 200, description: 'Decomposition suggestion.' })
  async suggestDecomposition(@Param('id') _id: string, @Body() dto: SuggestDecompositionDto) {
    const suggestion = await this.validation.suggestDecomposition(dto);
    return { suggestion };
  }

  @Post(':id/wbs/complete-leaf-tasks')
  @ApiOperation({
    summary: 'Generate only the missing micro-tasks of a leaf (after an audit)',
  })
  @ApiResponse({ status: 200, description: 'Additional micro-tasks for the leaf.' })
  async completeLeafTasks(@Param('id') id: string, @Body() dto: CompleteLeafTasksDto) {
    const project = await this.projectsService.findOne(id);
    if (!project) throw new NotFoundException('Project not found');

    const result = await this.wbsService.completeLeafTasks({
      leafNode: dto.leafNode,
      nodePath: dto.nodePath,
      project,
      existingTaskNames: dto.existingTaskNames,
      missingHours: dto.missingHours,
      preferences: dto.preferences,
    });
    return {
      ...result,
      message: `📝 ${result.tasks.length} micro-tarefas adicionais geradas`,
    };
  }

  @Post(':id/wbs/audit-leaf-discrepancy')
  @ApiOperation({
    summary: 'Audit a leaf discrepancy (WBS estimate vs generated micro-tasks)',
  })
  @ApiResponse({
    status: 200,
    description: 'Audit result with diagnosis and suggested action.',
  })
  async auditLeafDiscrepancy(@Param('id') id: string, @Body() dto: AuditLeafDiscrepancyDto) {
    const project = await this.projectsService.findOne(id);
    if (!project) throw new NotFoundException('Project not found');

    return this.auditService.auditLeafDiscrepancy(project, dto);
  }
}
