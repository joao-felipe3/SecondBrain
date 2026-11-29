import { Injectable } from '@nestjs/common';
import { RequirementType, JourneyKind } from '../../schemas/requirement.schema';
import { RTMJourneyService } from './rtm-journey.service';
import { RTMScopeService, ScopeLinkResult } from './rtm-scope.service';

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

  setPackages(requirementId: string, wbsNodeIds: string[]): Promise<boolean> {
    return this.scopeService.setPackages(requirementId, wbsNodeIds);
  }
}
