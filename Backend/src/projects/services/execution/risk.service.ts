import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, Types } from 'mongoose';
import { Risk, RiskDocument } from '../../schemas/risk.schema';
import { GeminiService } from '../../../ai/services/core/gemini.service';
import { buildRiskAssessmentPrompt } from '../../../ai/prompts';
import { CreateRiskDto, UpdateRiskDto } from '../../dto/risk.dto';
import { AiOutputInvalidError, generateValidated } from '../../../ai/guardrails/validated-generation';
import { RiskProjectService } from './risk-project.service';
import { riskContextBlock } from './utils/risk-context.util';
import { normalizeSignal } from './utils/risk-signal.util';
import { RISK_RESPONSES, RiskResponse } from '../../schemas/risk.schema';
import {
  RiskSeverity,
  LLMRiskAssessmentResponse,
  RiskStatus,
  RiskRecommendedAction,
  RiskIntervention,
  RiskStatistics,
  RiskInterventionsResponse,
} from '../../interfaces/risk.interface';
import { MethodResearchService } from '../review/method-research.service';
import { envString } from '../../../config/env';

@Injectable()
export class RiskService {
  private readonly logger = new Logger(RiskService.name);

  constructor(
    @InjectModel(Risk.name) private riskModel: Model<RiskDocument>,
    private readonly geminiService: GeminiService,
    private readonly riskProjectService: RiskProjectService,
    private readonly research: MethodResearchService,
  ) {}

  /**
   * Avalia os riscos do projeto real (contexto montado no backend). `note` é só uma observação extra
   * do usuário. Reavaliar substitui os riscos gerados por IA que o usuário ainda não tratou; os que
   * ele criou à mão ou já está mitigando, resolveu ou aceitou ficam.
   */
  async assessRisks(projectId: string, note = '', useResearch = false): Promise<Risk[]> {
    try {
      const context = await this.riskProjectService.buildContext(projectId, note);
      const contextText = context
        ? riskContextBlock(context)
        : `Projeto pessoal.${note.trim() ? ` ${note.trim()}` : ''}`;
      // pré-mortem com pesquisa real: só quando o usuário pediu, e só o texto já guardado no servidor
      const premortem = useResearch ? await this.research.contextFor(projectId, 'premortem') : null;
      const generatedRisks = await this.proposeRisks(contextText, premortem?.text);
      // Sem riscos novos, mantém os antigos (não apaga nada por uma resposta vazia)
      if (generatedRisks.length === 0) return [];

      await this.riskModel.deleteMany({
        projectId: new Types.ObjectId(String(projectId)),
        status: 'identificado',
        taskId: { $in: [null, undefined] },
        // riscos em que o usuário já decidiu o que fazer ficam
        response: { $in: [null, undefined] },
        $or: [{ source: 'ai' }, { source: { $exists: false } }],
      } as QueryFilter<RiskDocument>);

      const savedRisks: Risk[] = [];
      for (const risk of generatedRisks) {
        const savedRisk = await this.createRisk(
          projectId,
          {
            description: risk.description.trim(),
            probability: Number(risk.probability) || 30,
            impact: Number(risk.impact) || 3,
            mitigationPlan: risk.mitigationPlan,
            trigger: risk.trigger,
            status: 'identificado',
          },
          'ai',
          {
            signal: normalizeSignal(risk.signal),
            suggestedResponse: RISK_RESPONSES.includes(risk.suggestedResponse as RiskResponse)
              ? risk.suggestedResponse
              : 'watch',
          },
        );
        savedRisks.push(savedRisk);
      }

      this.logger.debug(`${savedRisks.length} riscos identificados para projeto ${projectId}`);
      return savedRisks;
    } catch (error) {
      console.error('[RiskService.assessRisks] Error:', error);
      const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
      this.logger.error(
        `Erro ao avaliar riscos: ${errorMessage}`,
        error instanceof Error ? error.stack : '',
      );
      return [];
    }
  }

