import { z } from 'zod';
import { definePrompt } from './prompt-definition';
import {
  aiEnum,
  aiInt,
  aiLooseObject,
  aiNumber,
  aiOptionalNumber,
  aiRequiredText,
  aiText,
  aiTextList,
} from './output-schemas';
import {
  buildChecklistGenerationPrompt,
  buildChecklistWithHistoryPrompt,
  buildCompletionFeedbackPrompt,
  buildGeminiNextStepsPrompt,
  buildPertEstimatePrompt,
  buildTaskSuggestionsPrompt,
} from '../prompts/core/gemini.prompts';
import { buildInferInterLeafPrompt, buildInferWithAiPrompt } from '../prompts/tasks/dependency.prompts';
import {
  buildMethodResearchPrompt,
  buildAutonomousResearchPrompt,
  buildDeepResearchPrompt,
  buildPlanReviewPrompt,
} from '../prompts/projects/plan-review.prompts';
import {
  buildCalibrationEstimatePrompt,
  buildCalibrationResearchPrompt,
  buildNormsChecklistPrompt,
  buildNormsResearchPrompt,
  buildPremortemResearchPrompt,
} from '../prompts/projects/research.prompts';
import { buildAgentQuestionsPrompt } from '../prompts/projects/agent-questions.prompts';
import { buildBardWeeklyPrompt } from '../prompts/chronicles/bard-weekly.prompts';
import {
  buildMentorCounselPrompt,
  MENTOR_SUGGESTIONS,
} from '../prompts/chronicles/mentor-counsel.prompts';
import { buildMonitoringClassifyPrompt } from '../prompts/monitoring/classify-signal.prompts';
import { buildExtractRulePrompt } from '../prompts/monitoring/extract-rule.prompts';
import { buildWoopPrompt } from '../prompts/cognitive/woop.prompts';
import { buildProjectChatPrompt, buildProjectChatWebPrompt } from '../prompts/projects/chat.prompts';
import { buildExamTopicsPrompt } from '../prompts/projects/materials.prompts';
import { buildNutritionParseMealPrompt } from '../prompts/nutrition/parse-meal.prompts';
import { buildRelationshipResearchPrompt } from '../prompts/relationships/research-suggestions.prompts';
import { buildRpgEntityPrompt } from '../prompts/rpg/rpg-entity.prompts';
import { buildFeedbackPrompt, buildNextStepsPrompt } from '../prompts/tasks/feedback.prompts';
import { buildRiskAssessmentPrompt } from '../prompts/tasks/risk.prompts';
import {
  buildAutoMapBatchPrompt,
  buildGenerateRequirementsPrompt,
  buildGenerateTasksPrompt,
  buildOrphanLinkPrompt,
  buildScopeCreatePrompt,
  buildScopeLinkPrompt,
} from '../prompts/tasks/rtm.prompts';
import { buildDayPlanExplainPrompt } from '../prompts/tasks/day-plan-explain.prompts';
import { buildSplitStepsPrompt } from '../prompts/tasks/split-steps.prompts';
import { buildLinkSuggestPrompt } from '../prompts/tasks/link-suggest.prompts';
import { buildTaskEnrichPrompt } from '../prompts/tasks/task-enrich.prompts';
import { buildTaskDraftPrompt } from '../prompts/tasks/task-draft.prompts';
import {
  buildCatchballQuestionsPrompt,
  buildEffortEstimatePrompt,
  buildSmartObjectivePrompt,
  buildSuggestAnswerPrompt,
} from '../prompts/projects/planning.prompts';
import {
  buildWbsDecompositionPrompt,
  buildWbsGenerationPrompt,
  buildWbsThemeMapPrompt,
} from '../prompts/projects/wbs.prompts';
import { buildAuditPrompt } from '../prompts/projects/audit.prompts';
import { buildFixMonotonyPrompt } from '../prompts/projects/monotony.prompts';
import { buildSliceGoalsPrompt } from '../prompts/projects/rolling-wave.prompts';
import { buildYearlyGoalsPrompt } from '../prompts/projects/yearly-goals.prompts';
import {
  buildMicroTasksOutlinePrompt,
  buildMicroTasksOutlineWithPlanPrompt,
  buildMicroTasksPlannerPrompt,
  buildMicroTasksPrompt,
} from '../prompts/projects/microtask-outline.prompts';
import {
  buildMicroTaskDetailsBatchPrompt,
  buildMicroTaskDetailsPrompt,
  buildMicroTasksGeneratorPrompt,
} from '../prompts/projects/microtask-detail.prompts';
import { buildWikiAnswerPrompt } from '../prompts/wiki/wiki.prompts';
import { buildAcademyRoadmapPrompt } from '../prompts/academy/roadmap.prompts';
import {
  buildAcademyCuratePrompt,
  buildAcademyDeepResearchPrompt,
  buildAcademySummaryPrompt,
  buildAcademyTutorChatPrompt,
  buildAcademyTutorChatWebPrompt,
} from '../prompts/academy/study-assistant.prompts';
import {
  buildAcademyFlashcardsPrompt,
  buildAcademyQuizGradePrompt,
  buildAcademyQuizPrompt,
} from '../prompts/academy/practice.prompts';
import { buildAcademyCopingPrompt } from '../prompts/academy/focus.prompts';
import { buildAcademyProficiencyPrompt } from '../prompts/academy/mastery.prompts';

/*
 * Catálogo de prompts (Fase 7, Onda D, itens 9 e 10). A chave é o id (`contexto.nome`) e tem de ser igual ao `id`
 * da entrada; o teste do registro confere. Os textos não mudaram na migração: todos estão na versão 1.
 *
 * Fora do catálogo, de propósito: `buildRetryPrompt` (dependências) e `buildAntiRepetitionBlock` (micro-tarefas)
 * não são prompts, são pedaços somados a um prompt do catálogo; a chamada usa o id do prompt de origem.
 */

// --- formas reutilizadas ---------------------------------------------------------------------------------------

