import { Injectable } from '@nestjs/common';
import { RequirementType, JourneyKind } from '../../schemas/requirement.schema';
import type { TaskRecord as Task } from '../../domain/task.types';
import { Requirement } from '../../entities/requirement.entity';
import { RTMValidation, RTMMatrixData } from '../../interfaces/rtm.interface';
import { RTMCrudService } from './rtm-crud.service';
import { RTMAiService } from './rtm-ai.service';
import { RTMValidationService } from './rtm-validation.service';
import { MapRequirementToTaskDto, SaveRequirementDto } from '../../dto';
import type { ScopeLinkResult, OrphanSuggestion } from './rtm-scope.service';

// Re-export interfaces for backwards compatibility
export { RTMValidation, RTMMatrixData } from '../../interfaces/rtm.interface';

@Injectable()
export class RTMService {
  constructor(
    private readonly crud: RTMCrudService,
    private readonly ai: RTMAiService,
    private readonly validation: RTMValidationService,
  ) {}

  // ===========================================================================
  // CRUD — delegações para RTMCrudService
  // ===========================================================================

  getRequirements(projectId: string): Promise<Requirement[]> {
    return this.crud.getRequirements(projectId);
  }

  saveRequirements(projectId: string, requirementsData: SaveRequirementDto[]): Promise<Requirement[]> {
    return this.crud.saveRequirements(projectId, requirementsData);
  }

  deleteRequirement(requirementId: string): Promise<boolean> {
    return this.crud.deleteRequirement(requirementId);
  }

  deleteAllRequirements(projectId: string): Promise<number> {
    return this.crud.deleteAllRequirements(projectId);
  }

  mapRequirementToTask(dto: MapRequirementToTaskDto): Promise<Requirement | null> {
    return this.crud.mapRequirementToTask(dto);
  }

  unmapRequirementFromTask(requirementId: string, taskId: string): Promise<Requirement | null> {
    return this.crud.unmapRequirementFromTask(requirementId, taskId);
  }

  // ===========================================================================
  // AI — delegações para RTMAiService
  // ===========================================================================

  generateRequirements(smartObjective: Record<string, string | undefined>): Promise<
    Array<{
      description: string;
      type: RequirementType;
      kind?: JourneyKind;
      ref?: string;
      parentRef?: string;
    }>
  > {
    return this.ai.generateRequirements(smartObjective);
  }

  /** IA: vincula os itens da jornada aos pacotes da WBS que os executam */
  linkToWbs(projectId: string): Promise<ScopeLinkResult> {
    return this.ai.linkToWbs(projectId);
  }

  /** IA: cria pacotes na WBS para os itens que nenhum pacote contempla */
  createMissingPackages(projectId: string): Promise<ScopeLinkResult> {
    return this.ai.createMissingPackages(projectId);
  }

  /** IA: sugere o item de cada pacote órfão (sem gravar) */
  suggestOrphanLinks(projectId: string, packageIds: string[]): Promise<OrphanSuggestion[]> {
    return this.ai.suggestOrphanLinks(projectId, packageIds);
  }

  /** Salva os vínculos pacote → item escolhidos pelo usuário */
  linkPackages(
    projectId: string,
    links: Array<{ packageId: string; itemId: string }>,
  ): Promise<ScopeLinkResult> {
    return this.ai.linkPackages(projectId, links);
  }

  /** Vínculo manual de um item aos pacotes da WBS */
  setPackages(requirementId: string, wbsNodeIds: string[]): Promise<boolean> {
    return this.ai.setPackages(requirementId, wbsNodeIds);
  }

  // ===========================================================================
  // Validation — delegações para RTMValidationService
  // ===========================================================================

  validateRTM(projectId: string): Promise<RTMValidation> {
    return this.validation.validateRTM(projectId);
  }

  getRTMMatrix(projectId: string, tasks: Task[]): Promise<RTMMatrixData> {
    return this.validation.getRTMMatrix(projectId, tasks);
  }
}
