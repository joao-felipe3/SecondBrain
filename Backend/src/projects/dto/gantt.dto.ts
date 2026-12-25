import type { CPMDiagnosticsDto } from '../../tasks/dto/dependencies/cpm-diagnostics.dto';

export interface GanttTaskItem {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  durationHours: number;
  earlyStart: number;
  earlyFinish: number;
  lateStart: number;
  lateFinish: number;
  slack: number;
  isCritical: boolean;
  progress: number;
  isConcluded: boolean;
  priority: number;
  parentWbsNodeId?: string;
  wbsPath?: string;
}

export interface GanttDependencyItem {
  id: string;
  fromTaskId: string;
  toTaskId: string;
  relationship: 'finish-to-start' | 'start-to-start' | 'finish-to-finish';
  reason?: string;
  isAutoIdentified: boolean;
}

export interface GanttDataResponse {
  projectId: string;
  projectName: string;
  projectStartDate: string;
  projectDeadline: string | null;
  projectDurationHours: number;
  tasks: GanttTaskItem[];
  dependencies: GanttDependencyItem[];
  criticalPath: string[];
  alerts: string[];
  diagnostics?: CPMDiagnosticsDto;
  packageCriticality?: Array<{
    packageId: string;
    packagePath?: string;
    taskCount: number;
    criticalTaskCount: number;
    criticalRatio: number;
    minSlack: number;
    criticalDuration: number;
    criticalPathTaskCount: number;
    score: number;
  }>;
}

export interface GanttQueryOptions {
  includeCompleted?: boolean;
}

export interface GanttTimeWindow {
  startDate: string;
  endDate: string;
}