const wbsNode: z.ZodType<Record<string, unknown>> = z.lazy(() =>
  aiLooseObject({
    name: aiRequiredText(300),
    description: aiText(4000).nullish(),
    estimatedHours: aiOptionalNumber,
    children: z.array(wbsNode).nullish(),
    // de onde vem o pacote, quando há materiais: "nome do arquivo, p.N"
    sources: z.array(aiRequiredText(300)).max(6).optional().catch(undefined),
  }),
);

const microTaskOutlineItem = aiLooseObject({ name: aiRequiredText(300) });

const microTaskDraft = aiLooseObject({
  name: aiRequiredText(300),
  checklist: z.array(z.string()).nullish(),
  definitionOfDone: aiText(2000).nullish(),
});

const dependencyEdge = z.union([
  aiLooseObject({
    taskId: z.string().min(1),
    dependsOnTaskId: z.string().min(1),
    relationship: z.string().optional(),
    reason: z.string().optional(),
    confidence: aiNumber.pipe(z.number().min(0).max(1)).optional(),
  }),
  z.tuple([z.string().min(1), z.string().min(1), z.string().min(1).optional()]),
]);

const dependenciesOutput = aiLooseObject({
  dependencies: z.array(dependencyEdge).default([]),
});

const feedbackFields = aiLooseObject({
  celebration: aiText(1000).optional(),
  validation: aiText(1000).optional(),
  question: aiText(1000).optional(),
  suggestion: aiText(1000).optional(),
});

// --- catálogo -----------------------------------------------------------------------------------------------------

