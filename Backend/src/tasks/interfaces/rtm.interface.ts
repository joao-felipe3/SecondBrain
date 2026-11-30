import { JourneyKind } from '../schemas/requirement.schema';
import type { JourneyBalance } from '../services/traceability/utils/journey-balance.util';
import { Requirement } from '../entities/requirement.entity';
import type { JourneyScope } from '../services/traceability/utils/rtm-scope.util';

export interface RTMRequirementData {
  id: string;
  description: string;
  type: string;
  status: string;
  kind: JourneyKind;
  parentItemId?: string;
  hierarchyLevel: number;
  /** Escopo na WBS e andamento nas ondas */
  scope?: JourneyScope;
}

export interface RTMPackageData {
  id: string;
  name: string;
  path: string;
  estimatedHours: number;
}

export interface RTMTaskData {
  id: string;
  name: string;
  wbsNodeId?: string;
  wbsNodeName: string;
}

export interface RequirementMaps {
  byId: Map<string, Requirement>;
  childrenByParent: Map<string, Requirement[]>;
}

export interface ValidationIssues {
  unmappedRequirements: string[];
  risks: string[];
}

export interface RTMValidation {
  isValid: boolean;
  /** Itens fora do escopo da WBS (nenhum pacote os contempla) */
  unmappedRequirements: string[];
  /** Itens cuja onda está no horizonte e ainda não virou tarefas */
  dueRequirements?: string[];
  risks: string[];
  coverage: number;
}

export interface RTMMatrixData {
  requirements: RTMRequirementData[];
  tasks: RTMTaskData[];
  packages: RTMPackageData[];
  matrix: Map<string, Set<string>>;
  validation: RTMValidation;
  /** Equilíbrio da jornada no tempo (linha do tempo por item, progresso em horas e alertas) */
  balance?: JourneyBalance;
}