  /**
   * Pede à IA os riscos do projeto descrito em `contextText` e devolve os válidos, sem gravar nada. Saída fora do formato
   * vira lista vazia. `premortemText` é o texto da pesquisa de causas reais de falha, já delimitado como dado.
   */
  async proposeRisks(
    contextText: string,
    premortemText?: string,
  ): Promise<LLMRiskAssessmentResponse['risks']> {
    const prompt = buildRiskAssessmentPrompt(
      premortemText
        ? `${contextText}

${premortemText}
Prefira, entre os riscos, as causas reais de falha da pesquisa que se aplicam a este projeto; cada risco com seu sinal de alerta e sua mitigação.`
        : contextText,
    );

    let parsedResponse: LLMRiskAssessmentResponse;
    try {
      parsedResponse = (await generateValidated(this.geminiService, 'projects.risk-assessment', prompt, {
        model: envString('GEMINI_STRONG_MODEL') ?? 'gemini-2.5-flash-lite',
        responseMimeType: 'application/json',
        temperature: 0.4,
        // Modelos que "pensam" gastam parte do limite no raciocínio antes do JSON
        maxOutputTokens: 8192,
      })) as unknown as LLMRiskAssessmentResponse;
    } catch (error) {
      if (!(error instanceof AiOutputInvalidError)) throw error;
      this.logger.warn(`Resposta do LLM fora do formato: ${error.issues}`);
      return [];
    }

    return (Array.isArray(parsedResponse.risks) ? parsedResponse.risks : []).filter(
      (risk) => typeof risk?.description === 'string' && risk.description.trim(),
    );
  }

  private calculateSeverity(probability: number, impact: number): RiskSeverity {
    const score = (probability / 100) * impact;
    if (score <= 1.5) return 'baixa';
    if (score <= 3) return 'média';
    return 'alta';
  }

  async createRisk(
    projectId: string,
    createRiskDto: CreateRiskDto,
    source: 'ai' | 'manual' = 'manual',
    extra: Partial<Risk> = {},
  ): Promise<Risk> {
    const probability = Math.min(100, Math.max(0, createRiskDto.probability));
    const impact = Math.min(5, Math.max(1, createRiskDto.impact));
    const severity = createRiskDto.severity || this.calculateSeverity(probability, impact);

    const { targetResolutionDate, ...rest } = createRiskDto;
    const dateParsed = targetResolutionDate ? new Date(targetResolutionDate) : undefined;

    return this.riskModel.create({
      ...rest,
      projectId: new Types.ObjectId(projectId),
      probability,
      impact,
      severity,
      targetResolutionDate: dateParsed,
      status: createRiskDto.status || 'identificado',
      source,
      ...extra,
    });
  }

  async updateRisk(riskId: string, updateRiskDto: UpdateRiskDto): Promise<Risk | null> {
    const existing = await this.riskModel.findById(String(riskId)).exec();
    if (!existing) {
      return null;
    }

    const updates: Partial<Risk> = {};
    if (updateRiskDto.description !== undefined) updates.description = String(updateRiskDto.description);
    if (updateRiskDto.status !== undefined) updates.status = updateRiskDto.status;
    if (updateRiskDto.mitigationPlan !== undefined)
      updates.mitigationPlan = String(updateRiskDto.mitigationPlan);
    if (updateRiskDto.owner !== undefined) updates.owner = String(updateRiskDto.owner);

    if (updateRiskDto.targetResolutionDate !== undefined) {
      updates.targetResolutionDate = updateRiskDto.targetResolutionDate
        ? new Date(updateRiskDto.targetResolutionDate)
        : undefined;
    }

    // Se probabilidade ou impacto mudarem e a severidade não for fornecida explicitamente, recalculamos
    const probability =
      updateRiskDto.probability !== undefined ? updateRiskDto.probability : existing.probability;
    const impact = updateRiskDto.impact !== undefined ? updateRiskDto.impact : existing.impact;

    if (updateRiskDto.probability !== undefined || updateRiskDto.impact !== undefined) {
      updates.probability = Math.min(100, Math.max(0, probability));
      updates.impact = Math.min(5, Math.max(1, impact));

      if (!updateRiskDto.severity) {
        updates.severity = this.calculateSeverity(updates.probability, updates.impact);
      }
    } else if (updateRiskDto.severity) {
      updates.severity = updateRiskDto.severity;
    }

    return this.riskModel
      .findByIdAndUpdate(String(riskId), { $set: updates }, { returnDocument: 'after' })
      .exec();
  }

  async getRisksByProject(projectId: string): Promise<RiskDocument[]> {
    return this.riskModel
      .find({ projectId: new Types.ObjectId(String(projectId)) })
      .sort({ createdAt: -1 })
      .exec();
  }

