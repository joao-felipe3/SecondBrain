import { sanitizeAiText, sanitizeAiValue } from '../../../ai/guardrails/sanitize-output';
import { checkAiValue, keepValidItems } from '../../../ai/guardrails/validated-generation';
import { Injectable, Logger } from '@nestjs/common';
import { GeminiService } from '../../../ai/services/core/gemini.service';
import { ContextWindowManager, shortenText } from '../../../ai/context/context-window';
import { AiUnavailableError } from '../../../shared/errors';
import {
  SmartObjectiveDto,
  CatchballRequestDto,
  CatchballResponseDto,
  SuggestAnswerDto,
  RefineObjectiveDto,
} from '../../dto/smart-objective.dto';
import {
  buildCatchballQuestionsPrompt,
  buildSuggestAnswerPrompt,
  buildSmartObjectivePrompt,
  buildEffortEstimatePrompt,
  type SmartRealityContext,
} from '../../../ai/prompts';
import {
  assessFeasibility,
  formatDateBr,
  normalizeEffortEstimate,
} from './utils/smart-feasibility.util';

interface ConversationContext {
  projectContext: string;
}

/** Máximo de perguntas aceitas da IA (o prompt pede 6, uma por dimensão do SMART) */
const MAX_QUESTIONS = 8;

/** Usadas só quando a resposta da IA não pode ser lida: uma por dimensão do SMART */
const FALLBACK_QUESTIONS = [
  'O que exatamente você quer entregar ou alcançar com este projeto?',
  'Como você vai medir o progresso e saber que alcançou o resultado (números, indicadores ou marcos)?',
  'Quais recursos, conhecimentos e limitações atuais podem facilitar ou dificultar o projeto?',
  'Por que este projeto é importante agora e que benefício você espera?',
  'Qual é o prazo final e quais marcos intermediários você consegue definir?',
  'Quantas horas por semana você consegue dedicar a este projeto?',
] as const;

/** O que fica no lugar de uma resposta antiga tirada do histórico para caber no limite do prompt. */
const OMITTED_ANSWER = '(resposta anterior omitida para caber no limite)';

@Injectable()
export class PlanningService {
  private readonly logger = new Logger(PlanningService.name);
  private conversationHistory = new Map<string, ConversationContext>();

  constructor(private readonly geminiService: GeminiService) {}

  async startCatchball(projectData: CatchballRequestDto): Promise<CatchballResponseDto> {
    const conversationId = this.generateConversationId();

    const goalsContext: string[] = [];
    if (projectData.shortTermGoal) goalsContext.push(`Curto prazo: ${projectData.shortTermGoal}`);
    if (projectData.midTermGoal) goalsContext.push(`Médio prazo: ${projectData.midTermGoal}`);
    if (projectData.longTermGoal) goalsContext.push(`Longo prazo: ${projectData.longTermGoal}`);

    const prompt = buildCatchballQuestionsPrompt(projectData);

    try {
      const response = await this.geminiService.generateContent(prompt, {
        promptId: 'projects.catchball-questions',
      });
      const questions = this.parseQuestionsFromResponse(response);

      // Armazena histórico com todos os dados
      const projectContext = `Nome: ${projectData.projectName}\nDescrição: ${projectData.projectDescription}\n${goalsContext.join('\n')}${
        projectData.materialsContext
          ? `
${projectData.materialsContext}`
          : ''
      }`;
      this.conversationHistory.set(conversationId, { projectContext });

      return { questions, conversationId };
    } catch (error) {
      this.logger.error(
        'Erro ao gerar perguntas de Catchball:',
        error instanceof Error ? error.stack : error,
      );
      throw new AiUnavailableError('Não foi possível iniciar o planejamento com IA');
    }
  }

  async suggestAnswer(dto: SuggestAnswerDto): Promise<string> {
    const history = this.conversationHistory.get(dto.conversationId);
    // A conversa vive só na memória do servidor: se ele reiniciou, usa o contexto enviado pelo cliente
    const projectContext = history?.projectContext || dto.projectContext || '';

    // histórico longo: as respostas mais antigas viram um marcador (a numeração continua certa) e, se ainda não
    // couber, cada resposta é encurtada; as instruções do prompt nunca são cortadas (Fase 7, item 11)
    const { prompt } = await ContextWindowManager.fitHistory({
      promptId: 'projects.catchball-suggest-answer',
      history: (dto.previousAnswers ?? []).filter((answer) => answer && answer.trim()),
      build: (previousAnswers) =>
        buildSuggestAnswerPrompt({
          questionIndex: dto.questionIndex,
          question: dto.question,
          projectContext,
          previousAnswers,
        }),
      omit: () => OMITTED_ANSWER,
      shorten: shortenText,
    });

    try {
      const response = await this.geminiService.generateContent(prompt, {
        promptId: 'projects.catchball-suggest-answer',
      });
      // Some models/providers may still wrap the answer in JSON.
      const parsed = this.tryParseJson<{ suggestedAnswer?: string }>(response);
      const suggestion =
        parsed && typeof parsed.suggestedAnswer === 'string' && parsed.suggestedAnswer.trim()
          ? this.cleanSuggestion(parsed.suggestedAnswer)
          : this.cleanSuggestion(response);

      if (!suggestion) {
        throw new Error('A IA não retornou uma sugestão');
      }
      return sanitizeAiText(suggestion, 4000);
    } catch (error) {
      this.logger.error(
        'Erro ao gerar sugestão de resposta:',
        error instanceof Error ? error.stack : error,
      );
      throw new AiUnavailableError('Não foi possível gerar sugestão de resposta');
    }
  }