export const PROMPT_CATALOG = {
  // Tarefas
  'tasks.checklist': definePrompt({
    id: 'tasks.checklist',
    version: 1,
    description: 'Checklist de 3 a 8 itens para uma micro-tarefa',
    model: 'default',
    format: 'array',
    build: buildChecklistGenerationPrompt,
    output: aiTextList(300, 1, 20),
    budget: { maxPromptTokens: 2000 },
  }),
  'tasks.checklist-with-history': definePrompt({
    id: 'tasks.checklist-with-history',
    version: 1,
    description: 'Checklist de uma micro-tarefa a partir do histórico de tarefas parecidas',
    model: 'default',
    format: 'array',
    build: buildChecklistWithHistoryPrompt,
    output: aiTextList(300, 1, 20),
    budget: { maxPromptTokens: 4000 },
  }),
  'tasks.pert-estimate': definePrompt({
    id: 'tasks.pert-estimate',
    version: 1,
    description: 'Estimativa PERT (otimista, provável, pessimista) em minutos',
    model: 'default',
    format: 'object',
    build: buildPertEstimatePrompt,
    output: z
      .object({
        optimistic: aiNumber.pipe(z.number().positive()),
        likely: aiNumber.pipe(z.number().positive()),
        pessimistic: aiNumber.pipe(z.number().positive()),
      })
      .refine((v) => v.optimistic <= v.likely && v.likely <= v.pessimistic, {
        message: 'a ordem tem de ser otimista ≤ provável ≤ pessimista',
      }),
    budget: { maxPromptTokens: 2000 },
  }),
  'tasks.completion-feedback': definePrompt({
    id: 'tasks.completion-feedback',
    version: 1,
    description: 'Elogio, aprendizado e próximo passo depois de concluir uma tarefa',
    model: 'default',
    format: 'object',
    build: buildCompletionFeedbackPrompt,
    output: aiLooseObject({
      praise: aiText(1000).optional(),
      learning: aiText(1000).optional(),
      nextStep: aiText(1000).optional(),
      finalText: aiText(2000).optional(),
    }),
    budget: { maxPromptTokens: 3000 },
  }),
  'tasks.next-steps': definePrompt({
    id: 'tasks.next-steps',
    version: 1,
    description: 'Próximas ações sugeridas depois de uma tarefa',
    model: 'default',
    format: 'array',
    build: buildGeminiNextStepsPrompt,
    // uma lista de objetos; item sem título de texto é descartado pelo serviço, não invalida a lista
    output: z.array(aiLooseObject({})),
    budget: { maxPromptTokens: 3000 },
  }),
  'tasks.feedback-next-steps': definePrompt({
    id: 'tasks.feedback-next-steps',
    version: 1,
    description: 'Três próximos passos a partir do feedback de conclusão (sem chamador hoje)',
    model: 'default',
    format: 'array',
    build: buildNextStepsPrompt,
    output: z.array(aiLooseObject({ title: aiRequiredText(300), description: aiText(2000).optional() })),
    budget: { maxPromptTokens: 3000 },
  }),
  'tasks.suggestions': definePrompt({
    id: 'tasks.suggestions',
    version: 1,
    description: 'Sugestões de tarefas para um projeto',
    model: 'default',
    format: 'array',
    build: buildTaskSuggestionsPrompt,
    output: z.array(aiLooseObject({ name: aiRequiredText(300) })),
    budget: { maxPromptTokens: 6000 },
  }),
  'tasks.completion-review': definePrompt({
    id: 'tasks.completion-review',
    version: 1,
    description: 'Celebração, validação, pergunta e sugestão PDCA ao concluir uma tarefa',
    model: 'default',
    format: 'object',
    build: buildFeedbackPrompt,
    output: feedbackFields,
    budget: { maxPromptTokens: 3000 },
  }),
  'tasks.split-steps': definePrompt({
    id: 'tasks.split-steps',
    version: 1,
    description: 'Micro-passos de uma tarefa que ficou aberta, a partir do contexto dela',
    model: 'default',
    format: 'array',
    build: buildSplitStepsPrompt,
    output: aiTextList(300, 1, 12),
    budget: { maxPromptTokens: 2000 },
  }),
  'tasks.link-suggest': definePrompt({
    id: 'tasks.link-suggest',
    version: 1,
    description: 'Escolhe, entre alvos que já existem no app, onde o trabalho de uma tarefa acontece',
    model: 'default',
    format: 'array',
    build: buildLinkSuggestPrompt,
    output: z.array(z.object({ index: aiInt(0, 99), reason: aiRequiredText(160) })).max(10),
    budget: { maxPromptTokens: 2500 },
  }),
  'tasks.enrich': definePrompt({
    id: 'tasks.enrich',
    version: 1,
    description:
      'Enriquece descrição, critério de sucesso, definição de pronto e sub-passos de uma tarefa',
    model: 'default',
    format: 'object',
    build: buildTaskEnrichPrompt,
    output: aiLooseObject({
      description: aiRequiredText(1500),
      successCriteria: aiRequiredText(600),
      definitionOfDone: aiRequiredText(600),
      steps: aiTextList(200, 1, 8),
    }),
    budget: { maxPromptTokens: 2500 },
  }),
  'tasks.draft': definePrompt({
    id: 'tasks.draft',
    version: 1,
    description: 'Preenche automaticamente os campos de uma tarefa nova a partir do título',
    model: 'default',
    format: 'object',
    build: buildTaskDraftPrompt,
    output: aiLooseObject({
      description: aiText(1500).optional(),
      successCriteria: aiText(600).optional(),
      definitionOfDone: aiText(600).optional(),
      deadline: aiText(40).optional(),
      difficult: aiInt(1, 4).optional(),
      priority: aiInt(1, 4).optional(),
      kind: aiEnum(['quest', 'upkeep']).optional(),
      pillar: aiEnum(['sleep', 'food', 'order']).optional(),
      isHabit: z.boolean().optional(),
      frequency: aiEnum(['daily', 'weekdays', 'weekly', 'biweekly', 'monthly']).optional(),
      checklist: z.array(z.string()).max(10).optional(),
      pertOptimisticMinutes: aiNumber.optional(),
      pertMostLikelyMinutes: aiNumber.optional(),
      pertPessimisticMinutes: aiNumber.optional(),
    }),
    budget: { maxPromptTokens: 2500 },
  }),
  'tasks.day-plan-explain': definePrompt({
    id: 'tasks.day-plan-explain',
    version: 2,
    description: 'Explicação curta da ordem do plano do dia',
    model: 'default',
    format: 'object',
    build: buildDayPlanExplainPrompt,
    output: aiLooseObject({
      summary: aiText(2000).nullish(),
      items: z.array(aiLooseObject({ id: z.string(), why: aiText(1000) })).nullish(),
    }),
    budget: { maxPromptTokens: 4000 },
  }),
  'tasks.dependencies': definePrompt({
    id: 'tasks.dependencies',
    version: 1,
    description: 'Dependências entre tarefas (também na nova tentativa com menos arestas)',
    model: 'default',
    format: 'object',
    build: buildInferWithAiPrompt,
    output: dependenciesOutput,
    budget: { maxPromptTokens: 24000 },
  }),
  'tasks.dependencies-inter-leaf': definePrompt({
    id: 'tasks.dependencies-inter-leaf',
    version: 1,
    description: 'Dependências entre folhas da WBS',
    model: 'default',
    format: 'object',
    build: buildInferInterLeafPrompt,
    output: dependenciesOutput,
    budget: { maxPromptTokens: 24000 },
  }),

  // Projetos: planejamento (Catchball, Fase 1)
  'projects.catchball-questions': definePrompt({
    id: 'projects.catchball-questions',
    version: 1,
    description: 'Perguntas do Catchball, uma por dimensão SMART',
    model: 'default',
    format: 'array',
    build: buildCatchballQuestionsPrompt,
    output: aiTextList(1000, 1, 20),
    budget: { maxPromptTokens: 3000 },
  }),
  'projects.catchball-suggest-answer': definePrompt({
    id: 'projects.catchball-suggest-answer',
    version: 1,
    description: 'Resposta sugerida para uma pergunta do Catchball, com as respostas anteriores',
    model: 'default',
    format: 'text',
    build: buildSuggestAnswerPrompt,
    output: aiRequiredText(4000),
    budget: { maxPromptTokens: 3000 },
  }),
  'projects.effort-estimate': definePrompt({
    id: 'projects.effort-estimate',
    version: 1,
    description: 'Esforço que a meta exige, prazo pedido e horas por semana',
    model: 'default',
    format: 'object',
    build: buildEffortEstimatePrompt,
    output: aiLooseObject({
      goal: aiText(1000).nullish(),
      startingLevel: aiText(1000).nullish(),
      effort: aiLooseObject({
        minHours: aiNumber.optional(),
        likelyHours: aiNumber.optional(),
        maxHours: aiNumber.optional(),
        basis: aiText(2000).optional(),
      }).nullish(),
      requestedDeadline: aiText(40).nullish(),
      weeklyHours: aiNumber.nullish(),
    }),
    budget: { maxPromptTokens: 6000 },
  }),
  'projects.smart-objective': definePrompt({
    id: 'projects.smart-objective',
    version: 1,
    description: 'Objetivo SMART a partir das respostas do Catchball',
    model: 'default',
    format: 'object',
    build: buildSmartObjectivePrompt,
    output: aiLooseObject({
      specific: aiText(4000).optional(),
      measurable: aiText(4000).optional(),
      achievable: aiText(4000).optional(),
      relevant: aiText(4000).optional(),
      temporal: aiText(4000).optional(),
      summary: aiText(4000).optional(),
    }),
    budget: { maxPromptTokens: 8000 },
  }),
  'projects.yearly-goals': definePrompt({
    id: 'projects.yearly-goals',
    version: 1,
    description: 'Metas anuais sugeridas para um projeto de vários anos',
    model: 'default',
    format: 'object',
    build: buildYearlyGoalsPrompt,
    output: aiLooseObject({
      goals: z.array(aiLooseObject({ year: aiInt(1900, 9999), goal: aiText(1000) })),
    }),
    budget: { maxPromptTokens: 4000 },
  }),
  'projects.risk-assessment': definePrompt({
    id: 'projects.risk-assessment',
    version: 1,
    description: 'Riscos do projeto com gatilho, plano de mitigação e sinal de alerta',
    model: 'strong',
    format: 'object',
    build: buildRiskAssessmentPrompt,
    output: aiLooseObject({
      // item sem descrição útil é filtrado pelo serviço; aqui só a forma de cada risco
      risks: z.array(aiLooseObject({ description: aiText(2000) })),
    }),
    budget: { maxPromptTokens: 8000 },
  }),

  // Projetos: WBS e ondas
  'projects.wbs-generation': definePrompt({
    id: 'projects.wbs-generation',
    version: 1,
    description: 'WBS completa a partir do objetivo SMART',
    model: 'default',
    format: 'array',
    build: buildWbsGenerationPrompt,
    output: z.array(wbsNode).min(1),
    budget: { maxPromptTokens: 8000 },
    limits: { maxDepth: 12 },
  }),
  'projects.wbs-theme-map': definePrompt({
    id: 'projects.wbs-theme-map',
    version: 1,
    description: 'Mapa de temas ponderados por frequência em provas e marcos antes de gerar a WBS',
    model: 'default',
    format: 'object',
    build: buildWbsThemeMapPrompt,
    output: aiLooseObject({
      themes: z
        .array(
          aiLooseObject({
            name: aiRequiredText(120),
            examTopics: z.array(aiRequiredText(120)).max(6),
            rationale: aiRequiredText(500),
            sourceRefs: z.array(aiRequiredText(300)).max(4),
          }),
        )
        .min(1)
        .max(12),
      milestones: z
        .array(
          aiLooseObject({
            name: aiRequiredText(120),
            outcome: aiRequiredText(300),
            order: aiInt(1, 12),
            themes: aiTextList(120, 1, 12),
          }),
        )
        .min(1)
        .max(12),
    }),
    budget: { maxPromptTokens: 16000 },
  }),
  'projects.exam-topics': definePrompt({
    id: 'projects.exam-topics',
    version: 1,
    description: 'Tópicos cobrados por uma prova antiga, com a frequência de cada um',
    model: 'default',
    format: 'object',
    build: buildExamTopicsPrompt,
    output: aiLooseObject({
      topics: z.array(aiLooseObject({ name: aiRequiredText(120), count: aiNumber.optional() })).max(25),
    }),
    budget: { maxPromptTokens: 6000 },
  }),
  'projects.agent-questions': definePrompt({
    id: 'projects.agent-questions',
    version: 1,
    description: 'Só as perguntas que faltam para o SMART, com a resposta sugerida por uma referência',
    model: 'default',
    format: 'object',
    build: buildAgentQuestionsPrompt,
    output: aiLooseObject({
      questions: z
        .array(
          aiLooseObject({
            question: aiRequiredText(300),
            suggestedAnswer: aiText(600).optional(),
            source: aiNumber.optional(),
          }),
        )
        .max(8),
    }),
    budget: { maxPromptTokens: 6000 },
  }),
  'projects.chat': definePrompt({
    id: 'projects.chat',
    version: 3,
    description:
      'Conversa sobre o projeto, com o estado dele, tarefas e projetos ligados, materiais, memória e histórico',
    model: 'default',
    format: 'object',
    build: buildProjectChatPrompt,
    output: aiLooseObject({
      answer: aiRequiredText(8000),
      basis: z.array(z.string()).max(8).optional(),
      used: z.array(aiNumber).max(12).optional(),
      remembered: z.array(aiNumber).max(12).optional(),
      linked: z.array(aiNumber).max(12).optional(),
    }),
    budget: { maxPromptTokens: 12000 },
  }),
  'projects.chat-web': definePrompt({
    id: 'projects.chat-web',
    version: 1,
    description: 'Conversa sobre o projeto com busca na web',
    model: 'strong',
    format: 'text',
    build: buildProjectChatWebPrompt,
    output: aiRequiredText(20000),
    budget: { maxPromptTokens: 12000 },
  }),
  'projects.method-research': definePrompt({
    id: 'projects.method-research',
    version: 1,
    description: 'Pesquisa na web: melhor método para o objetivo, comparado ao plano atual',
    model: 'strong',
    format: 'text',
    build: buildMethodResearchPrompt,
    output: aiRequiredText(20000),
    budget: { maxPromptTokens: 3000 },
  }),
  'projects.curriculum-research': definePrompt({
    id: 'projects.curriculum-research',
    version: 2,
    description: 'Busca focada na web: currículo, marcos e guias de referência para um projeto',
    model: 'strong',
    format: 'text',
    build: buildAutonomousResearchPrompt,
    output: aiRequiredText(20000),
    budget: { maxPromptTokens: 3000 },
  }),
  'projects.curriculum-deep-research': definePrompt({
    id: 'projects.curriculum-deep-research',
    version: 1,
    description: 'Dossiê único do modelo de deep research, no lugar das buscas focadas do currículo',
    model: 'strong',
    format: 'text',
    build: buildDeepResearchPrompt,
    output: aiRequiredText(60000),
    budget: { maxPromptTokens: 3000 },
  }),
  'projects.premortem-research': definePrompt({
    id: 'projects.premortem-research',
    version: 1,
    description: 'Pesquisa na web: motivos reais de falha em projetos como o do usuário',
    model: 'strong',
    format: 'text',
    build: buildPremortemResearchPrompt,
    output: aiRequiredText(20000),
    budget: { maxPromptTokens: 3000 },
  }),
  'projects.norms-research': definePrompt({
    id: 'projects.norms-research',
    version: 1,
    description: 'Pesquisa na web: requisitos legais, burocráticos e logísticos do objetivo',
    model: 'strong',
    format: 'text',
    build: buildNormsResearchPrompt,
    output: aiRequiredText(20000),
    budget: { maxPromptTokens: 3000 },
  }),
  'projects.calibration-research': definePrompt({
    id: 'projects.calibration-research',
    version: 1,
    description: 'Pesquisa na web: quantas horas executores reais levam para metas parecidas',
    model: 'strong',
    format: 'text',
    build: buildCalibrationResearchPrompt,
    output: aiRequiredText(20000),
    budget: { maxPromptTokens: 3000 },
  }),
  'projects.calibration-estimate': definePrompt({
    id: 'projects.calibration-estimate',
    version: 1,
    description: 'Extrai da pesquisa a faixa PERT de horas (otimista, provável, pessimista)',
    model: 'default',
    format: 'object',
    build: buildCalibrationEstimatePrompt,
    output: aiLooseObject({
      optimisticHours: aiNumber.nullable().optional(),
      likelyHours: aiNumber.nullable().optional(),
      pessimisticHours: aiNumber.nullable().optional(),
      basis: aiText(400).optional(),
    }),
    budget: { maxPromptTokens: 4000 },
  }),
  'projects.norms-checklist': definePrompt({
    id: 'projects.norms-checklist',
    version: 1,
    description: 'Transforma a pesquisa de requisitos legais e logísticos em itens de checklist',
    model: 'default',
    format: 'object',
    build: buildNormsChecklistPrompt,
    output: aiLooseObject({
      items: z
        .array(aiLooseObject({ item: aiRequiredText(200), detail: aiText(300).optional() }))
        .max(20),
    }),
    budget: { maxPromptTokens: 5000 },
  }),
  'projects.plan-review': definePrompt({
    id: 'projects.plan-review',
    version: 1,
    description: 'Revisão do plano: compara o plano com o feito e com os resultados e propõe mudanças',
    model: 'default',
    format: 'object',
    build: buildPlanReviewPrompt,
    output: aiLooseObject({
      summary: aiText(1200),
      diffs: z
        .array(
          aiLooseObject({
            action: z.enum(['add', 'remove', 'resize', 'reorder']),
            packageId: aiText(60).optional(),
            name: aiText(300).optional(),
            parentName: aiText(300).optional(),
            hours: aiNumber.optional(),
            position: aiNumber.optional(),
            reason: aiRequiredText(600),
            evidence: aiRequiredText(600),
          }),
        )
        .max(20)
        .default([]),
    }),
    budget: { maxPromptTokens: 8000 },
  }),
  'projects.wbs-decomposition': definePrompt({
    id: 'projects.wbs-decomposition',
    version: 1,
    description: 'Sub-pacotes sugeridos para um pacote da WBS',
    model: 'default',
    format: 'array',
    build: buildWbsDecompositionPrompt,
    output: z.array(wbsNode),
    budget: { maxPromptTokens: 4000 },
    limits: { maxDepth: 12 },
  }),
  'projects.wbs-audit': definePrompt({
    id: 'projects.wbs-audit',
    version: 1,
    description: 'Diagnóstico da diferença entre a estimativa da folha e o trabalho real',
    model: 'default',
    format: 'object',
    build: buildAuditPrompt,
    output: aiLooseObject({
      diagnosis: aiText(100),
      rationale: aiText(4000).nullish(),
      suggestedAction: aiText(100).nullish(),
      suggestedEstimatedHours: z.union([aiNumber, aiText(100)]).nullish(),
    }),
    budget: { maxPromptTokens: 8000 },
  }),
  'projects.fix-monotony': definePrompt({
    id: 'projects.fix-monotony',
    version: 1,
    description: 'Reescreve micro-tarefas repetitivas de uma folha',
    model: 'default',
    format: 'array',
    build: buildFixMonotonyPrompt,
    output: z.array(microTaskDraft),
    budget: { maxPromptTokens: 12000 },
  }),
  'projects.slice-goals': definePrompt({
    id: 'projects.slice-goals',
    version: 1,
    description: 'Objetivos de cada fatia de uma onda (rolling wave)',
    model: 'default',
    format: 'object',
    build: buildSliceGoalsPrompt,
    output: aiLooseObject({
      packages: z.array(aiLooseObject({ id: z.string().min(1), goals: z.array(z.string()) })),
    }),
    budget: { maxPromptTokens: 8000 },
  }),

  // Projetos: micro-tarefas das folhas
  'projects.microtasks-outline': definePrompt({
    id: 'projects.microtasks-outline',
    version: 1,
    description: 'Esboço das micro-tarefas de uma folha',
    model: 'default',
    format: 'array',
    build: buildMicroTasksOutlinePrompt,
    output: z.array(microTaskOutlineItem),
    budget: { maxPromptTokens: 12000 },
  }),
  'projects.microtasks-outline-with-plan': definePrompt({
    id: 'projects.microtasks-outline-with-plan',
    version: 1,
    description: 'Esboço das micro-tarefas seguindo o plano da folha',
    model: 'default',
    format: 'array',
    build: buildMicroTasksOutlineWithPlanPrompt,
    output: z.array(microTaskOutlineItem),
    budget: { maxPromptTokens: 12000 },
  }),
  'projects.microtasks-planner': definePrompt({
    id: 'projects.microtasks-planner',
    version: 1,
    description: 'Plano da folha (temas, fluxo, marcos) antes das micro-tarefas',
    model: 'default',
    format: 'object',
    build: buildMicroTasksPlannerPrompt,
    output: aiLooseObject({
      themes: z.array(aiLooseObject({ name: z.string() })).optional(),
      workflow: z.array(z.string()).min(1),
    }),
    budget: { maxPromptTokens: 12000 },
  }),
  'projects.microtasks': definePrompt({
    id: 'projects.microtasks',
    version: 1,
    description: 'Micro-tarefas completas de uma folha, numa chamada só',
    model: 'default',
    format: 'array',
    build: buildMicroTasksPrompt,
    output: z.array(microTaskDraft),
    budget: { maxPromptTokens: 12000 },
  }),
  'projects.microtasks-generator': definePrompt({
    id: 'projects.microtasks-generator',
    version: 1,
    description: 'Micro-tarefas geradas a partir do plano da folha',
    model: 'default',
    format: 'array',
    build: buildMicroTasksGeneratorPrompt,
    output: z.array(microTaskDraft),
    budget: { maxPromptTokens: 12000 },
  }),
  'projects.microtask-details': definePrompt({
    id: 'projects.microtask-details',
    version: 1,
    description: 'Detalhes (checklist, pronto, esforço) de uma micro-tarefa esboçada',
    model: 'default',
    format: 'object',
    build: buildMicroTaskDetailsPrompt,
    output: aiLooseObject({ checklist: z.array(z.string()).optional() }),
    budget: { maxPromptTokens: 8000 },
  }),
  'projects.microtask-details-batch': definePrompt({
    id: 'projects.microtask-details-batch',
    version: 1,
    description: 'Detalhes de várias micro-tarefas esboçadas, numa chamada só',
    model: 'default',
    format: 'array',
    build: buildMicroTaskDetailsBatchPrompt,
    output: z.array(aiLooseObject({})),
    budget: { maxPromptTokens: 12000 },
  }),

  // Rastreabilidade (RTM)
  'traceability.requirements': definePrompt({
    id: 'traceability.requirements',
    version: 1,
    description: 'Jornada de requisitos (objetivo, hábitos, etapas, ações) a partir do SMART',
    model: 'default',
    format: 'array',
    build: buildGenerateRequirementsPrompt,
    output: z.array(
      aiLooseObject({
        ref: z.string().min(1),
        parentRef: z.string().nullish(),
        kind: z.string().min(1),
        description: aiRequiredText(2000),
      }),
    ),
    budget: { maxPromptTokens: 8000 },
  }),
  'traceability.auto-map': definePrompt({
    id: 'traceability.auto-map',
    version: 1,
    description: 'Liga tarefas a requisitos (sem chamador na API hoje)',
    model: 'default',
    format: 'array',
    build: buildAutoMapBatchPrompt,
    output: z.array(
      aiLooseObject({
        taskId: z.string().min(1),
        requirementId: z.string().min(1),
        confidence: aiNumber.optional(),
      }),
    ),
    budget: { maxPromptTokens: 16000 },
  }),
  'traceability.generate-tasks': definePrompt({
    id: 'traceability.generate-tasks',
    version: 1,
    description: 'Tarefas para uma ação da jornada (sem chamador na API hoje)',
    model: 'default',
    format: 'array',
    build: buildGenerateTasksPrompt,
    output: z.array(aiLooseObject({ title: aiRequiredText(300), description: aiText(2000).optional() })),
    budget: { maxPromptTokens: 4000 },
  }),
  'traceability.scope-link': definePrompt({
    id: 'traceability.scope-link',
    version: 1,
    description: 'Liga itens da jornada aos pacotes da WBS',
    model: 'default',
    format: 'array',
    build: buildScopeLinkPrompt,
    output: z.array(aiLooseObject({ itemId: z.string().min(1), packageIds: z.array(z.string()) })),
    budget: { maxPromptTokens: 16000 },
  }),
  'traceability.orphan-link': definePrompt({
    id: 'traceability.orphan-link',
    version: 1,
    description: 'Sugere o item da jornada de cada pacote sem vínculo',
    model: 'default',
    format: 'array',
    build: buildOrphanLinkPrompt,
    output: z.array(aiLooseObject({ packageId: z.string().min(1), itemId: z.string().min(1) })),
    budget: { maxPromptTokens: 16000 },
  }),
  'traceability.scope-create': definePrompt({
    id: 'traceability.scope-create',
    version: 1,
    description: 'Pacotes novos para itens da jornada que a WBS não cobre',
    model: 'default',
    format: 'array',
    build: buildScopeCreatePrompt,
    output: z.array(
      aiLooseObject({
        deliverableId: z.string().min(1),
        name: aiRequiredText(300),
        estimatedHours: aiOptionalNumber,
        itemIds: z.array(z.string()).optional(),
      }),
    ),
    budget: { maxPromptTokens: 16000 },
  }),

  // Wiki do projeto
  'wiki.answer': definePrompt({
    id: 'wiki.answer',
    version: 1,
    description: 'Resposta do wiki com os trechos da documentação achados na busca',
    model: 'default',
    format: 'text',
    build: buildWikiAnswerPrompt,
    output: aiRequiredText(20000),
    budget: { maxPromptTokens: 8000 },
  }),

  // Gerador de Masmorras (Fase 10, Fatia 2)
  'rpg.generate-entity': definePrompt({
    id: 'rpg.generate-entity',
    version: 1,
    description: 'Gera título medieval, monstro e ambientação para uma Quest ou Boss',
    model: 'default',
    format: 'object',
    build: buildRpgEntityPrompt,
    output: aiLooseObject({
      narrativeTitle: aiRequiredText(120),
      monsterName: aiRequiredText(80),
      monsterType: aiEnum(['goblin', 'slime', 'golem', 'boss'] as const),
      flavorText: aiText(240).optional(),
      realmName: aiText(80).optional(),
      realmFaction: aiText(80).optional(),
      realmTone: aiText(60).optional(),
    }),
    budget: { maxPromptTokens: 2000 },
  }),

  // Crônica Semanal do Bardo (Fase 10, Fatia 6)
  'chronicles.bard-weekly': definePrompt({
    id: 'chronicles.bard-weekly',
    version: 2,
    description: 'Gera a crônica semanal do Bardo com base em realm_lore, vitórias e streak',
    model: 'default',
    format: 'object',
    build: buildBardWeeklyPrompt,
    output: aiLooseObject({
      title: aiRequiredText(120),
      narrative: aiRequiredText(1500),
      highlight: aiRequiredText(240),
      // a letra do canto (Lyria); torta ou ausente, o serviço monta uma local e a crônica não se perde
      lyrics: z.array(z.string()).optional().catch(undefined),
    }),
    budget: { maxPromptTokens: 2000 },
  }),

  'chronicles.mentor-counsel': definePrompt({
    id: 'chronicles.mentor-counsel',
    version: 1,
    description:
      'Conselho semanal do Mestre: fala curta a partir dos números da semana e do que a pessoa escreveu, ' +
      'com uma sugestão da lista fechada',
    model: 'default',
    format: 'object',
    build: buildMentorCounselPrompt,
    output: aiLooseObject({
      // a folha mostra até 260 letras; acima disso o serviço usa a fala local
      counsel: aiRequiredText(260),
      suggestion: aiEnum(MENTOR_SUGGESTIONS),
      reason: aiRequiredText(200),
    }),
    budget: { maxPromptTokens: 2000 },
  }),

  // Classificação de Sinal de Contexto (Fase 11, Fatia 2)
  'monitoring.classify-signal': definePrompt({
    id: 'monitoring.classify-signal',
    version: 1,
    description:
      'Classifica sinal sanitizado em productive, neutral ou distracted com confiança e justificativa',
    model: 'default',
    format: 'object',
    build: buildMonitoringClassifyPrompt,
    output: aiLooseObject({
      classification: aiEnum(['productive', 'neutral', 'distracted'] as const),
      confidence: aiNumber.pipe(z.number().min(0).max(1)),
      rationale: aiRequiredText(200),
    }),
    budget: { maxPromptTokens: 1500 },
  }),

  // Regra Se-Então escrita com as próprias palavras (Fase 13, item 1)
  'monitoring.extract-rule': definePrompt({
    id: 'monitoring.extract-rule',
    version: 1,
    description: 'Extrai gatilho e ação de uma frase para uma regra Se-Então, que a pessoa confirma',
    model: 'default',
    format: 'object',
    build: buildExtractRulePrompt,
    output: aiLooseObject({
      understood: z.boolean(),
      name: aiText(100).default(''),
      trigger: aiText(40).default(''),
      action: aiText(40).default(''),
      message: aiText(220).default(''),
      hhmm: aiText(5).nullish(),
      category: aiText(20).nullish(),
    }),
    budget: { maxPromptTokens: 1000 },
  }),

  // Template WOOP assistido por IA (Fase 12, Fatia 4)
  'cognitive.woop': definePrompt({
    id: 'cognitive.woop',
    version: 1,
    description:
      'Gera plano WOOP (Desejo, Resultado, Obstáculo e Plano Se-Então) para projeto ou tarefa',
    model: 'default',
    format: 'object',
    build: buildWoopPrompt,
    output: aiLooseObject({
      wish: aiRequiredText(240),
      outcome: aiRequiredText(300),
      obstacle: aiRequiredText(300),
      planIf: aiRequiredText(200),
      planThen: aiRequiredText(220),
    }),
    budget: { maxPromptTokens: 2000 },
  }),

  // Academia dos Sábios: pré-requisitos + roadmap sequencial (Fase 18, Fatia 1, ADR-050)
  'academy.roadmap': definePrompt({
    id: 'academy.roadmap',
    version: 1,
    description:
      'Mapeia pré-requisitos (com módulos de aquecimento) e gera roadmap sequencial de estudos com tempos estimados',
    model: 'default',
    format: 'object',
    build: buildAcademyRoadmapPrompt,
    output: aiLooseObject({
      prerequisites: z
        .array(
          aiLooseObject({
            topic: aiRequiredText(120),
            reason: aiRequiredText(260),
            needsWarmup: z.boolean().default(true),
            warmupTitle: aiText(140).optional(),
            warmupMinutes: aiInt(15, 180).optional(),
          }),
        )
        .max(8)
        .default([]),
      modules: z
        .array(
          aiLooseObject({
            title: aiRequiredText(140),
            summary: aiRequiredText(360),
            kind: aiEnum(['warmup', 'core', 'practice'] as const).default('core'),
            estimatedMinutes: aiInt(15, 360).default(45),
            objectives: aiTextList(160, 0, 6).default([]),
          }),
        )
        .min(1)
        .max(14),
    }),
    budget: { maxPromptTokens: 2200 },
  }),

  // Academia dos Sábios: curadoria rápida com busca na web (Fase 18, Fatia 2, item 5)
  'academy.curate': definePrompt({
    id: 'academy.curate',
    version: 1,
    description: 'Busca e comenta materiais gratuitos na web para um módulo de estudo',
    model: 'strong',
    format: 'text',
    build: buildAcademyCuratePrompt,
    output: aiRequiredText(4000),
    budget: { maxPromptTokens: 1600 },
  }),

  // Academia dos Sábios: dossiê de Pesquisa Profunda (Fase 18, Fatia 2, item 2)
  'academy.deep-research': definePrompt({
    id: 'academy.deep-research',
    version: 1,
    description: 'Gera brief de Pesquisa Profunda autônoma sobre o tema de uma trilha de estudos',
    model: 'strong',
    format: 'text',
    build: buildAcademyDeepResearchPrompt,
    output: aiRequiredText(40000),
    budget: { maxPromptTokens: 2000 },
  }),

  // Academia dos Sábios: resumo executivo e analogia por nível de profundidade (Fase 18, Fatia 2, item 6)
  'academy.summary': definePrompt({
    id: 'academy.summary',
    version: 1,
    description:
      'Gera resumo executivo, analogia e pontos-chave para um módulo em ELI10, Prático ou Aprofundado',
    model: 'default',
    format: 'object',
    build: buildAcademySummaryPrompt,
    output: aiLooseObject({
      summary: aiRequiredText(1800),
      analogy: aiRequiredText(650),
      keyPoints: aiTextList(200, 1, 6),
      checkQuestion: aiRequiredText(260),
    }),
    budget: { maxPromptTokens: 2000 },
  }),

  // Academia dos Sábios: chat contínuo com o tutor (Fase 18, Fatia 2, item 10)
  'academy.tutor-chat': definePrompt({
    id: 'academy.tutor-chat',
    version: 1,
    description: 'Responde dúvidas contínuas do estudante no tom configurado do tutor da trilha',
    model: 'default',
    format: 'object',
    build: buildAcademyTutorChatPrompt,
    output: aiLooseObject({
      answer: aiRequiredText(4000),
      basis: z
        .array(aiEnum(['trilha', 'modulo', 'pesquisa', 'geral'] as const))
        .max(4)
        .default(['geral']),
      followUpSuggestions: aiTextList(140, 0, 4).default([]),
    }),
    budget: { maxPromptTokens: 4500 },
  }),

  // Academia dos Sábios: chat do tutor com busca na web (Fase 18, Fatia 2, itens 2 e 10)
  'academy.tutor-chat-web': definePrompt({
    id: 'academy.tutor-chat-web',
    version: 1,
    description: 'Responde dúvidas do estudante com busca na web (Google Search Grounding)',
    model: 'strong',
    format: 'text',
    build: buildAcademyTutorChatWebPrompt,
    output: aiRequiredText(5000),
    budget: { maxPromptTokens: 4500 },
  }),

  // Academia dos Sábios: flashcards automáticos (Fase 18, Fatia 3, item 7)
  'academy.flashcards': definePrompt({
    id: 'academy.flashcards',
    version: 1,
    description: 'Gera flashcards de evocação ativa (pergunta e resposta) a partir de um módulo',
    model: 'default',
    format: 'object',
    build: buildAcademyFlashcardsPrompt,
    output: aiLooseObject({
      cards: z
        .array(
          aiLooseObject({
            front: aiRequiredText(300),
            back: aiRequiredText(800),
          }),
        )
        .min(1)
        .max(12),
    }),
    budget: { maxPromptTokens: 3000 },
  }),

  // Academia dos Sábios: quizzes e drills dinâmicos (Fase 18, Fatia 3, item 9)
  'academy.quiz': definePrompt({
    id: 'academy.quiz',
    version: 1,
    description: 'Gera quiz objetivo, curto ou de código para validar o domínio de um módulo',
    model: 'default',
    format: 'object',
    build: buildAcademyQuizPrompt,
    output: aiLooseObject({
      questions: z
        .array(
          aiLooseObject({
            kind: aiEnum(['multiple-choice', 'short-answer', 'code'] as const).default('short-answer'),
            prompt: aiRequiredText(600),
            options: aiTextList(240, 0, 5).default([]),
            correctIndex: aiInt(0, 4).optional(),
            modelAnswer: aiText(1500).default(''),
            explanation: aiText(800).default(''),
            codeLanguage: aiText(30).optional(),
          }),
        )
        .min(1)
        .max(8),
    }),
    budget: { maxPromptTokens: 2500 },
  }),

  // Academia dos Sábios: correção comentada de respostas abertas/código (Fase 18, Fatia 3, item 9)
  'academy.quiz-grade': definePrompt({
    id: 'academy.quiz-grade',
    version: 1,
    description: 'Corrige respostas abertas e de código com veredito, nota e comentário do tutor',
    model: 'default',
    format: 'object',
    build: buildAcademyQuizGradePrompt,
    output: aiLooseObject({
      results: z
        .array(
          aiLooseObject({
            questionId: aiRequiredText(40),
            verdict: aiEnum(['correct', 'partial', 'incorrect'] as const).default('incorrect'),
            scorePercent: aiInt(0, 100).default(0),
            comment: aiText(600).default(''),
          }),
        )
        .max(8),
    }),
    budget: { maxPromptTokens: 3500 },
  }),

  // Academia dos Sábios: intervenção tutorada antiprocrastinação e coping (Fase 18, Fatia 4, itens 11 e 12)
  'academy.coping': definePrompt({
    id: 'academy.coping',
    version: 1,
    description:
      'Gera micro-exercício de 2 min, exemplo comentado pronto ou pausa ativa para destravar estudo',
    model: 'default',
    format: 'object',
    build: buildAcademyCopingPrompt,
    output: aiLooseObject({
      title: aiRequiredText(120),
      durationMinutes: aiInt(2, 10).default(3),
      intro: aiRequiredText(360),
      steps: aiTextList(220, 2, 5),
      workedExample: aiText(1200).default(''),
      checkPrompt: aiRequiredText(240),
    }),
    budget: { maxPromptTokens: 2200 },
  }),

  // Academia dos Sábios: diagnóstico de proficiência pela IA (Fase 18, Fatia 5, item 13)
  'academy.proficiency': definePrompt({
    id: 'academy.proficiency',
    version: 1,
    description:
      'Estima proficiência geral, pontos fortes, lacunas e próximo passo com base nas evidências da trilha',
    model: 'default',
    format: 'object',
    build: buildAcademyProficiencyPrompt,
    output: aiLooseObject({
      overallScore: aiInt(0, 100).default(0),
      levelLabel: aiRequiredText(40),
      strengths: aiTextList(200, 1, 4),
      gaps: aiTextList(200, 1, 4),
      nextStep: aiRequiredText(260),
    }),
    budget: { maxPromptTokens: 2400 },
  }),

  // Cozinha (Fase 19, Fatia 5, item 16): interpretar texto livre de refeição (sempre confirmado pela pessoa)
  'nutrition.parse-meal': definePrompt({
    id: 'nutrition.parse-meal',
    version: 1,
    description: 'Interpreta texto livre de refeição em itens estruturados para confirmação da pessoa',
    model: 'default',
    format: 'array',
    build: buildNutritionParseMealPrompt,
    output: z
      .array(
        aiLooseObject({
          name: aiRequiredText(140),
          grams: aiNumber.default(100),
          unitLabel: aiText(60).default('100 g'),
          kcal: aiNumber.default(0),
          proteinG: aiNumber.default(0),
          carbsG: aiNumber.default(0),
          fatG: aiNumber.default(0),
          fiberG: aiNumber.default(0),
        }),
      )
      .max(12),
    budget: { maxPromptTokens: 1200 },
  }),

  // Relacionamentos (Fase 20, Fatia 6, itens 36–39): pesquisa sob pedido com prévia mínima aprovada
  'relationships.research-suggestions': definePrompt({
    id: 'relationships.research-suggestions',
    version: 1,
    description:
      'Pesquisa objetiva sob pedido (presente, encontro ou roteiro) usando apenas critérios mínimos aprovados',
    model: 'default',
    format: 'text',
    build: buildRelationshipResearchPrompt,
    output: aiRequiredText(2400),
    budget: { maxPromptTokens: 1200 },
  }),
} as const;

export type PromptCatalog = typeof PROMPT_CATALOG;
export type PromptId = keyof PromptCatalog;
