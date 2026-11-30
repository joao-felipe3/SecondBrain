import { Injectable } from '@nestjs/common';
import { RequirementType, JourneyKind } from '../../schemas/requirement.schema';
import { RTMJourneyService } from './rtm-journey.service';
import { OrphanSuggestion, RTMScopeService, ScopeLinkResult } from './rtm-scope.service';

@Injectable()
export class RTMAiService {
  constructor(
    private readonly journeyService: RTMJourneyService,
    private readonly scopeService: RTMScopeService,
  ) {}

  generateRequirements(smartObjective: Record<string, string | undefined>): Promise<
    Array<{
      description: string;
      type: RequirementType;
      kind?: JourneyKind;
      ref?: string;
      parentRef?: string;
    }>
  > {
    return this.journeyService.generateRequirements(smartObjective);
  }

  linkToWbs(projectId: string): Promise<ScopeLinkResult> {
    return this.scopeService.linkToWbs(projectId);
  }

  createMissingPackages(projectId: string): Promise<ScopeLinkResult> {
    return this.scopeService.createMissingPackages(projectId);
  }

  suggestOrphanLinks(projectId: string, packageIds: string[]): Promise<OrphanSuggestion[]> {
    return this.scopeService.suggestOrphanLinks(projectId, packageIds);
  }

  linkPackages(
    projectId: string,
    links: Array<{ packageId: string; itemId: string }>,
  ): Promise<ScopeLinkResult> {
    return this.scopeService.linkPackages(projectId, links);
  }

  setPackages(requirementId: string, wbsNodeIds: string[]): Promise<boolean> {
    return this.scopeService.setPackages(requirementId, wbsNodeIds);
  }
}
