import { Injectable, Logger } from '@nestjs/common';
import { RiskResponseService } from '../services/execution/risk-response.service';
import { PaceService } from '../services/strategy/pace.service';
import { dependencyFindings, ObserverFinding, paceFindings, riskFindings } from './observer.util';

export interface ObserverReport {
  findings: ObserverFinding[];
  /** o que não deu para conferir desta vez */
  unavailable: Array<ObserverFinding['kind']>;
}

/** Reúne o que há para conferir num projeto em andamento. Só lê. */
@Injectable()
export class ObserverService {
  private readonly logger = new Logger(ObserverService.name);

  constructor(
    private readonly pace: PaceService,
    private readonly risks: RiskResponseService,
  ) {}

  async report(projectId: string): Promise<ObserverReport> {
    const checks: Array<[ObserverFinding['kind'], () => Promise<ObserverFinding[]>]> = [
      ['pace', async () => paceFindings((await this.pace.getOverview(projectId)).forecast)],
      ['risk', async () => riskFindings(await this.risks.board(projectId))],
      [
        'dependency',
        async () => dependencyFindings((await this.pace.getDependencyMap(projectId)).waves),
      ],
    ];
    const results = await Promise.allSettled(checks.map(([, check]) => check()));

    const report: ObserverReport = { findings: [], unavailable: [] };
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') report.findings.push(...result.value);
      else {
        report.unavailable.push(checks[i][0]);
        this.logger.warn(`Observador: ${checks[i][0]} falhou: ${String(result.reason)}`);
      }
    });
    report.findings.sort((a, b) => Number(a.level === 'info') - Number(b.level === 'info'));
    return report;
  }
}