  async generateSmartObjective(dto: RefineObjectiveDto): Promise<SmartObjectiveDto> {
    const history = this.conversationHistory.get(dto.conversationId);
    const smart = await this.generateSmartFrom({
      projectContext: history?.projectContext || '',
      answers: dto.answers,
    });
    // Limpa histórico após uso
    this.conversationHistory.delete(dto.conversationId);
    return smart;
  }

  /**
   * O SMART a partir do contexto e das respostas, sem depender da conversa em memória: é por aqui que o agente gera o
   * SMART. `feedback` é o que a conferência reprovou na tentativa anterior.
   */
  async generateSmartFrom(params: {
    projectContext: string;
    answers: string[];
    feedback?: string[];
  }): Promise<SmartObjectiveDto> {
    const { projectContext, feedback } = params;
    const dto = { answers: params.answers };

    // 1) Quanto a meta EXIGE × quanto cabe no prazo pedido (sem isso o SMART promete o impossível)
    const reality = await this.assessReality(projectContext, dto.answers);

    // todas as respostas contam para o SMART: acima do orçamento, cada uma é encurtada, nenhuma sai
    const { prompt } = await ContextWindowManager.fitHistory({
      promptId: 'projects.smart-objective',
      history: dto.answers,
      keepLast: dto.answers.length,
      build: (answers) =>
        buildSmartObjectivePrompt({
          projectContext,
          answers,
          ...(reality ? { reality: reality.context } : {}),
          ...(feedback?.length ? { feedback } : {}),
        }),
      shorten: shortenText,
    });

    let response: string;
    try {
      response = await this.geminiService.generateContent(prompt, {
        promptId: 'projects.smart-objective',
      });
    } catch (error) {
      this.logger.error('Erro ao gerar objetivo SMART:', error instanceof Error ? error.stack : error);
      throw new AiUnavailableError('Não foi possível gerar o objetivo SMART');
    }

    // Parsing errors should keep their more specific message.
    const smartObjective = this.parseSmartObjectiveFromResponse(response);

    return reality ? { ...smartObjective, ...reality.fields } : smartObjective;
  }