  async getRisksBySeverity(projectId: string, severity: RiskSeverity): Promise<RiskDocument[]> {
    return this.riskModel
      .find({
        projectId: new Types.ObjectId(String(projectId)),
        severity,
      })
      .exec();
  }

  async updateMitigationPlan(riskId: string, mitigationPlan: string): Promise<Risk | null> {
    return this.riskModel
      .findByIdAndUpdate(
        String(riskId),
        { $set: { mitigationPlan: String(mitigationPlan) } },
        { returnDocument: 'after' },
      )
      .exec();
  }

  async updateRiskStatus(riskId: string, status: RiskStatus): Promise<Risk | null> {
    return this.riskModel
      .findByIdAndUpdate(String(riskId), { $set: { status } }, { returnDocument: 'after' })
      .exec();
  }

  /** "Virar tarefa": a ação de mitigação vira micro-tarefa da onda atual e o risco passa a "mitigando" */
  async createMitigationTask(
    projectId: string,
    riskId: string,
  ): Promise<{ risk: Risk | null; taskId: string; waveNumber: number | null }> {
    const risk = await this.riskModel.findById(String(riskId)).exec();
    if (!risk || String(risk.projectId) !== String(projectId)) {
      throw new NotFoundException('Risco não encontrado');
    }
    const { taskId, waveNumber } = await this.riskProjectService.createMitigationTask(projectId, {
      description: risk.description,
      trigger: risk.trigger,
      mitigationPlan: risk.mitigationPlan,
    });
    const updated = await this.riskModel
      .findByIdAndUpdate(
        String(riskId),
        { $set: { taskId, status: 'mitigando' } },
        { returnDocument: 'after' },
      )
      .exec();
    return { risk: updated, taskId, waveNumber };
  }

  async deleteRisk(riskId: string): Promise<Risk | null> {
    return this.riskModel.findByIdAndDelete(String(riskId)).exec();
  }

  async getRiskStatistics(projectId: string): Promise<RiskStatistics> {
    const risks = await this.getRisksByProject(projectId);

    const byStatus: Record<RiskStatus, number> = {
      identificado: 0,
      mitigando: 0,
      resolvido: 0,
      aceito: 0,
    };

    const bySeverity: Record<RiskSeverity, number> = {
      baixa: 0,
      média: 0,
      alta: 0,
    };

    for (const risk of risks) {
      byStatus[risk.status]++;
      bySeverity[risk.severity]++;
    }

    return {
      total: risks.length,
      byStatus,
      bySeverity,
    };
  }

  async getRiskInterventions(projectId: string): Promise<RiskInterventionsResponse> {
    const risks = await this.getRisksByProject(projectId);

    const interventions: RiskIntervention[] = risks
      .map((risk) => {
        const score = (Number(risk.probability || 0) / 100) * Number(risk.impact || 0);

        let recommendedAction: RiskRecommendedAction = 'monitorar';
        let rationale = 'Risco controlado; manter monitoramento ativo.';
        let confidence = 0.55;

        if (risk.severity === 'alta' && risk.status === 'identificado') {
          recommendedAction = 'reduzir-escopo';
          rationale = 'Severidade alta e sem mitigacao ativa: reduzir escopo evita atraso em cascata.';
          confidence = 0.9;
        } else if (risk.severity === 'alta' && risk.status === 'mitigando') {
          recommendedAction = 'trocar-estrategia';
          rationale = 'Risco alto em mitigacao: revisar abordagem pode aumentar chance de sucesso.';
          confidence = 0.82;
        } else if (score >= 2 && risk.status !== 'resolvido') {
          recommendedAction = 'pausa-planejada';
          rationale = 'Impacto relevante: uma pausa curta para replanejar reduz retrabalho.';
          confidence = 0.72;
        }

        return {
          riskId: String(risk._id),
          description: risk.description,
          severity: risk.severity,
          status: risk.status,
          recommendedAction,
          rationale,
          confidence: Number(confidence.toFixed(2)),
        };
      })
      .sort((a, b) => b.confidence - a.confidence);

    const criticos = interventions.filter((item) => item.severity === 'alta').length;
    const recomendacoesPrioritarias = interventions.filter(
      (item) => item.recommendedAction !== 'monitorar',
    ).length;

    return {
      summary: {
        total: interventions.length,
        criticos,
        recomendacoesPrioritarias,
      },
      interventions,
    };
  }
}