  /**
   * Estima o esforço da meta com a IA e faz a conta de viabilidade de forma determinística.
   * Falhas aqui não impedem o SMART: ele só sai sem a realidade de esforço (como antes).
   */
  private async assessReality(
    projectContext: string,
    answers: string[],
  ): Promise<{ context: SmartRealityContext; fields: Partial<SmartObjectiveDto> } | null> {
    const now = new Date();
    try {
      const { prompt } = await ContextWindowManager.fitHistory({
        promptId: 'projects.effort-estimate',
        history: answers,
        keepLast: answers.length,
        build: (fitted) =>
          buildEffortEstimatePrompt({ projectContext, answers: fitted, today: formatDateBr(now) }),
        shorten: shortenText,
      });
      const response = await this.geminiService.generateContent(prompt, {
        promptId: 'projects.effort-estimate',
      });
      const checked = checkAiValue('projects.effort-estimate', this.extractJson(response));
      if (!checked.ok) return null;
      const parsed = checked.value;

      const effort = normalizeEffortEstimate(parsed.effort);
      const weeklyHours = Number(parsed.weeklyHours);
      if (!effort || !Number.isFinite(weeklyHours) || weeklyHours <= 0) return null;

      const requestedDeadline = this.parseIsoDate(parsed.requestedDeadline, now);
      const result = assessFeasibility({ effort, weeklyHours, requestedDeadline, now });

      this.logger.log(
        `[smart] esforço ~${effort.likelyHours}h, ${weeklyHours}h/sem, capacidade ${result.capacityHours}h, ` +
          `${result.feasible ? 'cabe' : `não cabe → prazo ${formatDateBr(result.deadline)}`}`,
      );

      return {
        context: {
          ...effort,
          weeklyHours,
          feasible: result.feasible,
          deadline: formatDateBr(result.deadline),
          ...(requestedDeadline
            ? {
                requestedDeadline: formatDateBr(requestedDeadline),
                capacityHours: Math.round(result.capacityHours),
                requiredWeeklyHours: result.requiredWeeklyHours,
                coveragePct: Math.round(result.coverageAtRequested * 100),
              }
            : {}),
        },
        fields: {
          weeklyHours,
          effort,
          ...(requestedDeadline
            ? {
                capacityHours: result.capacityHours,
                requestedDeadline: requestedDeadline.toISOString(),
              }
            : {}),
          deadline: result.deadline.toISOString(),
          deadlineAdjusted: Boolean(requestedDeadline) && !result.feasible,
        },
      };
    } catch (error) {
      this.logger.warn(
        `Estimativa de esforço indisponível; SMART sem conta de viabilidade: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  /** "AAAA-MM-DD" no futuro → Date ao meio-dia (evita virar o dia por fuso); senão null. */
  private parseIsoDate(value: unknown, now: Date): Date | null {
    if (typeof value !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
    if (Number.isNaN(date.getTime()) || date.getTime() <= now.getTime()) return null;
    return date;
  }

  private generateConversationId(): string {
    return `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private tryParseJson<T>(response: string): T | null {
    try {
      let cleanResponse = String(response || '').trim();
      if (!cleanResponse) return null;

      // Remove ```json ... ``` or ``` ... ```
      if (cleanResponse.startsWith('```')) {
        cleanResponse = cleanResponse
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/```\s*$/i, '')
          .trim();
      }

      // Quick guard: avoid throwing on plain text responses.
      const first = cleanResponse[0];
      if (first !== '{' && first !== '[') return null;

      const parsed: T = JSON.parse(cleanResponse) as T;
      return parsed;
    } catch {
      return null;
    }
  }

  /**
   * Extrai um JSON da resposta da IA: aceita blocos ```json e texto solto em volta
   * (do primeiro `[` ou `{` ao último `]` ou `}`).
   */
  private extractJson(response: string): unknown {
    const direct = this.tryParseJson<unknown>(response);
    if (direct !== null) return direct;

    const text = String(response || '');
    for (const [open, close] of [
      ['[', ']'],
      ['{', '}'],
    ] as const) {
      const start = text.indexOf(open);
      const end = text.lastIndexOf(close);
      if (start !== -1 && end > start) {
        try {
          return JSON.parse(text.slice(start, end + 1)) as unknown;
        } catch {
          // tenta o próximo formato
        }
      }
    }
    return null;
  }

  /** Remove aspas, formatação e blocos de código que a IA às vezes coloca em volta da sugestão. */
  private cleanSuggestion(text: string): string {
    return String(text || '')
      .trim()
      .replace(/^```(?:\w+)?\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim()
      .replace(/^["“](.*)["”]$/s, '$1')
      .trim();
  }

  private parseQuestionsFromResponse(response: string): string[] {
    try {
      const parsed = this.extractJson(response);
      const rawQuestions: unknown = Array.isArray(parsed)
        ? parsed
        : (parsed as { questions?: unknown } | null)?.questions;

      if (
        !Array.isArray(rawQuestions) ||
        !rawQuestions.every((question): question is string => typeof question === 'string')
      ) {
        throw new Error('Resposta não é um array de perguntas');
      }

      // Remove vazias e repetidas; limita o total para não cansar o usuário
      const questions = Array.from(
        new Set(keepValidItems('projects.catchball-questions', rawQuestions)),
      ).slice(0, MAX_QUESTIONS);

      if (questions.length === 0) {
        throw new Error('Nenhuma pergunta válida na resposta');
      }

      return questions;
    } catch (error) {
      this.logger.error(
        'Erro ao fazer parse das perguntas:',
        error instanceof Error ? error.stack : error,
      );
      this.logger.warn(`A resposta que falhou no parse tinha ${String(response).length} caracteres`);

      // Fallback: uma pergunta por dimensão do SMART, sem jargão de nenhum tipo de projeto
      return [...FALLBACK_QUESTIONS];
    }
  }

  private parseSmartObjectiveFromResponse(response: string): SmartObjectiveDto {
    try {
      let cleanResponse = response.trim();

      if (cleanResponse.startsWith('```')) {
        cleanResponse = cleanResponse.replace(/^```(?:json)?\s*/, '').replace(/```\s*$/, '');
      }

      cleanResponse = cleanResponse.trim();

      const smartObj = sanitizeAiValue(JSON.parse(cleanResponse)) as Record<string, unknown>;
      const weeklyHours = Number(smartObj.weeklyHours);

      return {
        specific: typeof smartObj.specific === 'string' ? smartObj.specific : '',
        measurable: typeof smartObj.measurable === 'string' ? smartObj.measurable : '',
        achievable: typeof smartObj.achievable === 'string' ? smartObj.achievable : '',
        relevant: typeof smartObj.relevant === 'string' ? smartObj.relevant : '',
        temporal: typeof smartObj.temporal === 'string' ? smartObj.temporal : '',
        ...(Number.isFinite(weeklyHours) && weeklyHours > 0 ? { weeklyHours } : {}),
        summary: typeof smartObj.summary === 'string' ? smartObj.summary : '',
        risks: Array.isArray(smartObj.risks)
          ? smartObj.risks.filter((r): r is string => typeof r === 'string')
          : [],
      };
    } catch (error) {
      this.logger.error(
        'Erro ao fazer parse do objetivo SMART:',
        error instanceof Error ? error.stack : error,
      );
      this.logger.warn(
        `A resposta do SMART que falhou no parse tinha ${String(response).length} caracteres`,
      );
      throw new AiUnavailableError('Não foi possível processar o objetivo SMART');
    }
  }
}
